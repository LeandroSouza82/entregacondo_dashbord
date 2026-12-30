import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import {createServer} from 'vite';
import ts from 'typescript';
const moduleId='\0virtual:motoristas-ui';
const harness=`import '/src/index.css';import React,{useState} from 'react';import {createRoot} from 'react-dom/client';import {DashboardLayout} from '/src/components/layout/DashboardLayout.tsx';import {DriversView} from '/src/components/drivers/DriversView.tsx';function App(){const [tab,setTab]=useState('drivers');return <DashboardLayout activeTab={tab} onTabChange={setTab}>{tab==='drivers'?<DriversView/>:<p>{tab}</p>}</DashboardLayout>;}createRoot(document.getElementById('root')).render(<App/>);`;
const fake=`export const isSupabaseConfigured=true;
const company='11111111-1111-1111-1111-111111111111';window.calls=[];window.queries=[];window.pedidos=[{id:'request-a',empresa_id:company,user_id:'driver-a',status:'aprovado',papel_solicitado:'motorista',motorista_vinculado_id:'fleet-a',created_at:'2026-10-01T12:00:00Z'},{id:'request-new',empresa_id:company,user_id:'driver-new',status:'pendente',papel_solicitado:'motorista',motorista_vinculado_id:null,created_at:'2026-10-24T12:00:00Z'}];window.fail=new URLSearchParams(location.search).get('fail');
window.vehicle={id:'vehicle-a',empresa_id:company,user_id:'driver-a',tipo_veiculo:'moto',marca:'Yamaha',modelo:'Crosser',placa:'ABC1D23',compartimento:'bau',volume_litros:45,capacidade_kg:20,status_analise:'pendente',revisao:3};
window.vehicle.status_analise='aprovado';window.vehicleB={...window.vehicle,id:'vehicle-b',user_id:'driver-new',placa:'NEW1A23',status_analise:'pendente'};window.identificacoes=[{empresa_id:company,user_id:'driver-new',nome:'Maria da Silva Souza',cpf:'52998224725',cnh_storage_path:new URLSearchParams(location.search).get('cnh')==='falta'?null:'test/cnh',cnh_mime_type:'image/jpeg',cnh_tamanho_bytes:900}];window.listeners=[];window.emitVehicleChange=()=>window.listeners.filter(l=>l.table==='veiculos_motoristas').forEach(l=>l.callback());window.fleet=[{id:'fleet-a',empresa_id:company,user_id:'driver-a',telefone:'48988887777',nome:'Condutor Crosser',veiculo_modelo:'Honda CG 160 Fan',veiculo_placa:'OLD1A23',ativo:true,status:'disponivel'},{id:'fleet-b',empresa_id:company,user_id:'driver-b',nome:'Outro motorista',veiculo_modelo:'Moto',veiculo_placa:'XYZ1A23',ativo:true,status:'offline'}];window.members=[{id:'member-a',empresa_id:company,user_id:'driver-a',status:'aprovado',papel:'motorista',motorista_id:'fleet-a',created_at:'2026-10-01T12:00:00Z'},{id:'member-b',empresa_id:company,user_id:'driver-b',status:'aprovado',papel:'motorista',motorista_id:'fleet-b',created_at:'2026-10-01T12:00:00Z'},{id:'member-new',empresa_id:company,user_id:'driver-new',status:'pendente',papel:'motorista',motorista_id:null,created_at:'2026-10-24T12:00:00Z'}];
const documents=['frente','lado_direito','lado_esquerdo','traseira','crlv'].map((angle,i)=>({id:'doc-'+i,veiculo_id:'vehicle-a',empresa_id:company,user_id:'driver-a',tipo_documento:angle==='crlv'?'crlv':'foto_veiculo',angulo_foto:angle==='crlv'?null:angle,nome_arquivo:angle==='crlv'?'crlv.pdf':angle+'.jpg',storage_path:'test/'+angle,mime_type:angle==='crlv'?'application/pdf':'image/jpeg',tamanho_bytes:500,status_analise:'pendente',created_at:'2026-10-24T12:00:00Z'}));
function rows(table){return {empresas:[{id:company,nome:'Empresa de teste'}],solicitacoes_acesso:window.pedidos,empresa_membros:window.members,perfis_usuarios:[{id:'driver-a',nome:'Condutor Crosser',email:'a@example.test'},{id:'driver-b',nome:'Vínculo sem solicitação antiga',email:'b@example.test'},{id:'driver-new',nome:'Nome da conta Google',email:'new@example.test',telefone:'5548977776666'}],veiculos_motoristas:[window.vehicle,window.vehicleB],veiculos_documentos:documents,motoristas:window.fleet,motoristas_identificacao:window.identificacoes}[table]||[];}
function query(table){let filters=[],options={};const q={select(_fields,next){options=next||{};return q;},eq(field,value){filters.push([field,value]);window.queries.push({table,field,value});return q;},in(field,values){filters.push([field,values]);return q;},order(){return q;},single:async()=>result(true),then(ok,bad){return Promise.resolve(result()).then(ok,bad);}};
function result(single=false){if(window.fail===table)return {data:null,error:{message:'consulta indisponível'}};const data=rows(table).filter(row=>filters.every(([field,value])=>Array.isArray(value)?value.includes(row[field]):row[field]===value));return {count:data.length,data:options.head?null:JSON.parse(JSON.stringify(single?data[0]:data)),error:null};}return q;}
export const supabase={from:query,auth:{getUser:async()=>({data:{user:{email:'manager@example.test',user_metadata:{name:'Gestor de teste'}}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},channel:()=>{const listeners=[];const channel={on(_event,filter,callback){const entry={...filter,callback};listeners.push(entry);window.listeners.push(entry);return channel;},subscribe(callback){callback?.('SUBSCRIBED');return channel;},listeners};return channel;},removeChannel:async channel=>{window.listeners=window.listeners.filter(l=>!channel.listeners.includes(l));},storage:{from:()=>({createSignedUrl:async()=>({data:{signedUrl:'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"/>'}})})},rpc:async(name,args)=>{window.calls.push({name,args});
 const nova=window.pedidos[1],membro=window.members[2];if(window.recusar){return {data:{sucesso:false,mensagem:window.recusar}};}
 if(name==='aprovar_solicitacao_motorista'){nova.status=membro.status='aprovado';nova.motorista_vinculado_id=membro.motorista_id='fleet-c';if(args.p_aprovar_veiculo)window.vehicleB.status_analise='aprovado';window.fleet.push({id:'fleet-c',empresa_id:company,user_id:'driver-new',nome:args.p_nome_motorista,telefone:args.p_telefone_motorista,veiculo_modelo:args.p_aprovar_veiculo?'Yamaha Crosser':'Veículo Não Declarado',veiculo_placa:args.p_aprovar_veiculo?'NEW1A23':'SEM-PLACA',ativo:true,status:'disponivel'});return {data:{sucesso:true,mensagem:'Motorista aprovado.'}};}
 if(name==='rejeitar_solicitacao_acesso'){nova.status=membro.status='rejeitado';membro.motivo_decisao=args.p_motivo;return {data:{sucesso:true,mensagem:'Pedido recusado.'}};}
 if(name==='suspender_acesso_membro'){window.members[0].status='suspenso';window.members[0].motivo_decisao=args.p_motivo;return {data:{sucesso:true,mensagem:'Acesso suspenso.'}};}
 if(name==='reativar_acesso_membro'){window.members[0].status='aprovado';return {data:{sucesso:true,mensagem:'Acesso liberado.'}};}
 if(name==='recusar_veiculo_motorista'){window.recusa=args;args={...args,p_aprovar:false,p_motivo_rejeicao:[...Object.values(args.p_itens),args.p_observacao].filter(Boolean).join('. ')};name='analisar_veiculo_motorista';}
 if(name!=='analisar_veiculo_motorista')throw Error('Unexpected mutation: '+name);
 if(window.failRPC==='network')return {error:{message:'Falha de rede ao registrar decisão'}};
 if(window.failRPC==='denied')return {data:{sucesso:false,codigo:'ACESSO_NEGADO',mensagem:'Apenas gestores desta empresa podem analisar veículos.'}};
 if(args.p_revisao_esperada!==window.vehicle.revisao)return {data:{sucesso:false,codigo:'REVISAO_DESATUALIZADA'}};
 window.vehicle.status_analise=args.p_aprovar?'aprovado':'rejeitado';window.vehicle.motivo_rejeicao=args.p_motivo_rejeicao;window.vehicle.revisao++;if(args.p_aprovar){window.fleet[0].veiculo_modelo=window.vehicle.marca+' '+window.vehicle.modelo;window.fleet[0].veiculo_placa=window.vehicle.placa;}
 return {data:{sucesso:true,mensagem:'Decisão do veículo registrada.',status_analise:window.vehicle.status_analise,revisao:window.vehicle.revisao}};
}};`;
const cleanup=`export const consultarEstatisticasFilaLimpeza=async()=>({pendentes:0,falhas:0,emProcessamento:0,concluidos:0});export const processarFilaLimpezaStorage=async()=>({});export const retomarLimpezaFalha=async()=>({});`;
const server=await createServer({server:{host:'127.0.0.1',port:0},plugins:[{name:'motoristas-ui',enforce:'pre',resolveId(id){if(id==='virtual:motoristas-ui')return moduleId;},load(id){const p=id.replaceAll('\\','/');if(p.endsWith('/src/lib/supabase.ts'))return fake;if(p.endsWith('/src/lib/company.ts'))return "export const requireCompanyId=async()=>'11111111-1111-1111-1111-111111111111';export const hasActiveSupabaseSession=async()=>true;";if(p.endsWith('/processarFilaLimpezaStorage.ts'))return cleanup;if(id===moduleId)return ts.transpileModule(harness,{compilerOptions:{jsx:4,module:99,target:9}}).outputText;},configureServer(s){s.middlewares.use('/__motoristas',async(_req,res)=>{res.setHeader('Content-Type','text/html');res.end(await s.transformIndexHtml('/__motoristas','<html><head><meta name="viewport" content="width=device-width,initial-scale=1"/></head><body><div id="root"></div><script type="module" src="/@id/__x00__virtual:motoristas-ui"></script></body></html>'));});}}]});
let browser;
try{
 await server.listen();browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',headless:true});
 for (const tela of [{nome:'computador',width:1440,height:960},{nome:'celular',width:390,height:844}]) {
  const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.setViewport(tela);
  const foto=async(sufixo)=>{if(process.env.SCREENSHOT_DIR)await page.screenshot({path:`${process.env.SCREENSHOT_DIR}/motoristas-${tela.nome}-${sufixo}.png`});};
  const clicar=(texto,raiz='body')=>page.evaluate((texto,raiz)=>{const b=[...document.querySelectorAll(raiz+' button')].find(b=>b.textContent.trim().startsWith(texto)&&b.offsetParent!==null&&!b.disabled);if(!b)throw Error('Botão ausente: '+texto);b.click();},texto,raiz);
  const espera=(texto,raiz='body')=>page.waitForFunction((t,r)=>document.querySelector(r)?.textContent.includes(t),{timeout:6000},texto,raiz);
  const chamada=nome=>page.evaluate(n=>window.calls.filter(c=>c.name===n).at(-1)?.args,nome);
  const fechou=()=>page.waitForFunction(()=>!document.querySelector('[role="dialog"]'),{timeout:6000});
  const caber=async()=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'cabe na largura da tela');
  const abrir=async()=>{await page.goto('http://127.0.0.1:'+server.httpServer.address().port+'/__motoristas');await espera('Aguardando você (1)');};
  await abrir();await caber();await foto('inicio');
  await espera('Maria da Silva Souza quer entrar na equipe');await espera('Yamaha Crosser · NEW1A23. Faltam os documentos.');
  const pilulas=()=>page.$$eval('[data-fleet-driver]',ls=>ls.map(l=>l.querySelector('strong').textContent+': '+l.querySelector('.rounded-full.px-3').textContent));
  assert.deepEqual(await pilulas(),['Condutor Crosser: Sem rota','Outro motorista: Sem veículo']);

  // Recusar exige motivo; Esc desiste; o pedido recusado pode ser revisto.
  await clicar('Recusar');await espera('Recusar Maria da Silva Souza?');assert.equal(await page.evaluate(()=>document.querySelector('[role="dialog"]').contains(document.activeElement)),true);
  await page.keyboard.press('Escape');await fechou();assert.equal(await chamada('rejeitar_solicitacao_acesso'),undefined);
  await clicar('Recusar');await clicar('Recusar pedido','[role="dialog"]');await espera('Escreva o motivo.');
  // Motivos prontos escrevem no campo; tocar de novo apaga só aquele.
  await clicar('CNH ilegível','[role="dialog"]');await clicar('CPF diferente da CNH','[role="dialog"]');const campo=()=>page.$eval('[role="dialog"] textarea',t=>t.value);
  assert.equal(await campo(),'CNH ilegível. CPF diferente da CNH');await caber();await foto('recusar');await clicar('CNH ilegível','[role="dialog"]');assert.equal(await campo(),'CPF diferente da CNH');await clicar('CPF diferente','[role="dialog"]');assert.equal(await campo(),'');
  await page.type('[role="dialog"] textarea','Não é da empresa');await clicar('Recusar pedido','[role="dialog"]');await fechou();await espera('Pedido recusado.');await espera('Aguardando você (0)');await espera('Pedidos recusados (1)');await page.waitForFunction(()=>!document.querySelector('[aria-label*="veículos para analisar"]'),{timeout:6000});
  assert.deepEqual(await chamada('rejeitar_solicitacao_acesso'),{p_solicitacao_id:'request-new',p_motivo:'Não é da empresa'});
  await page.click('details summary');await espera('Motivo: Não é da empresa','details');await clicar('Rever pedido');await espera('Aprovar Maria da Silva Souza');
  await espera('CPF: 529.982.247-25','[role="dialog"]');assert.equal(await page.$eval('[role="dialog"] input:not([type])',i=>i.value),'Maria da Silva Souza');
  await clicar('Ver CNH','[role="dialog"]');await espera('CNH de Maria da Silva Souza');await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.body.textContent.includes('CNH de Maria'));
  // Aprovar: recusa do servidor mantém a janela; o veículo só vai junto quando marcado, com a revisão conferida.
  assert.equal(await page.$eval('[role="dialog"] input[type="tel"]',i=>i.value),'(48) 97777-6666');await caber();await foto('aprovar');
  await page.evaluate(()=>{window.recusar='Faltam fotos do veículo.';});await page.click('[role="dialog"] input[type="checkbox"]');await clicar('Aprovar motorista e veículo','[role="dialog"]');await espera('Faltam fotos do veículo.','[role="dialog"]');
  await page.evaluate(()=>{window.recusar='';});await page.click('[role="dialog"] input[type="checkbox"]');await clicar('Aprovar motorista','[role="dialog"]');await fechou();await espera('Motorista aprovado.');
  let a=await chamada('aprovar_solicitacao_motorista');assert.deepEqual([a.p_solicitacao_id,a.p_criar_novo_motorista,a.p_motorista_id,a.p_aprovar_veiculo,a.p_revisao_esperada_veiculo],['request-new',true,null,false,null]);
  await espera('Maria da Silva Souza enviou o veículo para você aprovar');assert.equal(await page.evaluate(()=>document.querySelector('[data-vehicle-change]').textContent.includes('SEM-PLACA')),false);assert.equal((await pilulas()).length,3);
  // Cadastro pela metade não vira pedido.
  await page.goto('http://127.0.0.1:'+server.httpServer.address().port+'/__motoristas?cnh=falta');await espera('ainda não mandou a foto da CNH');await espera('Aguardando você (0)');assert.equal(await page.$('[data-pedido]'),null);
  // Com o veículo junto.
  await abrir();await clicar('Conferir e aprovar');await page.click('[role="dialog"] input[type="checkbox"]');await clicar('Aprovar motorista e veículo','[role="dialog"]');await fechou();a=await chamada('aprovar_solicitacao_motorista');assert.deepEqual([a.p_aprovar_veiculo,a.p_revisao_esperada_veiculo],[true,3]);await espera('Aguardando você (0)');

  // Equipe: detalhes, WhatsApp, suspender e liberar.
  await page.click('[aria-label="Ver detalhes de Condutor Crosser"]');await espera('(48) 98888-7777','[data-fleet-driver="fleet-a"]');assert.equal(await page.$eval('[data-fleet-driver="fleet-a"] a',l=>l.href),'https://wa.me/5548988887777');await caber();await foto('detalhes');
  await clicar('Suspender acesso','[data-fleet-driver="fleet-a"]');await page.type('[role="dialog"] textarea','Moto na oficina');await clicar('Suspender acesso','[role="dialog"]');await fechou();await espera('Acesso suspenso.');await espera('Motivo: Moto na oficina','[data-fleet-driver="fleet-a"]');
  assert.deepEqual(await chamada('suspender_acesso_membro'),{p_membro_id:'member-a',p_motivo:'Moto na oficina'});assert.ok((await pilulas()).includes('Condutor Crosser: Suspenso'));
  await clicar('Liberar acesso de novo');await espera('Acesso liberado.');assert.ok((await pilulas()).includes('Condutor Crosser: Sem rota'));
  // Recusa por item: o motivo pode ser tocado embaixo da própria foto; só vai o que foi marcado.
  await clicar('Ver veículo e documentos');await espera('Analisar veículo','[role="dialog"]');await clicar('Visualizar','[role="dialog"]');await espera('Algo errado?');await foto('foto-aberta');
  await clicar('Escura ou borrada','[aria-label="Foto da frente"]');await page.keyboard.press('Escape');await espera('O que precisa corrigir?');
  assert.equal(await page.$$eval('[data-item-recusa] [aria-pressed="true"]',b=>b.map(e=>e.closest('[data-item-recusa]').dataset.itemRecusa+':'+e.textContent).join()),'frente:Escura ou borrada');
  await clicar('Vencido','[data-item-recusa="crlv"]');await clicar('Placa errada','[data-item-recusa="dados"]');await clicar('Placa errada','[data-item-recusa="dados"]');await caber();
  await page.$eval('[data-item-recusa="frente"]',e=>e.scrollIntoView());await foto('recusa-por-item');await clicar('Recusar e avisar o motorista');await fechou();
  assert.deepEqual(await page.evaluate(()=>window.recusa),{p_veiculo_id:'vehicle-a',p_revisao_esperada:3,p_itens:{frente:'Escura ou borrada',crlv:'Vencido'}});
  await page.evaluate(()=>{window.vehicle.status_analise='pendente';window.vehicle.analisado_em='2026-12-30T12:00:00Z';window.fleet[0].veiculo_placa='SEM-PLACA';window.emitVehicleChange();});await espera('Condutor Crosser corrigiu o veículo e enviou de novo');
  assert.deepEqual(errors,[]);await page.close();
  console.log(`PASS (${tela.nome}): pedidos, recusa, revisão, aprovação com e sem veículo, equipe, suspender e liberar`);
 }
}finally{await browser?.close();await server.close();}
