// Only server-validated profiles are editable. Never persist instructions in a browser store.
import { rpc, refresh } from '../../../market-control/modules/api.js';
import { state } from '../../../market-control/modules/state.js';
const fields = Object.freeze({
  language: {
    label: 'ভাষা',
    choices: { auto: 'কথোপকথনের ভাষা (Auto)', bn: 'বাংলা', en: 'English' }
  },
  tone: {
    label: 'কথার ধরন',
    choices: { natural: 'স্বাভাবিক', friendly: 'বন্ধুত্বপূর্ণ', professional: 'পেশাদার' }
  },
  detail: {
    label: 'উত্তরের দৈর্ঘ্য',
    choices: { balanced: 'পরিমিত ও পরিষ্কার', brief: 'সংক্ষিপ্ত', expanded: 'আরও ব্যাখ্যা সহ' }
  },
  layout: {
    label: 'লেখার বিন্যাস',
    choices: {
      spacious: 'পর্যাপ্ত স্পেস ও ছোট অনুচ্ছেদ',
      paragraphs: 'ছোট অনুচ্ছেদ',
      bullets: 'তালিকা / bullet (প্রয়োজনমতো)'
    }
  },
  next_step: {
    label: 'উত্তরের শেষে',
    choices: {
      as_needed: 'প্রয়োজনমতো পরবর্তী ধাপ',
      suggest: 'প্রাসঙ্গিক একটি পরবর্তী ধাপ বা প্রশ্ন প্রস্তাব'
    }
  }
});
const defaults = Object.freeze({
  language: 'auto',
  tone: 'natural',
  detail: 'balanced',
  layout: 'spacious',
  next_step: 'as_needed'
});
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
function validProfile(p) {
  return (
    !!p &&
    typeof p === 'object' &&
    !Array.isArray(p) &&
    Object.keys(p).length === Object.keys(fields).length &&
    Object.keys(fields).every(
      (k) => own(p, k) && typeof p[k] === 'string' && own(fields[k].choices, p[k])
    )
  );
}
function validSettings(p) {
  return (
    !!p &&
    Number.isSafeInteger(p.revision) &&
    p.revision >= 0 &&
    validProfile(p.owner) &&
    validProfile(p.customer)
  );
}
function profileFields(mode, p) {
  return (
    '<div class="stack ai-instructions-profile"><h3>' +
    (mode === 'owner' ? 'Owner AI' : 'Customer AI (Website Inbox)') +
    '</h3>' +
    Object.entries(fields)
      .map(
        ([key, field]) =>
          '<label>' +
          field.label +
          '<select required name="' +
          mode +
          '_' +
          key +
          '">' +
          Object.entries(field.choices)
            .map(
              ([value, label]) =>
                '<option value="' +
                value +
                '"' +
                (p[key] === value ? ' selected' : '') +
                '>' +
                label +
                '</option>'
            )
            .join('') +
          '</select></label>'
      )
      .join('') +
    '</div>'
  );
}
export function aiInstructionsView(connected) {
  if (!connected)
    return '<section class="panel"><h2>AI Instructions</h2><p class="muted">নিজের E-commerce Market Connect করে Owner AI ও Customer AI-এর উত্তর দেওয়ার ধরন ঠিক করুন।</p><button data-market-open>Connect Market</button></section>';
  const p = state.data.ai_instructions;
  if (!validSettings(p))
    return '<section class="panel"><h2>AI Instructions</h2><p class="muted">সেটিংস এখন পাওয়া যাচ্ছে না। ডেটা রিফ্রেশ করে আবার চেষ্টা করুন।</p></section>';
  return (
    '<section class="panel ai-instructions"><h2>AI Instructions</h2><p class="muted">AI সাধারণ কথোপকথনে কীভাবে উত্তর দেবে তা আলাদাভাবে ঠিক করুন। ডিফল্টে পর্যাপ্ত স্পেস থাকে। দাম, স্টক, নিরাপত্তা, অনুমতি, Human Timer এবং অর্ডার যাচাইয়ের নিয়ম বদলানো যাবে না; নির্দিষ্ট অর্ডার বা নিরাপত্তা বার্তা একই থাকবে।</p>' +
    '<form data-form="ai-instructions" data-revision="' +
    p.revision +
    '" class="form vertical">' +
    profileFields('owner', p.owner) +
    profileFields('customer', p.customer) +
    '<div class="actions"><button type="submit" class="primary" value="save">AI Instructions সেভ করুন</button><button type="submit" value="defaults">ডিফল্টে ফিরিয়ে সেভ</button></div></form></section>'
  );
}
function fromForm(data, mode) {
  return Object.fromEntries(Object.keys(fields).map((k) => [k, data.get(mode + '_' + k)]));
}
export async function saveAiInstructions(form, data, reset = false) {
  if (state.role !== 'admin' || !validSettings(state.data.ai_instructions))
    throw Error('Verified Market admin connection required.');
  const oldEmail = state.data.email,
    rev = Number(form.dataset.revision),
    owner = reset ? defaults : fromForm(data, 'owner'),
    customer = reset ? defaults : fromForm(data, 'customer');
  if (!Number.isSafeInteger(rev) || rev < 0 || !validProfile(owner) || !validProfile(customer))
    throw Error('AI Instructions সঠিক নয়।');
  let result;
  try {
    result = await rpc('market_ai_instructions_save', {
      p_revision: rev,
      p_owner: owner,
      p_customer: customer
    });
  } catch (e) {
    if (/instructions changed/i.test(e.message)) {
      await refresh();
      throw Error('AI Instructions অন্য জায়গায় বদলেছে। নতুন সেটিংস দেখে আবার সেভ করুন।');
    }
    throw e;
  }
  if (!validSettings(result) || state.role !== 'admin' || state.data.email !== oldEmail)
    throw Error('AI Instructions সেভ যাচাই করা যায়নি। ডেটা রিফ্রেশ করুন।');
  state.data.ai_instructions = result;
}
