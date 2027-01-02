import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import {createServer} from 'vite';
import ts from 'typescript';

const id='\0virtual:cartorio-harness';
const harness=`
import '/src/index.css';
import React,{useState} from 'react';import {createRoot} from 'react-dom/client';
import {DashboardLayout} from '/src/components/layout/DashboardLayout.tsx';
import {NewRouteView} from '/src/components/routing/NewRouteView.tsx';
import {ehServicoDeCartorio} from '/src/features/routes/services/cartorios.ts';
import {formatRouteForWhatsApp} from '/src/utils/whatsappRouteFormatter.ts';
window.puras={ehServicoDeCartorio,formatRouteForWhatsApp};window.rpcCalls=[];window.cartorios=[];
const driver='c1000000-0000-0000-0000-000000000001';
const stop=(n,nome,extra={})=>({id:'a'+n+'000000-0000-0000-0000-000000000001',clienteEnderecoId:'d'+n+'000000-0000-0000-0000-000000000001',sequencia:n,nomeLocal:nome,destinatario:nome,unidade:'',coordenadas:{lat:-27.63-n/100,lng:-48.68},enderecoFormatado:'Rua '+nome+', '+n,tempoMedioAtendimentoMinutos:10,prioridade:'normal',tipoTarefa:'entrega',codigoRastreio:'EC-'+n,...extra});
localStorage.clear();
localStorage.setItem('ec_draft_current_route',JSON.stringify({motoristaAtivo:driver,observacaoTexto:'',otimizarAutomatico:true,timestamp:Date.now(),
 pontoPartida:{nome:'Sede',endereco:'Rua Oriente, 14, Palhoça',coordenadas:{lat:-27.62,lng:-48.67}},pontoPartidaTexto:'Rua Oriente, 14, Palhoça',
 entregasDaRota:[stop(1,'Alfa',{whatsappCliente:'5548988887777'})]}));
function App(){const [tab,setTab]=useState('new_route');return <DashboardLayout activeTab={tab} onTabChange={setTab}>{tab==='new_route'?<NewRouteView/>:<h1 id="tela">{tab}</h1>}</DashboardLayout>;}
createRoot(document.getElementById('root')).render(<App/>);
`;
const fakeSupabase=`
export const isSupabaseConfigured=true;
const empresa='11111111-1111-1111-1111-111111111111';
const q=table=>{const o={};let soCartorios=false,semCartorios=false,busca='';for(const m of ['select','neq','order','in','is','gte','lte','limit','range','ilike','not'])o[m]=()=>o;o.or=t=>{busca=t;if(t.includes('neq.cartorio'))semCartorios=true;return o;};o.eq=(c,v)=>{if(c==='tipo_local'&&v==='cartorio')soCartorios=true;return o;};
 const condominio={id:'f1000000-0000-0000-0000-000000000001',nome_identificador:'Dom Bernardo',endereco_completo:'Rua do Condomínio, 10, Palhoça',latitude:-27.60,longitude:-48.60,tipo_local:'condominio_horizontal',observacoes_acesso:'Balancete'};
 const linha=()=>table==='motoristas'?[{id:'c1000000-0000-0000-0000-000000000001',nome:'Marcos Teste',veiculo_modelo:'Fiorino',veiculo_tipo:'utilitario',status:'disponivel',localizacao_atualizada_em:new Date(Date.now()-50*60000-5000).toISOString(),empresa_id:empresa}]:table==='clientes_enderecos'?(soCartorios?window.cartorios:semCartorios?[condominio]:[condominio,...window.cartorios]):[];
 o.maybeSingle=o.single=()=>Promise.resolve({data:table==='empresas'?{id:empresa,nome:'Empresa Teste'}:null,error:null});
 o.then=(ok,bad)=>Promise.resolve({data:linha(),error:null}).then(ok,bad);return o;};
const canal={on(){return canal;},subscribe(){return canal;},unsubscribe(){}};
export const supabase={auth:{getSession:async()=>({data:{session:{access_token:'synthetic-test-session',user:{id:'u1'}}}}),getUser:async()=>({data:{user:{id:'u1',email:'gestor@example.com',user_metadata:{name:'Gestor Teste'}}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},
 channel:()=>canal,removeChannel:async()=>{},from:q,
 functions:{invoke:async(name,{body})=>{const n=body?.pontos?.length??0;return {data:body?.tipo==='matriz'?{disponivel:true,duracoes_s:Array.from({length:n},(_,i)=>Array.from({length:n},(__,j)=>i===j?0:60)),distancias_m:Array.from({length:n},(_,i)=>Array.from({length:n},(__,j)=>Math.abs(i-j)*1000))}:{disponivel:true,linha:[[-48.67,-27.62],[-48.68,-27.63]],distancia_m:7600,duracao_s:1200},error:null};}},
 rpc:async(name,params)=>{window.rpcCalls.push({name,params});
  const data=name==='avisos_dos_motoristas'?[{motorista_id:'c1000000-0000-0000-0000-000000000001',avisos_ligados:!window.semAviso}]:name==='obter_meu_status_acesso'?{empresa_id:empresa,status:'aprovado',papel:'gestor'}:name==='enviar_pedidos_motorista'?{sucesso:true,mensagem:'Pedidos enviados.'}:name==='excluir_cliente_endereco'?(window.emUso===params.p_id?{sucesso:false,codigo:'ENDERECO_EM_USO'}:(window.cartorios=window.cartorios.filter(c=>c.id!==params.p_id),{sucesso:true})):name==='salvar_cliente_endereco'?(()=>{const d=params.p_dados,c={id:d.id||'e'+(window.cartorios.length+1)+'000000-0000-0000-0000-000000000001',nome_identificador:d.nome_identificador,endereco_completo:d.endereco_completo,latitude:d.latitude,longitude:d.longitude,tipo_local:d.tipo_local,observacoes_acesso:d.observacoes_acesso||null};if(d.tipo_local==='cartorio')window.cartorios=[...window.cartorios.filter(x=>x.id!==c.id),c];return {cliente:c};})():null;return {data,error:null};}};
`;
const server=await createServer({server:{host:'127.0.0.1',port:0},plugins:[{
 name:'cartorio-harness',enforce:'pre',
 resolveId(x){if(x==='virtual:cartorio-harness')return id;},
 load(x){const p=x.replaceAll('\\','/');if(p.endsWith('/src/components/routing/RouteMap.tsx'))return 'import React from "react";export function RouteMap({alturaMapa}){return React.createElement("div",{className:alturaMapa+" bg-slate-200"});}';if(p.endsWith('/src/lib/supabase.ts'))return fakeSupabase;if(p.endsWith('/src/components/routing/PlacesAutocompleteInput.tsx'))return 'import React from "react";export function PlacesAutocompleteInput({name,value,onAddressSelect}){return React.createElement("input",{name,value,onChange:e=>onAddressSelect({enderecoCompleto:e.target.value,coordenadas:{lat:-27.6445,lng:-48.681}})});}';if(x===id)return ts.transpileModule(harness,{compilerOptions:{jsx:4,module:99,target:9}}).outputText;},
 configureServer(s){s.middlewares.use('/__cartorio',async(_req,res)=>{res.setHeader('Content-Type','text/html');res.end(await s.transformIndexHtml('/__cartorio','<html><head><meta name="viewport" content="width=device-width,initial-scale=1"/></head><body><div id="root"></div><script type="module" src="/@id/__x00__virtual:cartorio-harness"></script></body></html>'));});},
}]});
let browser;
try {
 await server.listen();const port=server.httpServer.address().port;
 browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',headless:true});
 for (const tela of [{nome:'computador',width:1440,height:960},{nome:'celular',width:390,height:844}]) {
  const celular=tela.nome==='celular';
  const page=await browser.newPage();await page.setViewport(tela);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setRequestInterception(true);
  page.on('request',req=>{const url=new URL(req.url());if(url.hostname==='127.0.0.1'||['data:','blob:'].includes(url.protocol))return req.continue();return req.respond({status:200,headers:{'Access-Control-Allow-Origin':'*'},contentType:'application/json',body:'[]'});});
  const foto=async sufixo=>{if(process.env.SCREENSHOT_DIR){await page.evaluate(()=>document.querySelector('[aria-label="Tipo de serviço"]').scrollIntoView({block:'start'}));await page.screenshot({path:`${process.env.SCREENSHOT_DIR}/cartorio-${tela.nome}-${sufixo}.png`});}};
  const clicar=(texto,raiz='body')=>page.evaluate((texto,raiz)=>{const b=[...document.querySelectorAll(raiz+' button')].find(b=>b.textContent.trim().startsWith(texto)&&b.offsetParent!==null);if(!b)throw Error('Botão ausente: '+texto);b.click();},texto,raiz);
  const draft=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('ec_draft_current_route')).entregasDaRota);
  const tem=texto=>page.waitForFunction(t=>document.body.textContent.includes(t),{timeout:8000},texto);
  await page.goto(`http://127.0.0.1:${port}/__cartorio`);await tem('Marcos Teste');

  assert.deepEqual(await page.evaluate(()=>['Registro de Ata','registro de atas','ATA da assembleia','Assinatura Notarial','Reconhecimento de Firma','Autenticação de cópia','Registro de Convenção','Leitura de Água','Data de entrega','Vistoria Predial','Confirmar visita','Notas fiscais','',undefined].map(window.puras.ehServicoDeCartorio)),[true,true,true,true,true,true,true,false,false,false,false,false,false,false]);

  // Só a ata troca o endereço pelo cartório.
  await clicar('Outros');await clicar('Leitura de Água');assert.equal(await page.$('[role="group"][aria-label="Cartório"]'),null);
  await clicar('Registro de Ata');await tem('Cadastre o cartório uma única vez');await foto('1-cadastrar');

  // O celular é só de quem espera o motorista.
  const celularVisivel=()=>page.$('input[name="whatsapp_cliente_ec"]').then(Boolean);assert.equal(await celularVisivel(),false);await clicar('Leitura de Água');assert.equal(await celularVisivel(),true);await clicar('Registro de Ata');assert.equal(await celularVisivel(),false);

  // Sem cartório a parada não entra.
  const busca='input[name="cliente_condominio_busca_ec"]';
  await page.type(busca,'Residencial Vogue');await clicar('Adicionar parada');await tem('Escolha o cartório onde o serviço será feito.');
  await clicar('Salvar cartório');await tem('Informe o nome do cartório.');
  await page.type('input[name="cartorio_nome_ec"]','Cartório Faria');await page.type('input[name="cartorio_endereco_ec"]','Rua Esplanada, 88, Palhoça');await clicar('Salvar cartório');
  await page.waitForSelector('[aria-label="Cartório"] button[aria-pressed="true"]');
  const gravado=await page.evaluate(()=>window.rpcCalls.filter(c=>c.name==='salvar_cliente_endereco').map(c=>c.params.p_dados));
  assert.equal(gravado.length,1);assert.equal(gravado[0].tipo_local,'cartorio');assert.equal(gravado[0].nome_identificador,'Cartório Faria');
  await foto('2-escolhido');await clicar('Adicionar parada');await page.waitForFunction(()=>document.querySelectorAll('[data-parada]').length===2);

  // A próxima ata só pede o condomínio, e o cadastro dele não recebe o endereço do cartório.
  await page.waitForSelector('[aria-label="Cartório"] button[aria-pressed="true"]');
  // Um toque: o condomínio mais atendido entra sem digitar, e outro serviço já abre com o único cartório escolhido.
  await page.waitForSelector('[aria-label="Mais atendidos"] button');await foto('6-um-toque');assert.equal(await page.$eval('[aria-label="Mais atendidos"]',e=>e.textContent.includes('Cartório')),false);
  await clicar('Dom Bernardo','[aria-label="Mais atendidos"]');await page.waitForFunction(b=>document.querySelector(b).value==='Dom Bernardo',{},busca);assert.equal(await page.$('[aria-label="Mais atendidos"]'),null);
  await clicar('Leitura de Gás');await clicar('Assinatura Notarial');await page.waitForSelector('[aria-label="Cartório"] button[aria-pressed="true"]');await clicar('Registro de Ata');
  await page.click(busca,{clickCount:3});await page.keyboard.press('Backspace');
  await page.type(busca,'Dom');await tem('Rua do Condomínio, 10');
  assert.equal(await page.evaluate(()=>[...document.querySelectorAll('button,li,div[role="option"]')].filter(e=>e.textContent.includes('Cartório Faria')&&!e.closest('[aria-label="Cartório"]')&&!e.closest('[data-parada]')).length),0,'cartório não aparece como condomínio');
  await page.evaluate(()=>{const e=[...document.querySelectorAll('*')].filter(e=>e.textContent.trim()==='Dom Bernardo').pop();for(const t of ['mousedown','mouseup','click'])e.dispatchEvent(new MouseEvent(t,{bubbles:true}));});
  await page.waitForFunction(b=>document.querySelector(b).value==='Dom Bernardo',{},busca);await clicar('Adicionar parada');
  await page.waitForFunction(()=>document.querySelectorAll('[data-parada]').length===3);
  const atas=(await draft()).filter(p=>p.cartorio);
  assert.deepEqual(atas.map(p=>[p.destinatario,p.cartorio,p.clienteEnderecoId,p.enderecoFormatado,p.observacoesGestor]),[['Residencial Vogue','Cartório Faria','e1000000-0000-0000-0000-000000000001','Rua Esplanada, 88, Palhoça',undefined],['Dom Bernardo','Cartório Faria','e1000000-0000-0000-0000-000000000001','Rua Esplanada, 88, Palhoça',undefined]]);
  assert.equal(await page.evaluate(()=>window.rpcCalls.filter(c=>c.name==='salvar_cliente_endereco').length),1,'nenhum condomínio foi gravado no endereço do cartório');

  // Outro cartório na edição.
  assert.deepEqual(await page.$$eval('[data-parada]',els=>els.filter(e=>e.textContent.includes('Cartório Faria')).map(e=>e.textContent.includes('Adicionar celular'))),[false,false]);
  await page.click('button[aria-label="Editar Dom Bernardo"]');const form='form[aria-label="Editar Dom Bernardo"]';await page.waitForSelector(form+' [aria-label="Cartório"] button[aria-pressed="true"]');
  assert.equal(await page.$(form+' input[type="tel"]'),null);await clicar('Cadastrar outro cartório',form);await page.type(form+' input[name="cartorio_nome_ec"]','Cartório Cobrasol');await page.type(form+' input[name="cartorio_endereco_ec"]','Rua Coesa, São José');await clicar('Salvar cartório',form);
  await page.waitForFunction(f=>document.querySelector(f+' [aria-pressed="true"]')?.textContent.includes('Cobrasol'),{},form);if(process.env.SCREENSHOT_DIR){await page.$eval(form,e=>e.scrollIntoView({block:'start'}));await page.screenshot({path:`${process.env.SCREENSHOT_DIR}/cartorio-${tela.nome}-3-editar.png`});}
  await clicar('Salvar parada',form);await page.waitForFunction(f=>!document.querySelector(f),{},form);
  const dom=(await draft()).find(p=>p.destinatario==='Dom Bernardo');assert.equal(dom.cartorio,'Cartório Cobrasol');assert.equal(dom.enderecoFormatado,'Rua Coesa, São José');
  const texto=await page.evaluate(p=>window.puras.formatRouteForWhatsApp([p]),dom);assert.match(texto,/\*1 - Dom Bernardo\*/);assert.match(texto,/📍 Cartório Cobrasol: Rua Coesa, São José/);

  // Corrigir o cartório atualiza a lista e as atas da rota em montagem.
  const picker='[aria-label="Cartório"]';await page.waitForFunction(()=>document.querySelector('[aria-label="Editar cartório Cartório Faria"]'));
  await page.click('button[aria-label="Editar cartório Cartório Faria"]');await page.waitForSelector('[aria-label="Editar Cartório Faria"]');
  if(process.env.SCREENSHOT_DIR){await page.$eval(picker,e=>e.scrollIntoView({block:'center'}));await page.screenshot({path:`${process.env.SCREENSHOT_DIR}/cartorio-${tela.nome}-4-corrigir.png`});}
  await page.$eval('input[name="cartorio_endereco_ec"]',e=>e.select());await page.type('input[name="cartorio_endereco_ec"]','Rua Esplanada, 88, Caminho Novo');await clicar('Salvar alterações');
  await page.waitForFunction(()=>!document.querySelector('[aria-label="Editar Cartório Faria"]'));
  const correcao=await page.evaluate(()=>window.rpcCalls.filter(c=>c.name==='salvar_cliente_endereco').at(-1).params.p_dados);assert.equal(correcao.id,'e1000000-0000-0000-0000-000000000001');
  assert.equal((await draft()).find(p=>p.destinatario==='Residencial Vogue').enderecoFormatado,'Rua Esplanada, 88, Caminho Novo');

  // Cartório que não registra ata some da ata, com explicação, e continua nos outros serviços.
  await page.waitForSelector('button[aria-label="Editar cartório Cartório Cobrasol"]');await page.click('button[aria-label="Editar cartório Cartório Cobrasol"]');await page.click('input[name="cartorio_registra_ata_ec"]');await clicar('Salvar alterações');
  await tem('Cartório Cobrasol: não aparece aqui porque não registra ata.');assert.equal(await page.$('button[aria-label="Editar cartório Cartório Cobrasol"]'),null);
  if(process.env.SCREENSHOT_DIR){await page.$eval(picker,e=>e.scrollIntoView({block:'center'}));await page.screenshot({path:`${process.env.SCREENSHOT_DIR}/cartorio-${tela.nome}-7-sem-ata.png`});}
  await clicar('Registro de Convenção');await page.waitForSelector('button[aria-label="Editar cartório Cartório Cobrasol"]');
  await page.evaluate(()=>[...document.querySelectorAll('[aria-label="Cartório"] button[aria-pressed]')].find(b=>b.textContent.includes('Cobrasol')).click());await page.waitForFunction(()=>document.querySelector('[aria-label="Cartório"] [aria-pressed="true"]')?.textContent.includes('Cobrasol'));
  await clicar('Registro de Ata');await page.waitForFunction(()=>!document.querySelector('[aria-label="Cartório"] [aria-pressed="true"]')?.textContent.includes('Cobrasol'));await tem('porque não registra ata');

  // Excluir: em uso na rota não pode; já usado antes explica; sem uso pede confirmação.
  const excluir=async nome=>{await page.waitForSelector(`button[aria-label="Excluir cartório ${nome}"]`);await page.click(`button[aria-label="Excluir cartório ${nome}"]`);};
  await excluir('Cartório Faria');await tem('Remova-as da rota antes de excluir');assert.equal(await page.$('[role="dialog"]'),null);
  await clicar('Cadastrar outro cartório');await page.type('input[name="cartorio_nome_ec"]','Cartório Errado');await page.type('input[name="cartorio_endereco_ec"]','Rua Errada, 1');await clicar('Salvar cartório');
  await page.waitForSelector('button[aria-label="Editar cartório Cartório Errado"]');await page.evaluate(()=>{window.emUso=window.cartorios.find(c=>c.nome_identificador==='Cartório Errado').id;});
  await excluir('Cartório Errado');await page.waitForSelector('[role="dialog"]');if(process.env.SCREENSHOT_DIR)await page.screenshot({path:`${process.env.SCREENSHOT_DIR}/cartorio-${tela.nome}-5-excluir.png`});
  await clicar('Excluir cartório','[role="dialog"]');await tem('já foi usado em serviços');
  await page.evaluate(()=>{window.emUso=null;});await excluir('Cartório Errado');await page.waitForSelector('[role="dialog"]');await clicar('Excluir cartório','[role="dialog"]');
  await page.waitForFunction(()=>!document.querySelector('button[aria-label="Editar cartório Cartório Errado"]')&&!document.querySelector('[role="dialog"]'));
  await page.waitForFunction(()=>document.querySelector('[aria-label="Cartório"] button[aria-pressed="true"]')?.textContent.includes('Cartório Faria'));// restou um só para atas

  // O pedido vai com o condomínio no nome e o cartório no endereço.
  await clicar(celular?'Enviar para Marcos':'Enviar rota para Marcos');await page.waitForFunction(()=>window.rpcCalls.some(c=>c.name==='enviar_pedidos_motorista'));
  const enviado=await page.evaluate(()=>window.rpcCalls.find(c=>c.name==='enviar_pedidos_motorista').params.p_dados.paradas);
  const ata=enviado.find(p=>p.destinatario_nome==='Residencial Vogue');
  assert.equal(ata.cliente_endereco_id,'e1000000-0000-0000-0000-000000000001');assert.equal(ata.tipo_tarefa,'outros');assert.equal(ata.descricao_outro,'Registro de Ata');assert.equal(ata.unidade_apartamento,null);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'cabe na largura da tela');
  assert.deepEqual(errors,[]);await page.close();
  console.log(`PASS (${tela.nome}): cartório cadastrado uma vez, atas em sequência, edição e envio`);
 }
} finally {await browser?.close();await server.close();}
