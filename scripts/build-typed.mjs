import {execFileSync} from 'node:child_process';
import {copyFileSync, mkdirSync, readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {build} from 'esbuild';
const root=fileURLToPath(new URL('../',import.meta.url));
execFileSync(process.execPath,[path.join(root,'node_modules/typescript/bin/tsc'),'-p',path.join(root,'tsconfig.migration.json')],{cwd:root,stdio:'inherit'});
for(const component of ['home-sales-chart','brain-agent','controller-inbox','controller-business','finance','restock','bulk-catalog','staff-management','staff-portal','backup-settings','ai-settings','market-products','standalone-catalog','market-orders','admin-coupons','website-settings','own-shop'])await build({absWorkingDir:root,entryPoints:['src/ui/'+component+'.tsx'],bundle:true,format:'esm',platform:'browser',target:'es2022',jsx:'automatic',minify:true,legalComments:'inline',define:{'process.env.NODE_ENV':'"production"'},outfile:'.typed-build/'+(component==='home-sales-chart'?'home-sales':component)+'-react.js'});
await build({absWorkingDir:root,entryPoints:['src/runtime/rule-agent.ts'],bundle:true,format:'iife',globalName:'SalesAgent',platform:'browser',target:'es2022',footer:{js:"if(typeof module!=='undefined')module.exports=SalesAgent;"},outfile:'.typed-build/rule-agent-global.js'});
const entries=[
 ...["handler","inbox"].map(name=>[".typed-build/meta/"+name+".js","supabase/functions/salessathi-meta-verify/"+name+".js"]),
 ['.typed-build/runtime/business-views-runtime.js','web/modules/controller/typed/business-views-runtime.js'],
 ['.typed-build/runtime/controller-session-cleanup.js','web/modules/controller/typed/controller-session-cleanup.js'],
 ['.typed-build/runtime/controller-finance-runtime.js','web/modules/controller/typed/controller-finance-runtime.js'],
 ['.typed-build/runtime/local-data-runtime.js','web/modules/controller/typed/local-data-runtime.js'],
 ['.typed-build/runtime/password-eye.js','web/password-eye.js'],
 ['.typed-build/rule-agent-global.js','web/agent.js'],
 ['.typed-build/runtime/rule-agent.js','web/modules/controller/typed/rule-agent.js'],
 ...['standalone-orders','standalone-products','standalone-settings','standalone-agent','standalone-state','standalone-ui','standalone-analytics','standalone-admin','standalone-main','standalone-coupons'].map(name=>['.typed-build/runtime/'+name+'.js','web/modules/controller/typed/'+name+'-runtime.js']),
 ...['messenger-inbox','notification-center','controller-chat','market-products','owner-agent'].map(name=>['.typed-build/runtime/'+name+'.js','web/modules/controller/typed/'+name+'-runtime.js']),
 ...['human-call','audio-output'].map(name=>['.typed-build/voice/'+name+'.js','web/market-control/modules/voice/'+name+'.js']),
 ['.typed-build/runtime/controller-actions.js','web/modules/controller/typed/controller-actions-runtime.js'],
 ['.typed-build/runtime/controller-state.js','web/modules/controller/typed/controller-state.js'],
 ['.typed-build/runtime/controller-ui.js','web/modules/controller/typed/controller-ui-runtime.js'],
 ['.typed-build/runtime/controller-dashboard.js','web/modules/controller/typed/controller-dashboard-runtime.js'],
 ['.typed-build/runtime/controller-photos.js','web/modules/controller/typed/controller-photos-runtime.js'],
 ['.typed-build/runtime/template-admin-connection.js','web/modules/controller/typed/template-admin-connection.js'],
 ['.typed-build/runtime/connector-runtime.js','web/modules/controller/typed/connector-runtime.js'],
 ['.typed-build/runtime/main-owner.js','web/modules/controller/typed/main-owner-runtime.js'],
 ['.typed-build/runtime/scoped-market-api.js','web/modules/controller/typed/scoped-market-api.js'],
 ['.typed-build/runtime/market-session.js','web/modules/controller/typed/market-session-runtime.js'],
 ['.typed-build/runtime/controller-auth-ui.js','web/modules/controller/typed/controller-auth-ui-runtime.js'],
 ['.typed-build/runtime/main-session.js','web/modules/controller/typed/main-session.js'],
 ['.typed-build/runtime/controller-router.js','web/modules/controller/typed/controller-router-runtime.js'],
 ['.typed-build/runtime/auth-storage.js','web/modules/controller/typed/auth-storage.js'],
 ['.typed-build/runtime/main-session.js','web/modules/controller/typed/main-session-runtime.js'],
 ['.typed-build/worker/ai-usage.mjs','worker/ai-usage.mjs'],
 ['.typed-build/worker/ai-instructions.mjs','worker/ai-instructions.mjs'],
 ...['contracts','shared-context','voice-demo','gemini-text-pilot','gemini-fixture','index','brain'].map(name=>['.typed-build/worker/'+name+'.mjs','worker/'+name+'.mjs']),
 ['.typed-build/home-sales-react.js','web/modules/controller/typed/home-sales-react.js'],
 ['.typed-build/brain-agent-react.js','web/modules/controller/typed/brain-agent-react.js'],
 ['.typed-build/controller-inbox-react.js','web/modules/controller/typed/controller-inbox-react.js'],
 ['.typed-build/controller-business-react.js','web/modules/controller/typed/controller-business-react.js'],
 ['.typed-build/business/market-analytics.js','web/modules/controller/typed/market-analytics-model.js'],
 ['.typed-build/finance-react.js','web/modules/controller/typed/finance-react.js'],
 ['.typed-build/restock-react.js','web/modules/controller/typed/restock-react.js'],
 ['.typed-build/bulk-catalog-react.js','web/modules/controller/typed/bulk-catalog-react.js'],
 ['.typed-build/catalog/catalog-sheet.js','web/modules/controller/typed/catalog-sheet-model.js'],
 ['.typed-build/staff-management-react.js','web/modules/controller/typed/staff-management-react.js'],
 ['.typed-build/staff-portal-react.js','web/modules/controller/typed/staff-portal-react.js'],
 ['.typed-build/backup-settings-react.js','web/modules/controller/typed/backup-settings-react.js'],
 ['.typed-build/security/backup-crypto.js','web/modules/controller/typed/backup-crypto-model.js'],
 ['.typed-build/ai-settings-react.js','web/modules/controller/typed/ai-settings-react.js'],
 ['.typed-build/market-products-react.js','web/modules/controller/typed/market-products-react.js'],
 ['.typed-build/catalog/product-model.js','web/modules/controller/typed/catalog-product-model.js'],
 ['.typed-build/standalone-catalog-react.js','web/modules/controller/typed/standalone-catalog-react.js'],
 ['.typed-build/market-orders-react.js','web/modules/controller/typed/market-orders-react.js'],
 ['.typed-build/admin-coupons-react.js','web/modules/controller/typed/admin-coupons-react.js'],
 ['.typed-build/website-settings-react.js','web/modules/controller/typed/website-settings-react.js'],
 ['.typed-build/own-shop-react.js','web/modules/controller/typed/own-shop-react.js']
];
for(const [from,to] of entries){
 const generated=path.join(root,from),target=path.join(root,to);
 if(process.argv.includes('--check')){
  if(!readFileSync(generated).equals(readFileSync(target)))throw Error('Generated module differs: '+to);
 }else{mkdirSync(path.dirname(target),{recursive:true});copyFileSync(generated,target);}
}
