import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';import ts from 'typescript';
function service({company='company-a',rows=[],failure=false,foreign=false}={}){
 const calls=[];let offset=0;
 const q={};for(const op of ['select','eq','gte','lt','order'])q[op]=(...args)=>{calls.push([op,...args]);return q;};
 q.range=(a,b)=>{offset=a;calls.push(['range',a,b]);return q;};q.abortSignal=async()=>({data:rows.slice(offset,offset+500),error:failure?{message:'denied'}:null});
 const exports={};const source=fs.readFileSync(new URL('../src/features/history/attendanceHistory.ts',import.meta.url),'utf8');
 vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:1,target:9}}).outputText,{exports,Date,Number,DOMException,require:name=>name.includes('/company')?{requireCompanyId:async()=>{if(!company)throw Error('No company');return company;}}:{supabase:{from:name=>{calls.push(['from',name]);return q;}}}});
 return {...exports,calls};
}
function row(i=0){return{id:String(i),entrega_id:'delivery-'+i,motorista_id:'driver',data_hora_conclusao:'2026-10-30T12:00:00Z',sucesso:true,tempo_total_minutos:'12.5',entregas:{empresa_id:'company-a',codigo_rastreio:'EC-'+i,destinatario_nome:'Cliente',tipo_tarefa:'entrega'},motoristas:{nome:'Leandro'},clientes_enderecos:{endereco_completo:'Rua teste'}};}
test('history is company-scoped, paginated and includes the entire selected end date',async()=>{
 const s=service({rows:Array.from({length:501},(_,i)=>row(i))});const result=await s.loadAttendanceHistory('2026-10-01','2026-10-30',new AbortController().signal);
 assert.equal(result.length,501);assert.ok(s.calls.some(c=>c[0]==='eq'&&c[1]==='entregas.empresa_id'&&c[2]==='company-a'));
 assert.deepEqual(s.calls.filter(c=>c[0]==='range'),[['range',0,499],['range',500,999]]);
 assert.equal(result[0].minutes,12.5);const last=s.calls.find(c=>c[0]==='lt')[2];assert.equal(new Date(last).getDate(),31);
});
test('failed results remain separate and never lower the successful attendance average',()=>{
 const s=service();const result=s.summarizeAttendance([{success:true,minutes:20},{success:false,minutes:2},{success:true,minutes:10}]);
 assert.equal(result.total,3);assert.equal(result.completed,2);assert.equal(result.failed,1);assert.equal(result.average,15);
 assert.equal(s.summarizeAttendance([]).average,null);
 const aberto=s.summarizeAttendance([{success:true,minutes:9999.99},{success:true,minutes:8}]);assert.equal(aberto.completed,2);assert.equal(aberto.average,8);assert.equal(aberto.forgotten,1);
});
test('invalid or reversed periods and absent company never query history',async()=>{
 for(const [a,b] of [['2026-10-31','2026-10-01'],['2026-02-31','2026-03-01'],['','2026-10-01']]){const s=service();await assert.rejects(()=>s.loadAttendanceHistory(a,b,new AbortController().signal));assert.equal(s.calls.length,0);}
 const s=service({company:null});await assert.rejects(()=>s.loadAttendanceHistory('2026-10-01','2026-10-30',new AbortController().signal));assert.equal(s.calls.length,0);
});
test('query errors and a foreign-tenant response are refused instead of presenting false empty reports',async()=>{
 for(const options of [{failure:true},{rows:[{...row(),entregas:{...row().entregas,empresa_id:'company-b'}}]}]){const s=service(options);await assert.rejects(()=>s.loadAttendanceHistory('2026-10-01','2026-10-30',new AbortController().signal));}
});
