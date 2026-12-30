// Owner AI view and legacy draft handling; never promotes Market staff permissions.
import { nf, money } from './ui.js';
import { rpc } from './session.js';
import { refresh, render } from './dashboard.js';
import { controllerState } from './state.js';
import { activeStore } from '../../market-control/modules/config.js';
import { BrainAgent } from '../../brain-agent.js?v=controller-phase1';
import { MarketProducts } from '../../market-products.js?v=controller-phase4';

import {createOwnerAgent} from './typed/owner-agent-runtime.js';
const engine=createOwnerAgent({controllerState,nf,money,rpc:(...args)=>rpc(...args),refresh:()=>refresh(),render:()=>render(),activeStore:()=>activeStore(),BrainAgent,MarketProducts});
export const {resetAgent,initAgent,refreshAgent,agent,mountOwnerAgent,unmountOwnerAgent,askAgent,confirmAgent}=engine;
