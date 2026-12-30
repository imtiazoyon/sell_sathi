import assert from 'node:assert/strict';
import {createStandaloneState} from '../web/modules/controller/typed/standalone-state-runtime.js';
const data=new Map([['fixture',JSON.stringify({token:'fixture-legacy'})],['fixture-cart','{"1":2}']]);
const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
const {state,persist}=createStandaloneState({key:'fixture',storage:()=>storage});
assert.equal(state.token,'fixture-legacy');assert.deepEqual(state.cart,{'1':2});assert.equal(state.role,null);state.role='admin';state.data.email='fixture-private';state.cart={'2':4};persist();assert.equal(data.get('fixture-cart'),'{"2":4}');assert(!data.get('fixture').includes('fixture-private'));
const restored=createStandaloneState({key:'fixture',storage:()=>storage});assert.equal(restored.state.role,null);assert.deepEqual(restored.state.cart,{'2':4});assert.equal(restored.state.data.email,undefined);
assert.deepEqual(createStandaloneState({key:'fixture',storage:()=>{throw Error('denied')}}).state.cart,{});
console.log('PASS typed standalone state: exact existing persistence format, verified role not restored, private data not persisted.');
