import test from 'node:test';
import assert from 'node:assert/strict';
import {act,makeDeck,newMatch} from '../../src/engine.ts';
import {decode,encode,saveKey} from '../../src/save.ts';

test('a human calls Relay, wins a dealt round and starts the next round without resetting points',async()=>{
 const pack=makeDeck();
 const number=(spectrum,value)=>pack.find(c=>c.kind==='number'&&c.spectrum===spectrum&&c.value===value);
 const first=number('coral',3),last=number('coral',4),opening=number('coral',7);
 const seed=newMatch(42),offSuit=[number('mint',8),number('azure',9)];
 seed.hands=[[first,last],[number('gold',8)],[number('mint',9)]];
 seed.discard=[opening];
 const used=new Set([opening,...seed.hands.flat(),...offSuit].map(c=>c.id));
 seed.deck=[...pack.filter(c=>!used.has(c.id)),...offSuit];
 seed.active='coral';
 let stored=encode(seed),id=0,failWrite=false;
 assert.deepEqual(decode(stored),seed);
 const nodes=new Map(),listeners=new Map(),timers=new Map();
 class Element {
  children=[];handlers=new Map();classList={toggle(){}};open=false;attrs={};
  constructor(id){this.id=id;}
  append(el){this.children.push(el);}
  replaceChildren(...els){this.children=els;}
  setAttribute(k,v){this.attrs[k]=v;}
  focus(){document.activeElement=this;}
  addEventListener(k,f){this.handlers.set(k,f);}
  showModal(){this.open=true;}
  close(){this.open=false;this.handlers.get('close')?.();}
 }
 const get=id=>{if(!nodes.has(id))nodes.set(id,new Element(id));return nodes.get(id);};
 Object.assign(globalThis,{
  document:{hidden:false,querySelector:()=>get('app'),getElementById:get,createElement:()=>new Element(),addEventListener:(k,f)=>listeners.set(k,f)},
  window:{addEventListener:(k,f)=>listeners.set(k,f)},
  localStorage:{getItem:k=>{assert.equal(k,saveKey);return stored;},setItem(k,v){assert.equal(k,saveKey);if(failWrite)throw Error('denied');stored=v;}},
  setTimeout(callback){timers.set(++id,callback);return id;},clearTimeout(i){timers.delete(i);},
 });
 await import('../../src/main.ts');
 const card=x=>get('hand').children.find(b=>b.id===`card-${x.id}`);
 const key=k=>{let sent=false;listeners.get('keydown')({key:k,preventDefault(){sent=true;}});return sent;};
 const read=()=>decode(stored);
 assert.match(get('feedback').textContent,/Two cards|Saved match restored/);
 get('rules').onclick();card(first).onclick();assert.deepEqual(read(),seed);
 get('close-guide').onclick();
 assert.equal(key('r'),true);
 assert.equal(read().declared,true);
 assert.equal(get('declare').disabled,true);
 get('declare').onclick();assert.equal(read().revision,seed.revision+1);
 card(first).onclick();assert.equal(read().hands[0].length,1);
 document.hidden=true;listeners.get('visibilitychange')();assert.equal(timers.size,0);
 document.hidden=false;listeners.get('visibilitychange')();
 for(let i=0;i<8&&read().current!==0;i++){const [token,callback]=timers.entries().next().value;timers.delete(token);callback();}
 assert.equal(read().current,0);
 card(last).onclick();
 const won=read();assert.equal(won.winner,0);assert.equal(won.phase,'round');
 assert.ok(won.scores[0]>0);
 assert.match(get('result-title').textContent,/You carried the light/);
 get('next-round').onclick();
 assert.deepEqual(read(),act(won,won.current,{type:'next'}));
 assert.deepEqual(read().scores,won.scores);
 // End the bot sequence before testing a write failure during manual reset.
 get('reset').onclick();failWrite=true;
 get('confirm-reset').onclick();get('confirm').close();
 assert.match(get('feedback').textContent,/fresh match/);
 assert.match(get('save-status').textContent,/Save failed/);
 assert.equal(read().round,2);
});
