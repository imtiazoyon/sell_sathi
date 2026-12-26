// Read-only Messenger pilot. Conversation data stays in memory, not browser storage.
export const MessengerInbox = (() => {
  let state = { shop: null, connections: [], threads: [], selected: null, messages: [] };
  const reset = () => {
    state = { shop: null, connections: [], threads: [], selected: null, messages: [] };
  };
  async function load(shop, rpc) {
    reset();
    const connections = await rpc('ss_messenger_status', { p_shop: shop });
    const threads = connections.some((c) => c.enabled)
      ? await rpc('ss_messenger_threads', { p_shop: shop })
      : [];
    state = { shop, connections, threads, selected: null, messages: [] };
  }
  async function open(shop, index, rpc) {
    if (state.shop !== shop || !Number.isInteger(index) || !state.threads[index]) return;
    const thread = state.threads[index];
    const messages = await rpc('ss_messenger_history', {
      p_shop: shop,
      p_page: thread.page_id,
      p_sender: thread.sender_id
    });
    state.selected = thread;
    state.messages = messages;
  }
  function render(shop, escape) {
    const section = (body) =>
      '<section class="panel"><h2>Messenger Inbox</h2><p>নিজস্ব Page-এর আসা টেক্সট মেসেজ। এখানে এখন উত্তর পাঠানো যাবে না।</p><button data-inbox-refresh>রিফ্রেশ</button> ' +
      body +
      '</section>';
    if (state.shop !== shop) return section('<p>Inbox লোড হচ্ছে না। রিফ্রেশ করুন।</p>');
    if (!state.connections.some((c) => c.enabled))
      return section('<p>Messenger Page এখনো Inbox-এর জন্য সক্রিয় নয়।</p>');
    if (state.selected) {
      const messages = [...state.messages]
        .reverse()
        .map(
          (m) =>
            '<div class="panel" style="white-space:pre-wrap;overflow-wrap:anywhere"><small>' +
            escape(new Date(m.sent_at).toLocaleString('bn-BD')) +
            '</small><br>' +
            escape(m.message_text) +
            '</div>'
        )
        .join('');
      return section(
        '<button data-inbox-back>কথোপকথনের তালিকা</button><div class="stack">' +
          (messages || '<p>মেসেজ নেই।</p>') +
          '</div>'
      );
    }
    return section(
      '<div class="stack">' +
        (state.threads
          .map(
            (t, i) =>
              '<button class="row" style="white-space:normal;overflow-wrap:anywhere;text-align:left" data-inbox-thread="' +
              i +
              '"><strong>ক্রেতা · ' +
              escape(t.sender_id.slice(-6)) +
              '</strong><span>' +
              escape(t.message_text.slice(0, 120)) +
              '</span></button>'
          )
          .join('') || '<p>নতুন মেসেজ নেই।</p>') +
        '</div>'
    );
  }
  function back() {
    state.selected = null;
    state.messages = [];
  }
  return { reset, load, open, render, back };
})();
