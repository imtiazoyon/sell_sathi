// Legacy dashboard slots; React owns channel navigation, setup, and Website Inbox.
import {esc} from './ui.js';
import {controllerState} from './state.js';
import {MarketProducts} from '../../market-products.js?v=controller-phase4';
import {mountChat,unmountChatView} from '../../market-control/modules/chat.js';
import {MessengerInbox} from '../../messenger-inbox.js?v=inbox1';
import {channelNames,mountChannels,unmountChannels} from './typed/controller-inbox-react.js';
export {channelNames};
export const channels=()=>'<div data-channel-setup></div>';
export function inbox(){
 const tabs='<div data-inbox-tabs></div>';
 if(controllerState.channel==='website'&&MarketProducts.connected())return tabs+'<section class="native-market-inbox" data-website-chat></section>';
 if(controllerState.channel==='meta')return tabs+MessengerInbox.render(controllerState.shop.id,esc);
 return tabs+'<div data-channel-info></div>';
}
export function unmountInboxViews(){unmountChatView();unmountChannels();}
export function mountInboxViews(){
 const active=controllerState.channel,owner=controllerState.dash.role==='owner',connected=MarketProducts.connected();
 mountChannels({tabs:document.querySelector('[data-inbox-tabs]'),setup:document.querySelector('[data-channel-setup]'),info:document.querySelector('[data-channel-info]')},active,owner,connected);
 const host=document.querySelector('[data-website-chat]');if(host&&owner&&connected)mountChat(host);
}
