// Channel tabs, setup guidance and Inbox rendering.
import { esc } from './ui.js';
import { controllerState } from './state.js';
import { MarketProducts } from '../../market-products.js?v=controller-phase4';
import { chatView } from '../../market-control/modules/chat.js';
import { MessengerInbox } from '../../messenger-inbox.js?v=inbox1';

export const channelNames = {
  website: 'Website',
  whatsapp: 'WhatsApp',
  meta: 'Facebook / Meta',
  instagram: 'Instagram'
};

export function channels() {
  return (
    '<section class="panel"><h2>চ্যানেল সেটআপ</h2><div class="row"><div><strong>Website</strong><p class="muted">Market account</p></div>' +
    (controllerState.dash.role === 'owner'
      ? '<button data-market-open>' +
        (MarketProducts.connected() ? 'সংযোগ ও পণ্য' : 'Connect Market') +
        '</button>'
      : '<small>Owner only</small>') +
    '</div>' +
    ['whatsapp', 'meta', 'instagram']
      .map(
        (c) =>
          '<details class="channel-details"><summary>' +
          channelNames[c] +
          ' · ' +
          (c === 'meta' ? 'Messenger pilot' : 'সংযুক্ত নয়') +
          '</summary><p class="muted">' +
          (c === 'meta'
            ? 'Messenger webhook প্রস্তুত; Meta approval ও বাস্তব message test বাকি।'
            : 'Official Meta ' +
              channelNames[c] +
              ' Business API সংযোগ পরে চালু করতে হবে। কোনো token এই পেজে সংরক্ষণ করা হয় না।') +
          '</p>' +
          (c === 'whatsapp'
            ? '<p class="muted">প্রথমে Meta WhatsApp Business account ও business phone প্রস্তুত করতে হবে। <a class="link" href="https://developers.facebook.com/documentation/business-messaging/whatsapp/overview/" target="_blank" rel="noopener noreferrer">অফিসিয়াল setup guide</a></p>'
            : '') +
          '</details>'
      )
      .join('') +
    '</section>'
  );
}

export function inbox() {
  const tabs =
    '<div class="inbox-tabs" role="tablist" aria-label="Inbox channels">' +
    Object.entries(channelNames)
      .map(
        ([id, label]) =>
          '<button role="tab" aria-selected="' +
          (controllerState.channel === id) +
          '" class="' +
          (controllerState.channel === id ? 'primary' : '') +
          '" data-inbox-channel="' +
          id +
          '">' +
          label +
          '</button>'
      )
      .join('') +
    '</div>';
  if (controllerState.channel === 'website')
    return (
      tabs +
      (MarketProducts.connected()
        ? '<section class="native-market-inbox">' + chatView() + '</section>'
        : '<section class="panel"><h2>Website Inbox</h2><p>Market admin account Connect করলে একই customer chat এখানে আসবে।</p>' +
          (controllerState.dash.role === 'owner'
            ? '<button class="primary" data-market-open>Connect Market</button>'
            : '') +
          '</section>')
    );
  if (controllerState.channel === 'meta')
    return tabs + MessengerInbox.render(controllerState.shop.id, esc);
  return (
    tabs +
    '<section class="panel"><h2>' +
    channelNames[controllerState.channel] +
    ' Inbox</h2><p class="muted">এখনও সংযুক্ত নয়। চ্যানেল সেটআপ Settings-এ আছে।</p><button data-go="settings">চ্যানেল সেটআপ</button></section>'
  );
}
