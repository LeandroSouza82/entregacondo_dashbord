import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

function service({active=true,company='company-a',data=[],error=null}={}) {
 const calls=[];const query={};
 for(const name of ['select','eq','ilike','order'])query[name]=(...args)=>{calls.push([name,...args]);return query;};
 query.range=async(...args)=>{calls.push(['range',...args]);return {data,error};};
 const exports={};
 const source=fs.readFileSync(new URL('../src/features/routes/services/listarEnderecosSalvos.ts',import.meta.url),'utf8');
 vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{
   exports,require:name=>name.includes('/company')?{hasActiveSupabaseSession:async()=>active,requireCompanyId:async()=>company}:
     {isSupabaseConfigured:true,supabase:{from:table=>{calls.push(['from',table]);return query;}}},
 });
 return {list:exports.listarEnderecosSalvos,calls};
}
test('opening an empty search lists saved records scoped to the authenticated company',async()=>{
 const s=service({data:[{id:'one',nome_identificador:'Vogel'}]});
 const result=await s.list({empresaId:'company-a'});
 assert.equal(result.itens[0].nome_identificador,'Vogel');
 assert.ok(s.calls.some(c=>c[0]==='eq'&&c[1]==='empresa_id'&&c[2]==='company-a'));
 assert.equal(s.calls.filter(c=>c[0]==='ilike').length,0);
});
test('no session, unknown company and conflicting tenant never query the address table',async()=>{
 for(const options of [{active:false},{company:''},{company:'company-b'}]){
   const s=service(options);await assert.rejects(s.list({empresaId:'company-a'}));assert.equal(s.calls.length,0);
 }
});
test('name and address filters query only their corresponding columns',async()=>{
 for(const [campo,coluna] of [['nome','nome_identificador'],['endereco','endereco_completo']]){
   const s=service();await s.list({campo,termo:'Vogel'});
   const filter=s.calls.find(c=>c[0]==='ilike');assert.equal(filter[1],coluna);assert.equal(filter[2],'%Vogel%');
 }
});
test('pagination exposes more than the old ten-record suggestion limit with stable ordering',async()=>{
 const records=Array.from({length:31},(_,i)=>({id:String(i)}));const s=service({data:records});
 const first=await s.list({inicio:0});assert.equal(first.itens.length,30);assert.equal(first.temMais,true);
 await s.list({inicio:30});
 assert.deepEqual(s.calls.filter(c=>c[0]==='range'),[['range',0,30],['range',30,60]]);
 assert.ok(s.calls.some(c=>c[0]==='order'&&c[1]==='id'));
});
test('literal wildcard characters cannot expand a saved-address search',async()=>{
 const s=service();await s.list({termo:'A%_B'});
 assert.equal(s.calls.find(c=>c[0]==='ilike')[2],'%A\\%\\_B%');
});
test('database failures produce a retryable error instead of an empty list',async()=>{
 const s=service({error:{message:'failure'}});await assert.rejects(s.list({}),/Tente novamente/);
});
