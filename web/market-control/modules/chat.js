import {calls} from './voice/calling.js';
import {paintInbox,unmountInbox,decodeThreads,decodeHistory,decodeSend,decodeCalls,mergeMessages,validFilter,decodeCustomerHistory,visibleInbound,decodeReadReceipt} from '../../modules/controller/typed/controller-inbox-react.js';
import {activeStore,storeGeneration} from './config.js';
import {binding} from './main-owner.js';
import {state} from './state.js';
import {session,accountGeneration} from './account-session.js';
import {rpc} from './api.js';
import {requestRender,run,toast} from './ui.js';

import {createControllerChat} from '../../modules/controller/typed/controller-chat-runtime.js';
export const {unmountChatView,stopChat,activateChat,mountChat,handleChatClick,handleChatInput,handleChatSubmit}=createControllerChat({calls,paintInbox,unmountInbox,decodeThreads,decodeHistory,decodeSend,decodeCalls,mergeMessages,validFilter,decodeCustomerHistory,visibleInbound,decodeReadReceipt,activeStore,storeGeneration,binding,state,session:()=>session,accountGeneration:()=>accountGeneration,rpc,requestRender,run,toast});
