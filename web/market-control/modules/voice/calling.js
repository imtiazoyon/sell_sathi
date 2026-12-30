import {installHumanCalls} from './human-call.js';
import {state} from '../state.js';
import {session} from '../account-session.js';
import {rpc} from '../api.js';
import {activeStore,primaryStore} from '../config.js';
export const calls=installHumanCalls({rpc,sharedConsent:false,identity:()=>session&&!session.recovery&&state.role==='admin'&&state.data.email&&activeStore().id===primaryStore()?'admin:'+state.data.email:null,onHistory:()=>window.dispatchEvent(new CustomEvent('salessathi-voice-recorded'))});
window.addEventListener('market-store-change',()=>calls.stop());
