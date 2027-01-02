import {STORE_CONNECTORS} from './store-connectors.js';
import {ensureMain} from './main-owner.js';
import {createTemplateAdminConnection} from '../../modules/controller/typed/template-admin-connection.js';
const market=STORE_CONNECTORS[0];
export const templateAdminPort=createTemplateAdminConnection({base:market.base,key:market.key,owner:()=>ensureMain(true),fetcher:(...args)=>fetch(...args),storage:sessionStorage,now:()=>Math.floor(Date.now()/1000)});
