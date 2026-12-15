import test from 'node:test';
import assert from 'node:assert/strict';
import {act,newMatch} from '../../src/engine.ts';
import {decode,saveKey} from '../../src/save.ts';

test('a corrupt save opens the guide, then a keyboard draw marks the only playable card',async()=>{
 const seed=[...Array(100).keys()].find(n=>act(newMatch(n),0,{type:'draw'}).phase==='drawn');
 assert.notEqual(seed,undefined);
 let stored='{bad save',beforeSave;
 const nodes=new Map(), listeners=new Map();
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
  document:{querySelector:()=>get('app'),getElementById:get,createElement:()=>new Element(),addEventListener:(k,f)=>listeners.set(k,f)},
  window:{addEventListener:(k,f)=>listeners.set(k,f)},
  localStorage:{getItem:k=>{assert.equal(k,saveKey);return stored;},setItem(k,v){assert.equal(k,saveKey);beforeSave=stored;stored=v;}},
  setTimeout(){return 1;},clearTimeout(){},
 });
 const oldNow=Date.now;
 try{Date.now=()=>seed;await import('../../src/main.ts');}finally{Date.now=oldNow;}
 assert.equal(beforeSave,'{bad save');
 assert.equal(get('guide').open,true);
 assert.match(get('save-status').textContent,/invalid save ignored/i);
 assert.match(get('feedback').textContent,/welcome/i);
 const clean=decode(stored);assert.deepEqual(clean,newMatch(seed));
 get('close-guide').onclick();
 function key(name){let hit=false;listeners.get('keydown')({key:name,preventDefault(){hit=true;}});assert.ok(hit);}
 key('d');
 const drawn=decode(stored);assert.deepEqual(drawn,act(clean,0,{type:'draw'}));
 assert.match(get('turn').textContent,/play the drawn card or pass/);
 assert.match(get('hand-help').textContent,/Only the drawn card/);
 const playable=get('hand').children.filter(card=>!card.disabled);
 assert.equal(playable.length,1);
 assert.match(playable[0].attrs['aria-label'],/drawn card/);
 key('p');
 assert.deepEqual(decode(stored),act(drawn,0,{type:'pass'}));
});
