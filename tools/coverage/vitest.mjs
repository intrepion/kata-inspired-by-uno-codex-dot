import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {createInstrumenter}=require('istanbul-lib-instrument');
const cfg=JSON.parse(fs.readFileSync(new URL('./scope.json', import.meta.url),'utf8'));
const files=new Map(Object.keys(cfg.scope).map(name=>[pathToFileURL(path.resolve(name)).href,{name}]));
export default {
 plugins:[{
   name:'private-authored-source-coverage', enforce:'pre',
   transform(code,id){
     const file=files.get(pathToFileURL(id).href);
     if(!file)return;
     if(code!==fs.readFileSync(file.name,'utf8'))throw Error('Unexpected pre-transform input '+file.name);
     const instrumenter=createInstrumenter({esModules:true,parserPlugins:['typescript'],compact:false,coverageGlobalScope:'globalThis',coverageGlobalScopeFunc:false});
     return {code:instrumenter.instrumentSync(code,file.name),map:null};
   }
 }],
 test:{include:['tests/*.test.ts'],setupFiles:['./tools/coverage/setup.mjs']}
};
