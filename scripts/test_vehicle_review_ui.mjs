import assert from 'node:assert/strict';
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';
import {createServer} from 'vite';
import ts from 'typescript';
const moduleId='\0virtual:vehicle-review-ui';
const harness=`import '/src/index.css';import React from 'react';import {createRoot} from 'react-dom/client';import {DriversView} from '/src/components/drivers/DriversView.tsx';createRoot(document.getElementById('root')).render(<DriversView/>);`;
const fake=`export const isSupabaseConfigured=true;
const company='11111111-1111-1111-1111-111111111111';window.calls=[];window.queries=[];window.fail=new URLSearchParams(location.search).get('fail');
window.vehicle={id:'vehicle-a',empresa_id:company,user_id:'driver-a',tipo_veiculo:'moto',marca:'Yamaha',modelo:'Crosser',placa:'ABC1D23',compartimento:'bau',volume_litros:45,capacidade_kg:20,status_analise:'pendente',revisao:3};
window.members=[{id:'member-a',empresa_id:company,user_id:'driver-a',status:'aprovado',papel:'motorista',motorista_id:'fleet-a',created_at:'2026-10-01T12:00:00Z'},{id:'member-b',empresa_id:company,user_id:'driver-b',status:'aprovado',papel:'motorista',motorista_id:'fleet-b',created_at:'2026-10-01T12:00:00Z'},{id:'member-new',empresa_id:company,user_id:'driver-new',status:'pendente',papel:'motorista',motorista_id:null,created_at:'2026-10-24T12:00:00Z'}];
const documents=['frente','lado_direito','lado_esquerdo','traseira','crlv'].map((angle,i)=>({id:'doc-'+i,veiculo_id:'vehicle-a',empresa_id:company,user_id:'driver-a',tipo_documento:angle==='crlv'?'crlv':'foto_veiculo',angulo_foto:angle==='crlv'?null:angle,nome_arquivo:angle==='crlv'?'crlv.pdf':angle+'.jpg',storage_path:'test/'+angle,mime_type:angle==='crlv'?'application/pdf':'image/jpeg',tamanho_bytes:500,status_analise:'pendente',created_at:'2026-10-24T12:00:00Z'}));
function rows(table){return {empresas:[{id:company,nome:'Empresa de teste'}],solicitacoes_acesso:[{id:'request-a',empresa_id:company,user_id:'driver-a',status:'aprovado',papel_solicitado:'motorista',motorista_vinculado_id:'fleet-a',created_at:'2026-10-01T12:00:00Z'},{id:'request-new',empresa_id:company,user_id:'driver-new',status:'pendente',papel_solicitado:'motorista',motorista_vinculado_id:null,created_at:'2026-10-24T12:00:00Z'}],empresa_membros:window.members,perfis_usuarios:[{id:'driver-a',nome:'Condutor Crosser',email:'a@example.test'},{id:'driver-b',nome:'Vínculo sem solicitação antiga',email:'b@example.test'},{id:'driver-new',nome:'Novo motorista',email:'new@example.test'}],veiculos_motoristas:[window.vehicle,{...window.vehicle,id:'vehicle-b',user_id:'driver-b',placa:'XYZ1A23'}],veiculos_documentos:documents,motoristas:[{id:'fleet-a',empresa_id:company,user_id:'driver-a',nome:'Condutor Crosser',veiculo_modelo:'CG 160',veiculo_placa:'ABC1D23',ativo:true},{id:'fleet-b',empresa_id:company,user_id:'driver-b',nome:'Outro motorista',veiculo_modelo:'Moto',veiculo_placa:'XYZ1A23',ativo:true}]}[table]||[];}
function query(table){let filters=[];const q={select(){return q;},eq(field,value){filters.push([field,value]);window.queries.push({table,field,value});return q;},in(field,values){filters.push([field,values]);return q;},order(){return q;},single:async()=>result(true),then(ok,bad){return Promise.resolve(result()).then(ok,bad);}};
function result(single=false){if(window.fail===table)return {data:null,error:{message:'consulta indisponível'}};const data=rows(table).filter(row=>filters.every(([field,value])=>Array.isArray(value)?value.includes(row[field]):row[field]===value));return {data:JSON.parse(JSON.stringify(single?data[0]:data)),error:null};}return q;}
export const supabase={from:query,storage:{from:()=>({createSignedUrl:async()=>({data:{signedUrl:'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"/>'}})})},rpc:async(name,args)=>{window.calls.push({name,args});
 if(name==='recusar_veiculo_motorista'){window.recusa=args;args={...args,p_aprovar:false,p_motivo_rejeicao:[...Object.values(args.p_itens),args.p_observacao].filter(Boolean).join('. ')};name='analisar_veiculo_motorista';}
 if(name!=='analisar_veiculo_motorista')throw Error('Unexpected mutation: '+name);
 if(window.failRPC==='network')return {error:{message:'Falha de rede ao registrar decisão'}};
 if(window.failRPC==='denied')return {data:{sucesso:false,codigo:'ACESSO_NEGADO',mensagem:'Apenas gestores desta empresa podem analisar veículos.'}};
 if(args.p_revisao_esperada!==window.vehicle.revisao)return {data:{sucesso:false,codigo:'REVISAO_DESATUALIZADA'}};
 window.vehicle.status_analise=args.p_aprovar?'aprovado':'rejeitado';window.vehicle.motivo_rejeicao=args.p_motivo_rejeicao;window.vehicle.revisao++;
 return {data:{sucesso:true,mensagem:'Decisão do veículo registrada.',status_analise:window.vehicle.status_analise,revisao:window.vehicle.revisao}};
}};`;
const cleanup=`export const consultarEstatisticasFilaLimpeza=async()=>({pendentes:0,falhas:0,emProcessamento:0,concluidos:0});export const processarFilaLimpezaStorage=async()=>({});export const retomarLimpezaFalha=async()=>({});`;
const server=await createServer({server:{host:'127.0.0.1',port:0},plugins:[{name:'vehicle-review-ui',enforce:'pre',resolveId(id){if(id==='virtual:vehicle-review-ui')return moduleId;},load(id){const p=id.replaceAll('\\','/');if(p.endsWith('/src/lib/supabase.ts'))return fake;if(p.endsWith('/src/lib/company.ts'))return "export const requireCompanyId=async()=>'11111111-1111-1111-1111-111111111111';export const hasActiveSupabaseSession=async()=>true;";if(p.endsWith('/processarFilaLimpezaStorage.ts'))return cleanup;if(id===moduleId)return ts.transpileModule(harness,{compilerOptions:{jsx:4,module:99,target:9}}).outputText;},configureServer(s){s.middlewares.use('/__vehicle_review',async(_req,res)=>{res.setHeader('Content-Type','text/html');res.end(await s.transformIndexHtml('/__vehicle_review','<html><head><meta name="viewport" content="width=device-width,initial-scale=1"/></head><body><div id="root"></div><script type="module" src="/@id/__x00__virtual:vehicle-review-ui"></script></body></html>'));});}}]});
let browser;
const output='docs/previews/vehicle-review';fs.mkdirSync(output,{recursive:true});
try{
 await server.listen();browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.setViewport({width:1280,height:950});
 const base='http://127.0.0.1:'+server.httpServer.address().port+'/__vehicle_review';
 const click=async text=>page.evaluate(label=>{const b=[...document.querySelectorAll('button')].find(e=>e.textContent.trim()===label);if(!b)throw Error('Button missing: '+label);b.click();},text);
 const openCrosser=async()=>page.evaluate(()=>{const row=[...document.querySelectorAll('[data-vehicle-change]')].find(e=>e.textContent.includes('Condutor Crosser'));row.querySelector('button').click();});
 await page.goto(base);await page.waitForFunction(()=>document.body.textContent.includes('Condutor Crosser'));
 assert.equal(await page.$$eval('[data-vehicle-change],[data-pedido]',rows=>rows.length),3,'default queue contains approved drivers with pending vehicles and new drivers');
 assert.equal(await page.evaluate(()=>document.querySelector('[data-pedido]').textContent.includes('Novo motorista quer entrar na equipe')&&document.querySelector('[data-pedido]').textContent.includes('Conferir e aprovar')),true,'initial approval retained');
 assert.equal(await page.evaluate(()=>document.body.textContent.includes('Vínculo sem solicitação antiga')),true,'membership without an old request remains reviewable');
 await page.screenshot({path:output+'/pending-list.png',fullPage:true});
 await openCrosser();await page.waitForSelector('[role="dialog"]');
 assert.match(await page.$eval('[role="dialog"]',e=>e.innerText),/Vínculo do motorista: aprovado/);
 assert.equal(await page.$$eval('[role="dialog"] [title="Visualizar CRLV"]',e=>e.length),1);
 await page.click('[role="dialog"] [title="Visualizar CRLV"]');await page.waitForFunction(()=>document.body.textContent.includes('crlv.pdf'));
 await page.screenshot({path:output+'/documents.png',fullPage:true});await page.keyboard.press('Escape');
 await page.evaluate(()=>window.vehicle.revisao++);
 await click('Aprovar veículo');await page.waitForSelector('[role="alert"]');
 assert.match(await page.$eval('[role="alert"]',e=>e.innerText),/alterados durante/);
 assert.equal(await page.$$eval('[role="dialog"] button',buttons=>buttons.find(b=>b.textContent==='Aprovar veículo').disabled),true);
 await click('Atualizar dados');await page.waitForFunction(()=>![...document.querySelectorAll('[role="dialog"] button')].find(b=>b.textContent==='Aprovar veículo').disabled);
 await click('Aprovar veículo');await page.waitForFunction(()=>!document.querySelector('[role="dialog"]'));
 assert.equal(await page.evaluate(()=>window.members[0].status),'aprovado');
 assert.equal(await page.evaluate(()=>window.calls.at(-1).args.p_revisao_esperada),4);
 await page.click('[aria-label="Ver detalhes de Condutor Crosser"]');await click('Ver veículo e documentos');await page.waitForSelector('[role="dialog"]');
 await page.evaluate(()=>window.failRPC='network');await click('Aprovar veículo');await page.waitForSelector('[role="alert"]');
 assert.match(await page.$eval('[role="alert"]',e=>e.innerText),/Falha de rede/);assert.equal(await page.evaluate(()=>document.body.textContent.includes('Decisão do veículo registrada.')),false);
 await page.evaluate(()=>window.failRPC='denied');await click('Aprovar veículo');await page.waitForFunction(()=>document.querySelector('[role="alert"]').textContent.includes('Apenas gestores'));
 await page.evaluate(()=>window.failRPC=null);const count=await page.evaluate(()=>window.calls.length);
 await click('Recusar veículo');await page.waitForSelector('[data-item-recusa]');await click('Recusar e avisar o motorista');assert.equal(await page.evaluate(()=>window.calls.length),count,'rejection requires reason');
 await page.type('#vehicle-rejection-reason','CRLV ilegível');await click('Recusar e avisar o motorista');await page.waitForFunction(()=>!document.querySelector('[role="dialog"]'));
 assert.equal(await page.evaluate(()=>window.vehicle.motivo_rejeicao),'CRLV ilegível');assert.equal(await page.evaluate(()=>window.members[0].status),'aprovado');
 for(const table of ['veiculos_motoristas','veiculos_documentos','empresa_membros','perfis_usuarios']){
  await page.goto(base+'?fail='+table);await page.waitForFunction(()=>document.body.textContent.includes('Falha ao consultar'));
  assert.equal(await page.$$eval('button',b=>b.filter(e=>e.textContent==='Analisar solicitação').length),0);
 }
 await page.goto(base);await page.waitForFunction(()=>document.body.textContent.includes('Condutor Crosser'));
 for(const table of ['veiculos_motoristas','veiculos_documentos','empresa_membros'])assert.equal(await page.evaluate(t=>window.queries.some(q=>q.table===t&&q.field==='empresa_id'&&q.value==='11111111-1111-1111-1111-111111111111'),table),true);
 assert.deepEqual(errors,[]);console.log('PASS: real React service + query failures, independent approved-member vehicle review, missing request, initial signup retained, CRLV viewer, stale revision refresh, confirmed approval/rejection, network/permission failures and scoped company queries. No live Supabase accessed.');
}finally{await browser?.close();await server.close();}
