import assert from 'node:assert/strict';
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';
import {createServer} from 'vite';
import ts from 'typescript';
const moduleId='\0virtual:vehicle-review-ui';
const harness=`import '/src/index.css';import React,{useState} from 'react';import {createRoot} from 'react-dom/client';import {Sidebar} from '/src/components/layout/Sidebar.tsx';import {DriversView} from '/src/components/drivers/DriversView.tsx';function TestApp(){const [tab,setTab]=useState('overview');return <div className='flex'><Sidebar activeTab={tab} onTabChange={setTab}/><main className='flex-1 p-6'>{tab==='drivers'?<DriversView/>:<p>Início de teste</p>}</main></div>;}createRoot(document.getElementById('root')).render(<TestApp/>);`;
const fake=`export const isSupabaseConfigured=true;
const company='11111111-1111-1111-1111-111111111111';window.calls=[];window.queries=[];window.fail=new URLSearchParams(location.search).get('fail');
window.vehicle={id:'vehicle-a',empresa_id:company,user_id:'driver-a',tipo_veiculo:'moto',marca:'Yamaha',modelo:'Crosser',placa:'ABC1D23',compartimento:'bau',volume_litros:45,capacidade_kg:20,status_analise:'pendente',revisao:3};
window.vehicleB={...window.vehicle,id:'vehicle-b',user_id:'driver-b',placa:'XYZ1A23'};window.listeners=[];window.emitVehicleChange=()=>window.listeners.filter(l=>l.table==='veiculos_motoristas').forEach(l=>l.callback());window.fleet=[{id:'fleet-a',empresa_id:company,user_id:'driver-a',nome:'Condutor Crosser',veiculo_modelo:'Honda CG 160 Fan',veiculo_placa:'OLD1A23',ativo:true,status:'disponivel'},{id:'fleet-b',empresa_id:company,user_id:'driver-b',nome:'Outro motorista',veiculo_modelo:'Moto',veiculo_placa:'XYZ1A23',ativo:true,status:'offline'}];window.members=[{id:'member-a',empresa_id:company,user_id:'driver-a',status:'aprovado',papel:'motorista',motorista_id:'fleet-a',created_at:'2026-10-01T12:00:00Z'},{id:'member-b',empresa_id:company,user_id:'driver-b',status:'aprovado',papel:'motorista',motorista_id:'fleet-b',created_at:'2026-10-01T12:00:00Z'},{id:'member-new',empresa_id:company,user_id:'driver-new',status:'pendente',papel:'motorista',motorista_id:null,created_at:'2026-10-24T12:00:00Z'}];
const documents=['frente','lado_direito','lado_esquerdo','traseira','crlv'].map((angle,i)=>({id:'doc-'+i,veiculo_id:'vehicle-a',empresa_id:company,user_id:'driver-a',tipo_documento:angle==='crlv'?'crlv':'foto_veiculo',angulo_foto:angle==='crlv'?null:angle,nome_arquivo:angle==='crlv'?'crlv.pdf':angle+'.jpg',storage_path:'test/'+angle,mime_type:angle==='crlv'?'application/pdf':'image/jpeg',tamanho_bytes:500,status_analise:'pendente',created_at:'2026-10-24T12:00:00Z'}));
function rows(table){return {empresas:[{id:company,nome:'Empresa de teste'}],solicitacoes_acesso:[{id:'request-a',empresa_id:company,user_id:'driver-a',status:'aprovado',papel_solicitado:'motorista',motorista_vinculado_id:'fleet-a',created_at:'2026-10-01T12:00:00Z'},{id:'request-new',empresa_id:company,user_id:'driver-new',status:'pendente',papel_solicitado:'motorista',motorista_vinculado_id:null,created_at:'2026-10-24T12:00:00Z'}],empresa_membros:window.members,perfis_usuarios:[{id:'driver-a',nome:'Condutor Crosser',email:'a@example.test'},{id:'driver-b',nome:'Vínculo sem solicitação antiga',email:'b@example.test'},{id:'driver-new',nome:'Novo motorista',email:'new@example.test'}],veiculos_motoristas:[window.vehicle,window.vehicleB],veiculos_documentos:documents,motoristas:window.fleet}[table]||[];}
function query(table){let filters=[],options={};const q={select(_fields,next){options=next||{};return q;},eq(field,value){filters.push([field,value]);window.queries.push({table,field,value});return q;},in(field,values){filters.push([field,values]);return q;},order(){return q;},single:async()=>result(true),then(ok,bad){return Promise.resolve(result()).then(ok,bad);}};
function result(single=false){if(window.fail===table)return {data:null,error:{message:'consulta indisponível'}};const data=rows(table).filter(row=>filters.every(([field,value])=>Array.isArray(value)?value.includes(row[field]):row[field]===value));return {count:data.length,data:options.head?null:JSON.parse(JSON.stringify(single?data[0]:data)),error:null};}return q;}
export const supabase={from:query,auth:{getUser:async()=>({data:{user:{email:'manager@example.test',user_metadata:{name:'Gestor de teste'}}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},channel:()=>{const listeners=[];const channel={on(_event,filter,callback){const entry={...filter,callback};listeners.push(entry);window.listeners.push(entry);return channel;},subscribe(callback){callback?.('SUBSCRIBED');return channel;},listeners};return channel;},removeChannel:async channel=>{window.listeners=window.listeners.filter(l=>!channel.listeners.includes(l));},storage:{from:()=>({createSignedUrl:async()=>({data:{signedUrl:'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"/>'}})})},rpc:async(name,args)=>{window.calls.push({name,args});
 if(name==='recusar_veiculo_motorista'){window.recusa=args;args={...args,p_aprovar:false,p_motivo_rejeicao:[...Object.values(args.p_itens),args.p_observacao].filter(Boolean).join('. ')};name='analisar_veiculo_motorista';}
 if(name!=='analisar_veiculo_motorista')throw Error('Unexpected mutation: '+name);
 if(window.failRPC==='network')return {error:{message:'Falha de rede ao registrar decisão'}};
 if(window.failRPC==='denied')return {data:{sucesso:false,codigo:'ACESSO_NEGADO',mensagem:'Apenas gestores desta empresa podem analisar veículos.'}};
 if(args.p_revisao_esperada!==window.vehicle.revisao)return {data:{sucesso:false,codigo:'REVISAO_DESATUALIZADA'}};
 window.vehicle.status_analise=args.p_aprovar?'aprovado':'rejeitado';window.vehicle.motivo_rejeicao=args.p_motivo_rejeicao;window.vehicle.revisao++;if(args.p_aprovar){window.fleet[0].veiculo_modelo=window.vehicle.marca+' '+window.vehicle.modelo;window.fleet[0].veiculo_placa=window.vehicle.placa;}
 return {data:{sucesso:true,mensagem:'Decisão do veículo registrada.',status_analise:window.vehicle.status_analise,revisao:window.vehicle.revisao}};
}};`;
const cleanup=`export const consultarEstatisticasFilaLimpeza=async()=>({pendentes:0,falhas:0,emProcessamento:0,concluidos:0});export const processarFilaLimpezaStorage=async()=>({});export const retomarLimpezaFalha=async()=>({});`;
const server=await createServer({server:{host:'127.0.0.1',port:0},plugins:[{name:'vehicle-review-ui',enforce:'pre',resolveId(id){if(id==='virtual:vehicle-review-ui')return moduleId;},load(id){const p=id.replaceAll('\\','/');if(p.endsWith('/src/lib/supabase.ts'))return fake;if(p.endsWith('/src/lib/company.ts'))return "export const requireCompanyId=async()=>'11111111-1111-1111-1111-111111111111';export const hasActiveSupabaseSession=async()=>true;";if(p.endsWith('/processarFilaLimpezaStorage.ts'))return cleanup;if(id===moduleId)return ts.transpileModule(harness,{compilerOptions:{jsx:4,module:99,target:9}}).outputText;},configureServer(s){s.middlewares.use('/__vehicle_review',async(_req,res)=>{res.setHeader('Content-Type','text/html');res.end(await s.transformIndexHtml('/__vehicle_review','<html><head><meta name="viewport" content="width=device-width,initial-scale=1"/></head><body><div id="root"></div><script type="module" src="/@id/__x00__virtual:vehicle-review-ui"></script></body></html>'));});}}]});
let browser;
const output='docs/previews/vehicle-change-20261029';fs.mkdirSync(output,{recursive:true});
try{
 await server.listen();browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.setViewport({width:1280,height:950});
 const base='http://127.0.0.1:'+server.httpServer.address().port+'/__vehicle_review';
 const click=async text=>page.evaluate(label=>{const b=[...document.querySelectorAll('button')].find(e=>e.textContent.trim()===label);if(!b)throw Error('Button missing: '+label);b.click();},text);
 const openCrosser=async()=>page.evaluate(()=>{const row=[...document.querySelectorAll('tbody tr')].find(e=>e.textContent.includes('Condutor Crosser'));const b=[...row.querySelectorAll('button')].find(e=>e.textContent==='Analisar veículo');b.click();});

 await page.goto(base);await page.waitForSelector('button[aria-label="Motoristas · 2 veículos para analisar"]');
 assert.equal(await page.evaluate(()=>document.body.textContent.includes('Início de teste')),true);
 assert.equal(await page.evaluate(()=>window.queries.filter(q=>q.table==='veiculos_motoristas'&&q.field==='empresa_id').every(q=>q.value==='11111111-1111-1111-1111-111111111111')),true);
 await page.click('button[aria-label^="Motoristas"]');await page.waitForSelector('[data-vehicle-change]');
 assert.equal(await page.$$eval('[data-vehicle-change]',rows=>rows.length),2);
 assert.match(await page.$eval('[data-vehicle-change]',e=>e.innerText),/Atual na frota: Honda CG 160 Fan/);
 assert.match(await page.$eval('[data-vehicle-change]',e=>e.innerText),/Solicitado: Yamaha Crosser/);
 assert.match(await page.$eval('[data-fleet-driver]',e=>e.innerText),/Honda CG 160 Fan/);
 await page.screenshot({path:output+'/drivers-pending.png',fullPage:true});
 await click('Analisar solicitação');await page.waitForSelector('[role="dialog"]');
 assert.match(await page.$eval('[role="dialog"]',e=>e.innerText),/só substituirá o atual após sua aprovação/);
 assert.equal(await page.$$eval('[role="dialog"] [title="Visualizar CRLV"]',e=>e.length),1);
 await page.evaluate(()=>window.vehicle.revisao++);await click('Aprovar veículo');await page.waitForSelector('[role="alert"]');
 assert.match(await page.$eval('[role="alert"]',e=>e.innerText),/alterados durante/);
 assert.equal(await page.evaluate(()=>window.fleet[0].veiculo_modelo),'Honda CG 160 Fan');
 await click('Atualizar dados');await page.waitForFunction(()=>![...document.querySelectorAll('[role="dialog"] button')].find(b=>b.textContent==='Aprovar veículo').disabled);
 await click('Aprovar veículo');await page.waitForFunction(()=>!document.querySelector('[role="dialog"]'));
 await page.waitForSelector('button[aria-label="Motoristas · 1 veículos para analisar"]');
 await page.waitForFunction(()=>document.querySelector('[data-fleet-driver]').textContent.includes('Yamaha Crosser'));
 assert.equal(await page.$$eval('[data-vehicle-change]',rows=>rows.length),1);
 assert.equal(await page.evaluate(()=>window.members[0].status),'aprovado');
 await page.screenshot({path:output+'/drivers-approved.png',fullPage:true});
 // A new pending update reaches the visible list and badge through Realtime.
 await page.evaluate(()=>{window.vehicle.status_analise='pendente';window.emitVehicleChange();});
 await page.waitForSelector('button[aria-label="Motoristas · 2 veículos para analisar"]');
 await page.waitForFunction(()=>document.querySelectorAll('[data-vehicle-change]').length===2);
 await click('Analisar solicitação');await page.waitForSelector('[role="dialog"]');
 await page.evaluate(()=>window.failRPC='network');await click('Aprovar veículo');await page.waitForSelector('[role="alert"]');
 assert.match(await page.$eval('[role="alert"]',e=>e.innerText),/Falha de rede/);
 assert.equal(await page.evaluate(()=>window.vehicle.status_analise),'pendente');
 await page.evaluate(()=>window.failRPC=null);const calls=await page.evaluate(()=>window.calls.length);
 await click('Recusar veículo');await page.waitForSelector('[data-item-recusa]');await click('Recusar e avisar o motorista');assert.equal(await page.evaluate(()=>window.calls.length),calls);
 await page.type('#vehicle-rejection-reason','Documento não corresponde ao veículo');await click('Recusar e avisar o motorista');
 await page.waitForFunction(()=>!document.querySelector('[role="dialog"]'));
 await page.waitForSelector('button[aria-label="Motoristas · 1 veículos para analisar"]');
 assert.equal(await page.evaluate(()=>window.vehicle.motivo_rejeicao),'Documento não corresponde ao veículo');
 assert.equal(await page.evaluate(()=>window.fleet[0].veiculo_modelo),'Yamaha Crosser');
 // Notifications remain active while the driver tab is closed.
 await click('Início');await page.waitForFunction(()=>document.body.textContent.includes('Início de teste'));
 await page.evaluate(()=>{window.vehicle.status_analise='pendente';window.emitVehicleChange();});
 await page.waitForSelector('button[aria-label="Motoristas · 2 veículos para analisar"]');
 assert.equal(await page.$$eval('[data-vehicle-change]',rows=>rows.length),0);
 // Errors are explicit, never presented as an empty approval queue.
 await page.goto(base+'?fail=veiculos_motoristas');await page.waitForSelector('button[aria-label*="não foi possível conferir"]');
 await page.click('button[aria-label^="Motoristas"]');await page.waitForSelector('[role="alert"]');
 assert.equal(await page.$$eval('[data-vehicle-change]',rows=>rows.length),0);
 assert.deepEqual(errors,[]);
 console.log('PASS: sidebar badge updates without changing tabs; drivers show current/requested vehicles; documents and revision checks retained; confirmed approval changes fleet and badge; rejection preserves fleet and membership; errors never dismiss a pending request; company-scoped queries. No live backend accessed.');
}finally{await browser?.close();await server.close();}
