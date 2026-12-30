// Login, verification, recovery, sign-out and initial session route.
import { note, show, $ } from './ui.js';
import { setSession, http, access, markRecovery, clearAuth } from './session.js';
import { run, loadShops, disposeDashboardViews } from './dashboard.js';
import { routeFromHash, writeRoute } from './router.js';
import { controllerState } from './state.js';
import { resetAnalytics } from '../../market-control/modules/analytics.js';

import {authMessage,parseAuthCallback} from './typed/main-session-runtime.js';
export {authMessage};

export function switchMode(signingUp) {
  const submit = $('auth-submit'),
    pass = $('auth-form').elements.password,
    confirm = $('auth-form').elements.confirm;
  submit.value = signingUp ? 'signup' : 'signin';
  submit.textContent = signingUp ? 'ভেরিফিকেশন ইমেইল পাঠান' : 'লগইন করুন';
  $('password-label').textContent = signingUp ? 'নতুন পাসওয়ার্ড তৈরি করুন' : 'সেলসাথীর পাসওয়ার্ড';
  $('password-hint').textContent = signingUp
    ? 'কমপক্ষে ৮টি অক্ষর দিয়ে নতুন পাসওয়ার্ড বানান। Gmail-এর পাসওয়ার্ড নয়।'
    : '';
  $('password-hint').hidden = !signingUp;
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
  note();
}

export function logout() {
  if(!confirm('আপনি কি নিশ্চিতভাবে লগআউট করতে চান?'))return;
  return run(async () => {
    disposeDashboardViews();resetAnalytics();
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
  const callback=parseAuthCallback(location.hash);
  if (callback.kind==='error') {
    if (controllerState.recoveryMode || !controllerState.session) clearAuth();
    history.replaceState(null, '', location.pathname + location.search);
    note('লিংকটি মেয়াদোত্তীর্ণ বা ব্যবহার করা হয়েছে। আবার অনুরোধ করুন।');
  } else if(callback.kind==='session') {
    markRecovery(callback.recovery);
    setSession(callback.data);
    controllerState.page = 'home';
    controllerState.channel = 'website';
    history.replaceState(null, '', location.pathname + location.search);
  } else if (controllerState.session) {
    const route = routeFromHash();
    controllerState.page = route.page;
    controllerState.channel = route.channel;
  }
  if (controllerState.session && controllerState.recoveryMode) show('resetgate');
  else if (controllerState.session) run(async()=>{try{await loadShops()}catch(e){if(controllerState.session){note('সংযোগ পাওয়া যায়নি। আপনার লগইন সংরক্ষিত আছে। আবার চেষ্টা করুন।');const b=document.createElement('button');b.textContent='আবার চেষ্টা করুন';b.onclick=()=>{b.remove();bootstrapAuth()};$('auth-form').after(b);}else throw e;}});
}
