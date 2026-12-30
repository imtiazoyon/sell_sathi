// Test the actual generated TypeScript runtime, not extracted source strings.
const assert=require('node:assert/strict');
(async()=>{
 const {createPhotoRuntime,jpegPhoto,photoPath,photoEndpoint}=await import('../web/modules/controller/typed/controller-photos-runtime.js');
 const calls=[],revoked=[];let shop=42,token='synthetic',view={dataset:{photo:'42/9.jpg'},isConnected:true,replaceChildren(img){this.image=img}};
 global.document={createElement(tag){if(tag==='canvas')return {getContext:()=>({fillRect(){},drawImage(){}}),toBlob(cb,type){cb(new Blob([Uint8Array.of(255,216,255,217)],{type}))}};return {}}};
 global.Image=class{naturalWidth=1600;naturalHeight=800;async decode(){}};
 const makeObject=URL.createObjectURL,revokeObject=URL.revokeObjectURL;URL.createObjectURL=()=> 'blob:synthetic';URL.revokeObjectURL=v=>revoked.push(v);
 try{
  const base='https://synthetic-main.invalid',key='public-fixture';
  const runtime=createPhotoRuntime({base,key,shop:()=>shop,token:()=>token,access:async()=>token,fetcher:async(url,opts)=>{calls.push({url,opts});return new Response(new Blob([Uint8Array.of(255,216,255,217)],{type:'image/jpeg'}))},content:()=>({querySelectorAll:()=>[view]})});
  const png=new Blob([new Uint8Array(10000)],{type:'image/png'});
  const jpeg=await jpegPhoto(png);assert.equal(jpeg.type,'image/jpeg');assert(jpeg.size<=1048576);
  await runtime.uploadPhoto(9,png);assert.equal(calls[0].url,base+'/storage/v1/object/salessathi-product-photos/42/9.jpg');assert.equal(calls[0].opts.headers.Authorization,'Bearer synthetic');assert.equal(calls[0].opts.headers['x-upsert'],'true');assert.equal(calls[0].opts.body.type,'image/jpeg');
  assert.throws(()=>photoEndpoint(base,'../wrong',true));assert.equal(photoPath(42,9),'42/9.jpg');assert.throws(()=>photoPath('wrong',9));
  await runtime.loadPhotos();assert.equal(calls.length,2);assert.equal(view.image.src,'blob:synthetic');assert.equal(calls[1].url,base+'/storage/v1/object/authenticated/salessathi-product-photos/42/9.jpg');
  runtime.clearPhotos();assert(revoked.includes('blob:synthetic'));
  const before=calls.length;view.dataset.photo='43/9.jpg';await runtime.loadPhotos();assert.equal(calls.length,before);
  await assert.rejects(()=>runtime.uploadPhoto(9,png,()=>false),/দোকান সংযোগ/);assert.equal(calls.length,before);
  const delayed=createPhotoRuntime({base,key,shop:()=>shop,token:()=>token,access:async()=>token,content:()=>null,encode:async()=>{shop=43;return jpeg},fetcher:async()=>{throw Error('unexpected upload')}});
  await assert.rejects(()=>delayed.uploadPhoto(9,png),/দোকান সংযোগ/);
  console.log('PASS actual typed photo JPEG compression, scoped upload/read, auth, invalid path, revoke, stale shop/guard');
 }finally{URL.createObjectURL=makeObject;URL.revokeObjectURL=revokeObject;delete global.document;delete global.Image}
})().catch(e=>{console.error(e);process.exitCode=1});
