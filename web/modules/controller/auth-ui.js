// Login, verification, recovery, sign-out and initial session route.
import { note, show, $ } from './ui.js';
import { setSession, http, access, markRecovery, clearAuth } from './session.js';
import { run, loadShops } from './dashboard.js';
import { routeFromHash, writeRoute } from './router.js';
import { controllerState } from './state.js';
import { resetAnalytics } from '../../market-control/modules/analytics.js';

export function authMessage(err, mode) {
  if (err.status === 429 || err.code === 'over_email_send_rate_limit')
    return 'অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।';
  if (err.code === 'email_not_confirmed')
    return 'ইমেইল এখনো যাচাই হয়নি। ইনবক্সে যাচাই লিংক দেখুন।';
  if (err.code === 'email_address_not_authorized')
    return 'এই ফ্রি পরীক্ষায় শুধু অনুমোদিত প্রজেক্ট ইমেইলে বার্তা পাঠানো যায়।';
  if (mode === 'signin' && (err.status === 400 || err.status === 401))
    return 'ইমেইল বা পাসওয়ার্ড সঠিক নয়। আবার চেষ্টা করুন।';
  if (err.code === 'weak_password') return 'আরও শক্তিশালী পাসওয়ার্ড দিন।';
  return 'কাজটি করা যায়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।';
}

export function switchMode(signingUp) {
  const submit = $('auth-submit'),
    pass = $('auth-form').elements.password,
    confirm = $('auth-form').elements.confirm;
  submit.value = signingUp ? 'signup' : 'signin';
  submit.textContent = signingUp ? 'ভেরিফিকেশন ইমেইল পাঠান' : 'লগইন করুন';
  $('password-label').textContent = signingUp ? 'নতুন পাসওয়ার্ড তৈরি করুন' : 'সেলসাথীর পাসওয়ার্ড';
  $('password-hint').textContent = signingUp
    ? 'কমপক্ষে ৮টি অক্ষর দিয়ে নতুন পাসওয়ার্ড বানান। Gmail-এর পাসওয়ার্ড নয়।'
    : 'আগে তৈরি করা সেলসাথীর পাসওয়ার্ড দিন।';
  $('auth-switch').textContent = signingUp
    ? 'আগেই অ্যাকাউন্ট আছে? লগইন করুন'
    : 'নতুন অ্যাকাউন্ট খুলুন';
  $('confirm-label').hidden = !signingUp;
  confirm.disabled = !signingUp;
  confirm.required = signingUp;
  $('forgot').hidden = signingUp;
  pass.autocomplete = signingUp ? 'new-password' : 'current-password';
  pass.value = '';
  confirm.value = '';
  pass.type = 'password';
  confirm.type = 'password';
  $('toggle-password').textContent = 'পাসওয়ার্ড দেখুন';
  note();
}

export function logout() {
  return run(async () => {
    resetAnalytics();
    const old = controllerState.session?.access_token;
    setSession(null);
    markRecovery(false);
    controllerState.shop = null;
    controllerState.dash = null;
    controllerState.shops = [];
    controllerState.page = 'home';
    controllerState.channel = 'website';
    controllerState.pendingRoute = null;
    try {
      sessionStorage.removeItem('ss-last-shop');
    } catch {}
    writeRoute(true);
    controllerState.editing = null;
    controllerState.requestKey = null;
    controllerState.requestFingerprint = null;
    $('content').innerHTML = '';
    show('auth');
    if (old) await http('/auth/v1/logout?scope=local', {}, old).catch(() => null);
  });
}

