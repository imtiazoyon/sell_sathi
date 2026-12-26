const fs=require('fs'),vm=require('vm'),assert=require('assert');
const nodes=new Map(),calls=[],revoked=[];
function el(id){if(!nodes.has(id))nodes.set(id,{hidden:false,textContent:'',innerHTML:'',querySelectorAll:()=>[],setAttribute(){},removeAttribute(){},addEventListener(){}});return nodes.get(id)}
const imgBytes=Uint8Array.of(255,216,255,217);
const document={getElementById:el,querySelectorAll:()=>[],body:el('body'),createElement(tag){if(tag==='canvas')return {getContext:()=>({fillRect(){},drawImage(){}}),toBlob(cb,type){cb(new Blob([imgBytes],{type}))}};return {}}};
const storage=new Map();const context=vm.createContext({console,document,window:{addEventListener(){}},Intl,setInterval(){},URLSearchParams,location:{hash:'',origin:'https://test.local',pathname:'/',search:''},sessionStorage:{getItem(k){return storage.get(k)||null},setItem(k,v){storage.set(k,v)},removeItem(k){storage.delete(k)}},Blob,URL:{createObjectURL(){return 'blob:test'},revokeObjectURL(v){revoked.push(v)}},Image:class{naturalWidth=1600;naturalHeight=800;async decode(){}},fetch:async(url,opts)=>{calls.push({url,opts});return {ok:true,blob:async()=>new Blob([imgBytes],{type:'image/jpeg'})}}});
// Run the extracted production functions in the same mocked DOM/API.
function loadModule(name) {
 const source=fs.readFileSync('web/modules/controller/'+name+'.js','utf8');
 vm.runInContext(source.replace(/^import[\s\S]*?;\s*/gm,'').replace(/^export /gm,''),context,{filename:name+'.js'});
}
for(const name of ['config','state','ui','photos','local-data-views'])loadModule(name);
vm.runInContext("const access=async()=>controllerState.session.access_token;",context);
(async()=>{
 await vm.runInContext(`(async()=>{
 controllerState.session={access_token:'fake',refresh_token:'fake',expires_in:3600};
 controllerState.shop={id:42,name:'Synthetic'};controllerState.dash={products:[{id:9,name:'Sample <b>',stock:3,price_paisa:45050,photo_path:'42/9.jpg'}],orders:[],role:'owner',sales_paisa:0};
 await uploadPhoto(9,new Blob([new Uint8Array(10000)],{type:'image/png'}));
 })()`,context);
 assert.equal(calls[0].url,'https://gkugkjjgjamxqbfmbfzn.supabase.co/storage/v1/object/salessathi-product-photos/42/9.jpg');assert.equal(calls[0].opts.headers.Authorization,'Bearer fake');assert.equal(calls[0].opts.headers['x-upsert'],'true');assert.equal(calls[0].opts.body.type,'image/jpeg');assert(calls[0].opts.body.size<=1048576);
 const rows=vm.runInContext('productRows()',context);assert(rows.includes('data-photo="42/9.jpg"'));assert(rows.includes('data-photo-upload="9"'));assert(rows.includes('Sample &lt;b&gt;'));
 assert.throws(()=>vm.runInContext("photoEndpoint('../wrong',true)",context));
 assert.equal(vm.runInContext("photoEndpoint('42/9.jpg',true)",context),'https://gkugkjjgjamxqbfmbfzn.supabase.co/storage/v1/object/authenticated/salessathi-product-photos/42/9.jpg');
 assert.equal(vm.runInContext('controllerState.dash.products[0].stock',context),3);
 vm.runInContext("controllerState.dash.role='staff'",context);assert(!vm.runInContext('productRows()',context).includes('data-photo-upload'));
 console.log('PASS mocked DOM/API: compressed JPEG payload, auth/upsert, safe URLs, escaped row, staff read-only controls, stock unchanged');
})().catch(e=>{console.error(e);process.exitCode=1})
