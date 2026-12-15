import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import {registerHooks} from 'node:module';
import net from 'node:net';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
import {chromium} from 'playwright';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import fs from 'node:fs';
const root=process.cwd(), scratch=process.argv[2];
assert.ok(scratch,'Pass the coverage runner output directory.');
registerHooks({resolve(s,c,next){return next(s==='./engine'&&c.parentURL?.endsWith('/src/save.ts')?'./engine.ts':s,c)}});
const {act,makeDeck,newMatch}=await import(pathToFileURL(resolve(root,'src/engine.ts')));
const {encode,decode,saveKey}=await import(pathToFileURL(resolve(root,'src/save.ts')));
const pack=makeDeck();
const number=(spectrum,value)=>pack.find(x=>x.kind==='number'&&x.spectrum===spectrum&&x.value===value);
const opening=number('coral',7), wild=pack.find(x=>x.kind==='draw4');
const state=newMatch(41);
state.hands=[[number('gold',3),number('mint',5)],[wild],[number('azure',4)]];
state.discard=[opening];
const inPlay=new Set([opening,...state.hands.flat()].map(x=>x.id));
Object.assign(state,{deck:pack.filter(x=>!inPlay.has(x.id)),active:'coral',current:1,direction:-1});
state.scores[1]=249;
const pending=act(state,1,{type:'play',id:wild.id,spectrum:'gold'});
assert.equal(pending.phase,'challenge');
const expected=act(pending,0,{type:'accept4'});
const fixture=encode(pending);
const dist=fs.mkdtempSync(resolve(os.tmpdir(),'prism-relay-browser-'));
let browser,server;
try{
 const socket=net.createServer();
 await new Promise((ok,fail)=>socket.once('error',fail).listen(0,'127.0.0.1',ok));
 const {port}=socket.address();
 await new Promise(ok=>socket.close(ok));
 const origin='http://127.0.0.1:'+port;
 execFileSync(process.execPath,['node_modules/vite/bin/vite.js','build','--config','tools/coverage/vitest.mjs','--outDir',dist],{stdio:'inherit',timeout:90000});
 server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',String(port),'--strictPort','--outDir',dist],{stdio:'inherit'});
 let ready=false;
 for(let i=0;i<60;i++){if(server.exitCode!==null)throw Error('server failed');try{ready=(await fetch(origin,{signal:AbortSignal.timeout(500)})).ok}catch{}if(ready)break;await delay(200)}
 assert.ok(ready);
 browser=await chromium.launch({chromiumSandbox:true,executablePath:process.env.CHROMIUM_EXECUTABLE || undefined});
 const context=await browser.newContext();
 await context.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
 await context.addInitScript(({key,fixture})=>{if(!localStorage.getItem(key))localStorage.setItem(key,fixture)},{key:saveKey,fixture});
 const page=await context.newPage(), errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin);
 await page.locator('#accept4').waitFor();
 assert.equal(await page.locator('#draw').isDisabled(),true);
 await page.locator('#accept4').click();
 const score=page.locator('#result[open]');
 await score.waitFor();
 assert.match(await score.locator('#result-title').innerText(),/Mira takes the night/);
 const saved=async()=>decode(await page.evaluate(key=>localStorage.getItem(key),saveKey));
 assert.deepEqual(await saved(),expected);
 await page.locator('#view-table').click();
 await page.locator('#show-result').click();
 await page.locator('#next-round').click();
 await page.keyboard.press('Escape');
 assert.deepEqual(await saved(),expected);
 assert.deepEqual(errors,[]);
 const counters=await page.evaluate(()=>globalThis.__coverage__);
 assert.ok(counters?.['src/main.ts']);
 fs.writeFileSync(resolve(scratch,'chromium-challenge-counters.json'),JSON.stringify(counters));
 console.log('Actual Chromium restores a pending Wild Draw Four, scores after the penalty, and cancels rematch without changing the saved result.');
 for(const denied of [false,true]){
  const recovery=await browser.newContext();
  await recovery.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await recovery.addInitScript(({key,denied})=>{
    if(denied)for(const name of ['getItem','setItem']){
      Object.defineProperty(Storage.prototype,name,{value:()=>{throw new DOMException('Denied','SecurityError');}});
    }
    else localStorage.setItem(key,'{not-json');
  },{key:saveKey,denied});
  const recovered=await recovery.newPage(), runtimeErrors=[];
  recovered.on('pageerror',e=>runtimeErrors.push(e.message));
  await recovered.goto(origin);
  assert.match(await recovered.locator('#save-status').innerText(),denied?/Save failed.*keep this tab open/:/Invalid save ignored.*fresh match/);
  const supply=recovered.locator('#supply');
  await recovered.locator("#close-guide").click();
  const before=parseInt(await supply.innerText(),10);
  await recovered.locator('#draw').click();
  assert.ok(parseInt(await supply.innerText(),10)<before,'New match should respond to draw');
  assert.deepEqual(runtimeErrors,[]);
  const data=await recovered.evaluate(()=>globalThis.__coverage__);
  assert.ok(data?.['src/main.ts']);
  fs.writeFileSync(resolve(scratch,denied?'chromium-storage-denied-counters.json':'chromium-corrupt-save-counters.json'),JSON.stringify(data));
  await recovery.close();
 }
 console.log('Corrupt saves start a playable new match, and denied storage keeps play available with a warning.');
}finally{
 if(browser)await browser.close();
 if(server&&server.exitCode===null&&server.signalCode===null){const stop=once(server,'exit');server.kill();await stop}
 fs.rmSync(dist,{recursive:true,force:true});
}