export function bindAuthUI() {
  const authSwitch = $('auth-switch');
  authSwitch.onclick = () => {
    if (!controllerState.busy) switchMode($('auth-submit').value !== 'signup');
  };
  $('toggle-password').onclick = () => {
    const pass = $('auth-form').elements.password,
      confirm = $('auth-form').elements.confirm;
    const show = pass.type === 'password';
    pass.type = show ? 'text' : 'password';
    confirm.type = pass.type;
    $('toggle-password').textContent = show ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন';
  };
  $('auth-form').onsubmit = (ev) => {
    ev.preventDefault();
    const form = ev.target,
      d = new FormData(form),
      email = String(d.get('email')).trim(),
      password = String(d.get('password')),
      mode = $('auth-submit').value;
    if (mode === 'signup' && password !== String(d.get('confirm'))) {
      note('দুইবার দেওয়া পাসওয়ার্ড একই হতে হবে।');
      return;
    }
    run(async () => {
      let data;
      try {
        if (mode === 'signup') {
          data = await http(
            '/auth/v1/signup?redirect_to=' + encodeURIComponent(location.origin + '/live.html'),
            { email, password }
          );
          form.reset();
          if (!data?.access_token) {
            note(
              'যদি এই ইমেইল যোগ করা যায়, ভেরিফিকেশন লিংক যাবে। ইনবক্স ও Spam দেখুন। লিংকে চাপলে সেলসাথীতে ফিরবেন।'
            );
            return;
          } else {
            note('ইমেইল যাচাই না করে লগইন করা যায় না। অ্যাডমিনকে ইমেইল যাচাই চালু রাখতে বলুন।');
            await http('/auth/v1/logout?scope=local', {}, data.access_token).catch(() => null);
            return;
          }
        } else {
          data = await http('/auth/v1/token?grant_type=password', { email, password });
          form.reset();
        }
      } catch (err) {
        note(authMessage(err, mode));
        return;
      }
      markRecovery(false);
      controllerState.page = 'home';
      controllerState.channel = 'website';
      setSession(data);
      writeRoute(true);
      await loadShops();
    });
  };
  $('forgot').onclick = () => {
    if (controllerState.busy) return;
    $('recover-form').elements.email.value = $('auth-form').elements.email.value;
    show('recovergate');
    note();
  };
  $('recover-back').onclick = () => {
    show('auth');
    note();
  };
  $('recover-form').onsubmit = (ev) => {
    ev.preventDefault();
    const email = ev.target.elements.email.value.trim();
    run(async () => {
      try {
        await http(
          '/auth/v1/recover?redirect_to=' + encodeURIComponent(location.origin + '/live.html'),
          { email }
        );
        note('অ্যাকাউন্ট থাকলে ও অনুমোদন থাকলে রিসেট লিংক ইমেইলে পাঠানো হবে। Spam-ও দেখুন।');
      } catch (err) {
        note(
          err.status === 429
            ? authMessage(err, 'recover')
            : 'এখন রিসেট অনুরোধ করা যাচ্ছে না। পরে আবার চেষ্টা করুন।'
        );
      }
    });
  };
  $('reset-form').onsubmit = (ev) => {
    ev.preventDefault();
    const password = ev.target.elements.password.value,
      confirm = ev.target.elements.confirm.value;
    if (password !== confirm) {
      note('দুইবার দেওয়া পাসওয়ার্ড একই হতে হবে।');
      return;
    }
    run(async () => {
      if (!controllerState.recoveryMode || !controllerState.session) {
        clearAuth();
        note('রিসেট লিংক মেয়াদোত্তীর্ণ। আবার অনুরোধ করুন।');
        return;
      }
      let token;
      try {
        token = await access();
        await http('/auth/v1/user', { password }, token, 'PUT');
      } catch (err) {
        note(authMessage(err, 'reset'));
        return;
      }
      await http('/auth/v1/logout?scope=global', {}, token).catch(() => null);
      ev.target.reset();
      clearAuth();
      switchMode(false);
      note('পাসওয়ার্ড পরিবর্তন হয়েছে। নতুন পাসওয়ার্ড দিয়ে লগইন করুন।');
    });
  };
  $('reset-back').onclick = () => {
    clearAuth();
    note();
  };
  for (const b of document.querySelectorAll('[data-logout]')) b.onclick = logout;
}

export function bootstrapAuth() {
  const hash = new URLSearchParams(location.hash.slice(1));
  if (hash.get('error')) {
    if (controllerState.recoveryMode || !controllerState.session) clearAuth();
    history.replaceState(null, '', location.pathname + location.search);
    note('লিংকটি মেয়াদোত্তীর্ণ বা ব্যবহার করা হয়েছে। আবার অনুরোধ করুন।');
  } else if (hash.get('access_token') && hash.get('refresh_token')) {
    markRecovery(hash.get('type') === 'recovery');
    setSession({
      access_token: hash.get('access_token'),
      refresh_token: hash.get('refresh_token'),
      expires_in: Number(hash.get('expires_in')) || 3600
    });
    controllerState.page = 'home';
    controllerState.channel = 'website';
    history.replaceState(null, '', location.pathname + location.search);
  } else if (controllerState.session) {
    const route = routeFromHash();
    controllerState.page = route.page;
    controllerState.channel = route.channel;
  }
  if (controllerState.session && controllerState.recoveryMode) show('resetgate');
  else if (controllerState.session) run(loadShops);
}
