import test from 'node:test';
import assert from 'node:assert/strict';
import {newMatch,legalCards,act,aiTurn} from '../../src/engine.ts';
import {decode,encode,saveKey} from '../../src/save.ts';
test('wild selection is cancellable and commits only the chosen spectrum; shortcuts respect modifiers',async()=>{
 const nodes=new Map(), listeners=new Map(), timers=new Map();
 const initial=[...Array(100).keys()].map(seed=>newMatch(seed)).find(state=>state.current===0&&state.hands[0].some(c=>c.kind==='wild'&&legalCards(state).includes(c.id)));
 assert.ok(initial);
 const wildCard=initial.hands[0].find(c=>c.kind==='wild');
 let stored=encode(initial), counter=0;
 class Element {
   children=[]; open=false; classList={toggle(){}}; handlers=new Map();
   constructor(id){this.id=id;}
   append(el){this.children.push(el);}
   replaceChildren(...items){this.children=items;}
   setAttribute(){}
   focus(){globalThis.document.activeElement=this;}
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

 const wildButton=()=>get('hand').children.find(c=>c.id===`card-${wildCard.id}`);
 const key=(key,mod={})=>{
   let prevented=false;
   listeners.get('keydown')({key,preventDefault(){prevented=true},...mod});
   return prevented;
 };
 assert.equal(wildButton().disabled,false);
 for(const mod of ['ctrlKey','metaKey','altKey','repeat']){
  assert.equal(key('d',{[mod]:true}),false);
  assert.deepEqual(decode(stored),initial);
 }
 assert.equal(key('p'),true);
 assert.match(get('feedback').textContent,/not available now/);
 assert.deepEqual(decode(stored),initial);
 wildButton().onclick();
 assert.equal(get('wild').open,true);
 assert.equal(key('d'),false);
 assert.deepEqual(decode(stored),initial);
 get('wild').close();
 assert.equal(get('wild').open,false);
 assert.deepEqual(decode(stored),initial);
 assert.equal(wildButton().disabled,false);
 wildButton().onclick();
 const azure=get('spectra').children.find(button=>button.className==='azure');
 assert.ok(azure);
 azure.onclick();
 assert.equal(get('wild').open,false);
 assert.deepEqual(decode(stored),act(initial,0,{type:'play',id:wildCard.id,spectrum:'azure'}));
 assert.match(get('active').textContent,/AZURE IN PLAY/);
 assert.equal(wildButton(),undefined);
});
