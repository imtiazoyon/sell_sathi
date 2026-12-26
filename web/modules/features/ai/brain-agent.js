// A conversational pilot alongside, not a replacement for, the deterministic Agent.
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
let scope = null,
  messages = [],
  proposal = null;
const mode = 'owner';
function reset(next = null) {
  scope = next == null ? null : String(next);
  messages = [];
  proposal = null;
}
function configure(next) {
  if (String(next) !== scope) reset(next);
}
function view(available) {
  const label = 'Owner Agent';
  return (
    '<section class="panel brain-panel"><div class="row"><div><h2>SalesSathi AI Brain</h2><p class="muted">Gemma 4 · Owner Agent</p></div><span class="pill">' +
    esc(label) +
    '</span></div><p class="muted">Owner কথোপকথন ও Market পণ্য, SKU variant, coupon, sample order ও delivery পরিচালনা। প্রতিটি পরিবর্তনের জন্য আলাদা অনুমোদন লাগবে। কোনো আসল টাকা বা ডেলিভারি নয়। কাস্টমারের AI ও Human chat E-commerce Inbox-এ।</p>' +
    (!available
      ? '<div class="warning">AI চালাতে আগে Market-এর যাচাইকৃত Admin অ্যাকাউন্ট Connect করুন।</div><button class="primary" data-market-open>Connect Market</button>'
      : '<div class="actions brain-modes"><button data-brain-clear>নতুন চ্যাট</button></div><div class="brain-chat" role="log" aria-live="polite">' +
        (messages.length
          ? messages
              .map(
                (m) =>
                  '<div class="bubble ' +
                  (m.role === 'user' ? 'mine' : '') +
                  '">' +
                  esc(m.text) +
                  '</div>'
              )
              .join('')
          : '<div class="bubble">' +
            'আমাকে বাংলায় জিজ্ঞেস করুন। যেমন, “Market-এ কোন পণ্যের স্টক কম?” অথবা “পণ্য #5-এর দাম ১২০০ করো”, “অর্ডার #8 pack করো” অথবা “WELCOME coupon-এর অবস্থা কী?”।' +
            '</div>') +
        '</div>' +
        (proposal
          ? '<div class="warning"><b>Agent-এর প্রস্তাব — এখনো কোনো পরিবর্তন হয়নি</b><p>' +
            esc(proposal.description) +
            '</p><div class="actions"><button class="primary" data-brain-approve>আমি অনুমোদন করছি</button><button data-brain-discard>বাতিল</button></div></div>'
          : '') +
        '<form data-form="brain-query" class="form vertical"><label>তোমার মেসেজ<input name="question" maxlength="1200" required placeholder="Agent-কে বলুন…"></label><button class="primary">পাঠান</button></form><small>পাসওয়ার্ড, গ্রাহকের ফোন/ইমেইল বা পেমেন্টের তথ্য লিখবেন না। ফ্রি ব্যবহার সীমিত। এই চ্যাট আপাতত চলতি সেশনে থাকে।</small>') +
    '</section>'
  );
}
async function ask(raw, credentials) {
  const q = String(raw || '').trim();
  if (!q || q.length > 1200) throw Error('সঠিক প্রশ্ন লিখুন।');
  const activeScope = scope,
    activeMode = mode;
  const history = messages.slice(-6).map((m) => ({ role: m.role, text: m.text }));
  proposal = null;
  const c = await credentials();
  if (String(c.shop) !== scope) throw Error('Business profile changed');
  messages.push({ role: 'user', text: q });
  try {
    const response = await fetch('/api/agent/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + c.mainToken,
        'X-Market-Authorization': 'Bearer ' + c.marketToken
      },
      body: JSON.stringify({ shopId: c.shop, mode: activeMode, message: q, history }),
      cache: 'no-store'
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.reply) throw Error(result?.error || 'AI এখন সংযুক্ত নয়।');
    if (scope !== activeScope || mode !== activeMode) return;
    messages.push({ role: 'assistant', text: String(result.reply).slice(0, 1800) });
    if (activeMode === 'owner' && result.mode === 'owner' && result.proposal)
      proposal = result.proposal;
  } catch (e) {
    if (scope === activeScope && mode === activeMode)
      messages.push({
        role: 'assistant',
        text: 'AI উত্তর পাওয়া যায়নি। ' + (e.message || 'পরে চেষ্টা করুন।')
      });
  }
  messages = messages.slice(-20);
}
async function approve(execute) {
  if (!proposal || mode !== 'owner') return;
  const p = proposal;
  try {
    await execute(p);
    messages.push({ role: 'assistant', text: 'অনুমোদিত পরিবর্তন Market-এ সেভ হয়েছে।' });
    proposal = null;
  } catch (e) {
    messages.push({
      role: 'assistant',
      text: String(e.message || 'পরিবর্তন করা যায়নি।') + '। প্রস্তাব আবার যাচাই করুন।'
    });
    if (/বদলে গেছে/.test(String(e.message))) proposal = null;
  }
  messages = messages.slice(-20);
}
function discard() {
  if (proposal) {
    messages.push({ role: 'assistant', text: 'প্রস্তাব বাতিল হয়েছে। কোনো পরিবর্তন করা হয়নি।' });
    proposal = null;
  }
}
function clear() {
  messages = [];
  proposal = null;
}
export const BrainAgent = { reset, configure, view, ask, approve, discard, clear };
