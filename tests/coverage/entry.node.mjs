import test from 'node:test';
import assert from 'node:assert/strict';
import {newMatch,legalCards,act,aiTurn} from '../../src/engine.ts';
import {decode,encode,saveKey} from '../../src/save.ts';
test('restore a seeded match, cancel a pending bot on page hide, and resume it on return',async()=>{
 const nodes=new Map(), listeners=new Map(), timers=new Map();
 let stored=encode(newMatch(13)), counter=0;
 class Element {
   children=[]; open=false; classList={toggle(){}}; handlers=new Map();
   constructor(id){this.id=id;}
   append(el){this.children.push(el);}
   replaceChildren(...items){this.children=items;}
   setAttribute(){}
   addEventListener(n,f){this.handlers.set(n,f);}
   showModal(){this.open=true;}
   close(){this.open=false;this.handlers.get('close')?.();}
 }
 const get=id=>{if(!nodes.has(id))nodes.set(id,new Element(id));return nodes.get(id);};
 Object.assign(globalThis,{
  document:{querySelector:()=>get('app'),getElementById:get,createElement:()=>new Element(),addEventListener:(n,f)=>listeners.set(n,f)},
  window:{addEventListener:(n,f)=>listeners.set(n,f)},
  localStorage:{getItem:k=>{assert.equal(k,saveKey);return stored;},setItem:(k,v)=>{assert.equal(k,saveKey);stored=v;}},
  setTimeout:f=>{timers.set(++counter,f);return counter;},clearTimeout:i=>timers.delete(i)
 });
 await import('../../src/main.ts');
 const initial=decode(stored); assert.ok(initial);
 assert.match(get('feedback').textContent,/Saved match restored/);
 get('rules').onclick(); assert.equal(get('guide').open,true);
 get('draw').onclick(); assert.deepEqual(decode(stored),initial);
 get('close-guide').onclick(); assert.equal(get('guide').open,false);
 let model=act(initial,0,{type:'draw'});
 get('draw').onclick(); assert.deepEqual(decode(stored),model);
 if(model.phase==='drawn'){
   assert.match(get('hand-help').textContent,/Only the drawn card/);
   get('pass').onclick(); model=act(model,0,{type:'pass'});
   assert.deepEqual(decode(stored),model);
 }
 assert.notEqual(model.current,0); assert.equal(timers.size,1);
 const stale=timers.values().next().value;
 listeners.get('pagehide')(); assert.equal(timers.size,0);
 stale(); assert.deepEqual(decode(stored),model);
 listeners.get('visibilitychange')(); assert.equal(timers.size,1);
 timers.values().next().value();
 assert.deepEqual(decode(stored),aiTurn(model));
 get('reset').onclick(); assert.equal(get('confirm').open,true);
 get('confirm-reset').onclick(); const fresh=decode(stored);
 assert.ok(fresh); assert.deepEqual(fresh.scores,[0,0,0]); assert.equal(fresh.round,1);
 assert.notDeepEqual(fresh,model);
 assert.equal(decode('{invalid'),null);
 assert.ok(Array.isArray(legalCards(fresh)));
});
