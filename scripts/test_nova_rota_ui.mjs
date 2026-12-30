import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import {createServer} from 'vite';
import ts from 'typescript';

const id='\0virtual:nova-rota-harness';
const harness=`
import '/src/index.css';
import React,{useState} from 'react';import {createRoot} from 'react-dom/client';
import {DashboardLayout} from '/src/components/layout/DashboardLayout.tsx';
import {NewRouteView} from '/src/components/routing/NewRouteView.tsx';
import * as obs from '/src/features/routes/services/observacoes.ts';
import {formatarTelefoneDigitado} from '/src/features/routes/utils/telefone.ts';
window.puras={...obs,formatarTelefoneDigitado};window.rpcCalls=[];
const driver='c1000000-0000-0000-0000-000000000001';
const stop=(n,nome,extra={})=>({id:'a'+n+'000000-0000-0000-0000-000000000001',clienteEnderecoId:'d'+n+'000000-0000-0000-0000-000000000001',sequencia:n,nomeLocal:nome,destinatario:nome,unidade:'',coordenadas:{lat:-27.63-n/100,lng:-48.68},enderecoFormatado:'Rua '+nome+', '+n,tempoMedioAtendimentoMinutos:10,prioridade:'normal',tipoTarefa:'entrega',codigoRastreio:'EC-'+n,...extra});
localStorage.clear();
localStorage.setItem('ec_draft_current_route',JSON.stringify({motoristaAtivo:driver,observacaoTexto:'',otimizarAutomatico:true,timestamp:Date.now(),
 pontoPartida:{nome:'Sede',endereco:'Rua Oriente, 14, Palhoça',coordenadas:{lat:-27.62,lng:-48.67}},pontoPartidaTexto:'Rua Oriente, 14, Palhoça',
 entregasDaRota:[stop(1,'Alfa',{whatsappCliente:'5548988887777'}),stop(2,'Beta'),stop(3,'Gama',{tipoTarefa:'coleta'})]}));
function App(){const [tab,setTab]=useState('new_route');return <DashboardLayout activeTab={tab} onTabChange={setTab}>{tab==='new_route'?<NewRouteView/>:<h1 id="tela">{tab}</h1>}</DashboardLayout>;}
createRoot(document.getElementById('root')).render(<App/>);
`;
const fakeSupabase=`
export const isSupabaseConfigured=true;
const empresa='11111111-1111-1111-1111-111111111111';
const q=table=>{const o={};for(const m of ['select','eq','neq','order','in','is','gte','lte','limit','or','ilike','not'])o[m]=()=>o;
 const linha=table==='motoristas'?[{id:'c1000000-0000-0000-0000-000000000001',nome:'Marcos Teste',veiculo_modelo:'Fiorino',veiculo_tipo:'utilitario',status:'disponivel',localizacao_atualizada_em:new Date(Date.now()-50*60000-5000).toISOString(),empresa_id:empresa}]:[];
 o.maybeSingle=o.single=()=>Promise.resolve({data:table==='empresas'?{id:empresa,nome:'Empresa Teste'}:null,error:null});
 o.then=(ok,bad)=>Promise.resolve({data:linha,error:null}).then(ok,bad);return o;};
const canal={on(){return canal;},subscribe(){return canal;},unsubscribe(){}};
export const supabase={auth:{getSession:async()=>({data:{session:{access_token:'synthetic-test-session',user:{id:'u1'}}}}),getUser:async()=>({data:{user:{id:'u1',email:'gestor@example.com',user_metadata:{name:'Gestor Teste'}}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},
 channel:()=>canal,removeChannel:async()=>{},from:q,
 functions:{invoke:async(name,{body})=>{const n=body?.pontos?.length??0;return {data:body?.tipo==='matriz'?{disponivel:true,duracoes_s:Array.from({length:n},(_,i)=>Array.from({length:n},(__,j)=>i===j?0:60)),distancias_m:Array.from({length:n},(_,i)=>Array.from({length:n},(__,j)=>Math.abs(i-j)*1000))}:{disponivel:true,linha:[[-48.67,-27.62],[-48.68,-27.63]],distancia_m:7600,duracao_s:1200},error:null};}},
 rpc:async(name,params)=>{window.rpcCalls.push({name,params});
  const data=name==='avisos_dos_motoristas'?[{motorista_id:'c1000000-0000-0000-0000-000000000001',avisos_ligados:!window.semAviso}]:name==='obter_meu_status_acesso'?{empresa_id:empresa,status:'aprovado',papel:'gestor'}:name==='enviar_pedidos_motorista'?{sucesso:true,mensagem:'Pedidos enviados.'}:name==='salvar_cliente_endereco'?{cliente:{id:'e1000000-0000-0000-0000-000000000001'}}:null;return {data,error:null};}};
`;
const server=await createServer({server:{host:'127.0.0.1',port:0},plugins:[{
 name:'nova-rota-harness',enforce:'pre',
 resolveId(x){if(x==='virtual:nova-rota-harness')return id;},
 load(x){const p=x.replaceAll('\\','/');if(p.endsWith('/src/components/routing/RouteMap.tsx'))return 'import React from "react";export function RouteMap({alturaMapa}){return React.createElement("div",{className:alturaMapa+" bg-slate-200"});}';if(p.endsWith('/src/lib/supabase.ts'))return fakeSupabase;if(x===id)return ts.transpileModule(harness,{compilerOptions:{jsx:4,module:99,target:9}}).outputText;},
 configureServer(s){s.middlewares.use('/__nova_rota',async(_req,res)=>{res.setHeader('Content-Type','text/html');res.end(await s.transformIndexHtml('/__nova_rota','<html><head><meta name="viewport" content="width=device-width,initial-scale=1"/></head><body><div id="root"></div><script type="module" src="/@id/__x00__virtual:nova-rota-harness"></script></body></html>'));});},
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
  const foto=async(sufixo,fullPage=false)=>{if(process.env.SCREENSHOT_DIR)await page.screenshot({path:`${process.env.SCREENSHOT_DIR}/nova-rota-${tela.nome}-${sufixo}.png`,fullPage});};
  const clicar=(texto,raiz='body')=>page.evaluate((texto,raiz)=>{const b=[...document.querySelectorAll(raiz+' button,'+raiz+' label')].find(b=>b.textContent.trim().startsWith(texto)&&b.offsetParent!==null);if(!b)throw Error('Botão ausente: '+texto);b.click();},texto,raiz);
  const ordem=()=>page.$$eval('[data-parada] p:first-of-type',els=>els.map(e=>e.textContent));
  const draft=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('ec_draft_current_route')));
  await page.goto(`http://127.0.0.1:${port}/__nova_rota`);
  await page.waitForFunction(()=>document.body.textContent.includes('Marcos Teste')&&document.querySelectorAll('[data-parada]').length===3);
  await page.waitForFunction(()=>document.body.textContent.includes('7,6 km'),{timeout:8000});
  await page.waitForFunction(()=>document.body.textContent.includes('Última posição há 50 min'));assert.equal(await page.evaluate(()=>/Sem rota/.test(document.body.textContent)&&/mesmo com o app do motorista fechado/.test(document.body.textContent)),true);
  await foto('inicio',!celular);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'cabe na largura da tela');

  // Avisos desligados: alerta, sem impedir o envio.
  await page.evaluate(()=>{window.semAviso=true;document.dispatchEvent(new Event('visibilitychange'));});
  await page.waitForFunction(()=>document.body.textContent.includes('Avisos desligados')&&document.body.textContent.includes('O celular de Marcos Teste não vai tocar'));await foto('sem-aviso');
  await page.evaluate(()=>{window.semAviso=false;document.dispatchEvent(new Event('visibilitychange'));});await page.waitForFunction(()=>!document.body.textContent.includes('Avisos desligados'));

  // Funções puras: observações e telefone.
  assert.deepEqual(await page.evaluate(()=>{const p=window.puras;return [
   p.alternarObservacao('apto 302','Brindes','12/2026'),p.alternarObservacao('apto 302, Brindes','Brindes','12/2026'),p.alternarObservacao('','Balancete','11/2026'),
   p.trocarMesBalancete('Balancete 11/2026, Boletos','10/2026'),p.alternarObservacao('Balancete 11/2026, Boletos','Balancete','12/2026'),
   p.formatarTelefoneDigitado('48988887777'),p.formatarTelefoneDigitado('4833334444'),p.formatarTelefoneDigitado('+55 48 98888-7777'),p.formatarTelefoneDigitado('048988887777'),p.formatarTelefoneDigitado('+351912345678'),p.formatarTelefoneDigitado('(48) ')];}),
   ['apto 302, Brindes','apto 302','Balancete 11/2026','Balancete 10/2026, Boletos','Boletos','(48) 98888-7777','(48) 3333-4444','(48) 98888-7777','(48) 98888-7777','+351912345678','(48']);

  // Observação: a escolha fica escrita dentro da caixa e uma nova fica guardada.
  await page.click('button[aria-label="Abrir lista de observações"]');await page.waitForSelector('[role="dialog"]');
  await clicar('Brindes','[role="dialog"]');await clicar('Boletos','[role="dialog"]');await foto('observacoes');
  const caixa=await page.$eval('[role="dialog"]',e=>{const r=e.getBoundingClientRect();return {topo:r.top,base:r.bottom,visivel:document.elementFromPoint(r.left+r.width/2,Math.min(r.bottom,innerHeight)-30)?.closest('[role="dialog"]')===e};});
  if(celular)assert.equal(caixa.visivel&&Math.round(caixa.base)===844,true,'lista sobe da base e cobre o menu');
  await page.type('[aria-label="Buscar observação"]','Carnê de IPTU');await clicar('Criar "Carnê','[role="dialog"]');await clicar('Pronto (3','[role="dialog"]');
  assert.equal(await page.$eval('textarea[name="observacao_motorista_ec"]',e=>e.value),'Brindes, Boletos, Carnê de IPTU');
  await page.type('input[name="whatsapp_cliente_ec"]','48988887777');
  assert.equal(await page.$eval('input[name="whatsapp_cliente_ec"]',e=>e.value),'(48) 98888-7777');

  // Cliente novo: o aviso não cobre o endereço, e a busca atrasada não abre por cima do próximo campo.
  const busca='input[name="cliente_condominio_busca_ec"]',endereco='input[placeholder^="Digite o endereço"]';
  await page.type(busca,'Cliente Que Não Existe');await page.waitForFunction(()=>document.body.textContent.includes('Cliente novo. Escreva o endereço'),{timeout:8000});
  const livre=()=>page.$eval(endereco,e=>{const r=e.getBoundingClientRect();return document.elementFromPoint(r.left+80,r.top+r.height/2)===e;});
  assert.equal(await livre(),true,'endereço livre para clicar');await foto('cliente-novo');
  await page.click(busca,{clickCount:3});await page.keyboard.press('Backspace');await page.type(busca,'Outro');await page.click(endereco);
  await new Promise(r=>setTimeout(r,900));assert.equal(await livre(),true);assert.equal(await page.evaluate(e=>document.activeElement===document.querySelector(e),endereco),true);
  await page.click(busca,{clickCount:3});await page.keyboard.press('Backspace');

  // Ordem à mão: arrastar e teclado. A rota inteligente desliga.
  const antes=await ordem();
  const alcas=await page.$$('[data-parada] button[aria-label^="Mudar a ordem"]');await alcas[0].scrollIntoView();
  await page.evaluate(()=>window.scrollBy(0,document.querySelector('[data-parada]').getBoundingClientRect().top-120));
  const a=await alcas[0].boundingBox(),b=await alcas[2].boundingBox();
  await page.mouse.move(a.x+10,a.y+20);await page.mouse.down();await page.mouse.move(a.x+10,b.y+b.height+4,{steps:14});await page.mouse.up();
  assert.deepEqual(await ordem(),[antes[1],antes[2],antes[0]]);
  assert.equal(await page.$eval('[role="switch"]',e=>e.getAttribute('aria-checked')),'false');
  await page.focus('[data-parada]:nth-child(2) button[aria-label^="Mudar a ordem"]');await page.keyboard.press('ArrowUp');
  await page.waitForFunction(n=>document.querySelector('[data-parada] p').textContent===n,{},antes[2]);
  const final=await ordem();assert.deepEqual((await draft()).entregasDaRota.map(p=>p.destinatario),final);

  // Edição: celular inválido avisa; válido salva na parada e no cliente.
  await page.click('button[aria-label="Editar Beta"]');await page.waitForSelector('form[aria-label="Editar Beta"]');
  await page.type('form input[type="tel"]','4899');await clicar('Salvar parada');await page.waitForSelector('form [role="alert"]');
  await page.$eval('form input[type="tel"]',e=>e.select());await page.type('form input[type="tel"]','48977776666');await foto('editar');
  await clicar('Salvar parada');await page.waitForFunction(()=>!document.querySelector('form[aria-label="Editar Beta"]'));
  const beta=(await draft()).entregasDaRota.find(p=>p.destinatario==='Beta');
  assert.equal(beta.whatsappCliente,'5548977776666');assert.equal(beta.clienteEnderecoId,'e1000000-0000-0000-0000-000000000001');
  assert.equal(await page.evaluate(()=>window.rpcCalls.find(c=>c.name==='salvar_cliente_endereco').params.p_dados.whatsapp_cliente),'5548977776666');
  assert.equal(await page.evaluate(()=>window.rpcCalls.some(c=>c.name==='salvar_contato_cliente')),true);

  // Envio: o motorista recebe exatamente a ordem da tela.
  await clicar(celular?'Enviar para Marcos':'Enviar rota para Marcos');
  await page.waitForFunction(()=>window.rpcCalls.some(c=>c.name==='enviar_pedidos_motorista'));
  const enviado=await page.evaluate(()=>window.rpcCalls.find(c=>c.name==='enviar_pedidos_motorista').params.p_dados);
  assert.deepEqual(enviado.paradas.map(p=>p.destinatario_nome),final);assert.deepEqual(enviado.paradas.map(p=>p.ordem_na_rota),[1,2,3]);
  await page.waitForFunction(()=>document.body.textContent.includes('Última rota enviada'));

  // Menu: tudo continua acessível.
  const menu=celular?'nav[aria-label="Menu do celular"]':'aside';
  const ir=async(texto,destino)=>{await clicar(texto,menu);await page.waitForFunction(d=>document.querySelector('#tela')?.textContent===d,{},destino);};
  await ir('Entregas','deliveries');await clicar('Comprovantes','main');await page.waitForFunction(()=>document.querySelector('#tela').textContent==='proofs');
  await ir('Clientes','condos');await ir('Início','overview');
  for (const [texto,destino] of [['Motoristas','drivers'],['Relatórios','history'],['Configurações','settings']]) {if(celular)await clicar('Mais',menu);await ir(texto,destino);}
  if(celular){await clicar('Mais',menu);await foto('mais');}
  assert.deepEqual(errors,[]);await page.close();
  console.log(`PASS (${tela.nome}): observações, celular, ordem à mão, edição, envio na ordem da tela e menu completo`);
 }
} finally {await browser?.close();await server.close();}
