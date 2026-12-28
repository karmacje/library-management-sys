import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import Module from 'node:module';
import { fileURLToPath } from 'node:url';
const filename=fileURLToPath(new URL('../lib/gemini-extraction.ts',import.meta.url));
const mod=new Module(filename); mod.paths=Module._nodeModulePaths(fileURLToPath(new URL('../lib',import.meta.url)));
mod._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,filename);
const {extractCovers}=mod.exports;
const input=id=>({id,mimeType:'image/jpeg',data:'YWJj'});
const row=(id,extra={})=>({id,status:'ready',title:'Café',author:'',publisher:'',confidence:.95,fieldConfidence:{title:.95,author:0,publisher:0},...extra});
const opts=rows=>({apiKey:'fixture',model:'gemini-3.5-flash-lite',generateContent:async()=>({text:JSON.stringify({items:rows}),usageMetadata:{totalTokenCount:42,secret:'excluded'}})});
test('stable identity, blank optional fields, exceptions and safe usage',async()=>{
 const result=await extractCovers([input('a'),input('b')],opts([row('b',{confidence:.2}),row('a')]));
 assert.deepEqual(result.items.map(x=>[x.id,x.status,x.author]),[['a','ready',''],['b','needs-attention','']]);
 assert.deepEqual(result.usage,{totalTokenCount:42});
});
test('duplicate/missing/malformed IDs isolate without contaminating valid rows',async()=>{
 const result=await extractCovers(['a','b','c'].map(input),opts([row('a'),row('a'),row('c'),row('unknown')]));
 assert.deepEqual(result.items.map(x=>x.status),['error','error','ready']);
});
test('bounded input rejects before provider invocation',async()=>{
 await assert.rejects(extractCovers(Array.from({length:7},(_,i)=>input(String(i))),opts([])),e=>e.status===400);
});
test('timeouts and provider errors are sanitized',async()=>{
 await assert.rejects(extractCovers([input('a')],{...opts([]),timeoutMs:5,generateContent:()=>new Promise(()=>{})}),e=>e.status===504);
 await assert.rejects(extractCovers([input('a')],{...opts([]),generateContent:async()=>{throw {status:429,message:'secret'};}}),e=>e.status===429&&e.retryAfterSeconds===60&&!e.message.includes('secret'));
});


test('75 percent threshold, non-books, unreadable and malformed fields remain explicit',async()=>{
 const r=await extractCovers(['a','b','c','d'].map(input),opts([row('a',{confidence:.75}),row('b',{status:'non-book',title:''}),row('c',{status:'unreadable',title:''}),row('d',{confidence:2})]));
 assert.deepEqual(r.items.map(x=>x.status),['ready','non-book','unreadable','error']);
});
test('provider retry metadata, 503 and malformed JSON remain recoverable without secret exposure',async()=>{
 await assert.rejects(extractCovers([input('a')],{...opts([]),generateContent:async()=>{throw {status:429,error:{details:[{retryDelay:'17.5s'}]}};}}),e=>e.retryAfterSeconds===18);
 await assert.rejects(extractCovers([input('a')],{...opts([]),generateContent:async()=>{throw {status:503,message:'sensitive-provider-body'};}}),e=>e.status===503&&!e.message.includes('sensitive'));
 const r=await extractCovers([input('a')],{...opts([]),generateContent:async()=>({text:'not-json'})});assert.equal(r.items[0].status,'error');
});

test('per-field confidence is required, validated and routes populated uncertainty without penalizing blanks',async()=>{
const r=await extractCovers(['a','b','c','d','e'].map(input),opts([row('a',{fieldConfidence:undefined}),row('b',{fieldConfidence:{title:1.1,author:0,publisher:0}}),row('c',{fieldConfidence:{title:.75,author:0,publisher:0}}),row('d',{author:'Known Author',fieldConfidence:{title:.95,author:.5,publisher:0}}),row('e',{fieldConfidence:{title:'.95',author:0,publisher:0}})]));
assert.deepEqual(r.items.map(x=>x.status),['error','error','ready','needs-attention','error']);assert.deepEqual(r.items[2].fieldConfidence,{title:.75,author:0,publisher:0});
});

test('each field rejects missing, negative, excessive and nonnumeric confidence independently',async()=>{
for(const field of ['title','author','publisher'])for(const bad of [undefined,-.01,1.01,null,'high']){
const confidence={title:.95,author:0,publisher:0,[field]:bad};const r=await extractCovers([input('a')],opts([row('a',{fieldConfidence:confidence})]));assert.equal(r.items[0].status,'error');
}
});
