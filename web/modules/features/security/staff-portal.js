// Independent Staff Portal: never read a Controller/Customer session or selected store.
import {STORE_CONNECTORS} from '../../../market-control/modules/store-connectors.js';
import {createPortalRuntime,paintPortal,staffRequest} from '../../controller/typed/staff-portal-react.js';
const node=document.getElementById('staff-portal-root');
if(node){
 const primary=STORE_CONNECTORS[0];
 const runtime=createPortalRuntime({request:staffRequest(primary.base,primary.key),visible:()=>!document.hidden,update:v=>paintPortal(node,v,runtime)});
 paintPortal(node,runtime.view(),runtime);
 setInterval(()=>void runtime.refresh(),60000);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)runtime.hidden();else void runtime.refresh()});
 window.addEventListener('pagehide',()=>runtime.clear());
}
