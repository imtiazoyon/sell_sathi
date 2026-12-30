export const $=(id:string)=>document.getElementById(id);
const required=(id:string)=>{const node=$(id);if(!node)throw Error('Missing controller element: '+id);return node};
const replacements:Record<string,string>={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
export const esc=(v:unknown)=>String(v??'').replace(/[&<>"']/g,c=>replacements[c]);
export const nf=new Intl.NumberFormat('bn-BD',{maximumFractionDigits:2}),money=(p:unknown)=>'৳'+nf.format(Number(p)/100);
export function note(text=''){const n=required('status');n.hidden=!text;n.textContent=text}
export function show(view:string){for(const id of ['auth','recovergate','resetgate','shopgate','layout'])required(id).hidden=id!==view}
