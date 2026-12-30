import assert from 'node:assert/strict';
import {BrainAgent as agent} from '../web/brain-agent.js';
const saved=globalThis.fetch;
const credentials=async()=>({shop:1,mainToken:'fixture.main',marketToken:'fixture.market',ownerUid:'owner',ownerEmail:'fixture@example.invalid',storeId:'fixture'});
const proposal={action:'product_hide',key:'12345678-1234-4321-8765-123456789abc',data:{id:1,revision:2,active:false},description:'Hide fixture product',old:{active:true}};
const reply=(p=proposal)=>Response.json({mode:'owner',reply:'<img src=x>',proposal:p});
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {resolve,promise}};
try{
 agent.reset(1);
 let calls=0;
 globalThis.fetch=async(url,opts)=>{calls++;assert.equal(url,'/api/agent/chat');assert.equal(opts.headers.Authorization,'Bearer fixture.main');assert.equal(opts.headers['X-Market-Authorization'],'Bearer fixture.market');return reply()};
 const waiting=deferred();const ask=agent.ask('old',()=>waiting.promise);agent.reset(1);waiting.resolve(await credentials());await ask;assert.equal(calls,0);assert.deepEqual(agent.snapshot().messages,[]);
 const pending=deferred();globalThis.fetch=()=>pending.promise;const old=agent.ask('old',credentials);await Promise.resolve();agent.reset(1);pending.resolve(reply());await old;assert.deepEqual(agent.snapshot().messages,[]);assert.equal(agent.snapshot().proposal,null);
 globalThis.fetch=async()=>reply();await agent.ask('new',credentials);assert.equal(agent.snapshot().proposal.description,proposal.description);assert.equal(agent.snapshot().messages.at(-1).text,'<img src=x>');
 let gate;const execution=deferred();const approved=agent.approve(async(p,g)=>{assert.deepEqual(p,proposal);gate=g;await execution.promise});assert(gate.isCurrent());agent.reset(1);assert(!gate.isCurrent());execution.resolve();await approved;assert.deepEqual(agent.snapshot().messages,[]);
 // Scope is unchanged but an independently changed actor must not receive previous chat history.
 globalThis.fetch=async()=>reply();await agent.ask('old actor',credentials);
 globalThis.fetch=async(_url,opts)=>{assert.deepEqual(JSON.parse(opts.body).history,[]);return reply({...proposal,action:'delete_everything'})};
 await agent.ask('new actor',async()=>({...await credentials(),ownerUid:'different'}));assert.equal(agent.snapshot().proposal,null);assert(!JSON.stringify(agent.snapshot()).includes('old actor'));
 globalThis.fetch=async()=>reply({...proposal,data:{id:1,revision:2,active:'yes'}});await agent.ask('bad proposal',credentials);assert.equal(agent.snapshot().proposal,null);
 globalThis.fetch=async()=>reply();await agent.ask('valid',credentials);let writes=0;await agent.approve(async(_,g)=>{assert(g.isCurrent());assert.equal(g.identity.ownerUid,'owner');writes++});assert.equal(writes,1);assert.equal(agent.snapshot().proposal,null);
 const pilot=deferred();globalThis.fetch=async(_url,opts)=>{assert(!JSON.stringify(opts).includes('fixture.market'));return pilot.promise};const running=agent.testGemini('product',true,credentials);await Promise.resolve();agent.reset(1);pilot.resolve(Response.json({synthetic:true,model:'gemini-3.5-flash-lite',reply:'old pilot',elapsedMs:10,calls:1}));await running;assert.equal(agent.snapshot().pilotResult,null);
 globalThis.fetch=async()=>Response.json({synthetic:true,model:'gemini-3.5-flash-lite',reply:'bad timing',elapsedMs:'not number',calls:1});await agent.testGemini('product',true,credentials);assert.match(agent.snapshot().pilotResult,/Test ব্যর্থ/);assert(!agent.snapshot().pilotResult.includes('NaN'));
}finally{globalThis.fetch=saved;agent.reset()}
console.log('PASS typed Owner Agent: stale same-shop credentials and replies, approval guard, actor isolation, exact proposal and consent-only pilot metadata.');
