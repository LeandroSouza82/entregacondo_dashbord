import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import {createServer} from 'vite';
import ts from 'typescript';

const id='\0virtual:inicio-harness';
const harness=`
import '/src/index.css';
import React,{useState} from 'react';import {createRoot} from 'react-dom/client';
import {DashboardLayout} from '/src/components/layout/DashboardLayout.tsx';
import {DeliveriesView} from '/src/components/deliveries/DeliveriesView.tsx';
import {OverviewView} from '/src/components/dashboard/OverviewView.tsx';
import {SettingsView} from '/src/components/configuracoes/SettingsView.tsx';
localStorage.clear();
function App(){const [tab,setTab]=useState('overview');const [p,setP]=useState(false);return <DashboardLayout activeTab={tab} onTabChange={setTab}>{tab==='overview'?<OverviewView onAbrir={setTab} onVerProblemas={()=>{setP(true);setTab('deliveries');}}/>:tab==='deliveries'?<DeliveriesView soProblemas={p} onAbrirNovaRota={()=>setTab('new_route')}/>:tab==='settings'?<SettingsView/>:<h1 id="tela">{tab}</h1>}</DashboardLayout>;}
createRoot(document.getElementById('root')).render(<App/>);
`;
// Banco de mentira com as mesmas regras do verdadeiro: um problema só se resolve uma vez.
const fakeSupabase=`
export const isSupabaseConfigured=true;export const supabaseUrl='https://test.supabase.co';
const empresa='11111111-1111-1111-1111-111111111111';
const hoje=new Date();hoje.setHours(9,10,0,0);const ontem=new Date(hoje);ontem.setDate(ontem.getDate()-1);
const cliente=(nome,whatsapp)=>({nome_identificador:nome,endereco_completo:'Rua '+nome+', 10',latitude:-27.6,longitude:-48.6,whatsapp_cliente:whatsapp,tempo_medio_minutos:20});
const e=(id,nome,status,extra={})=>({id,codigo_rastreio:'EC-'+id,rota_id:null,ordem_na_rota:null,cliente_endereco_id:'c-'+nome,destinatario_nome:nome,destinatario_telefone:null,unidade_apartamento:null,status,tipo_tarefa:'entrega',descricao_outro:null,prioridade:'normal',observacoes_gestor:null,motorista_id:'m2',janela_inicio:null,janela_fim:null,data_hora_entrega:null,created_at:hoje.toISOString(),clientes_enderecos:cliente(nome,null),...extra});
const rota=(id,m,status,dia=hoje)=>({id,motorista_id:m,status,configuracao_navegacao:{},created_at:dia.toISOString()});
const mot=(id,nome,gps)=>({id,nome,ativo:true,empresa_id:empresa,veiculo_tipo:'moto',veiculo_modelo:'Yamaha Crosser',veiculo_placa:'ABC1D23',status:'em_rota',latitude_atual:gps?-27.6:null,longitude_atual:gps?-48.6:null,localizacao_atualizada_em:gps?new Date(Date.now()-gps).toISOString():null});
const pedidos=n=>Array.from({length:n},(_,i)=>e('v'+i,'Velho '+i,'tentativa_falha',{created_at:ontem.toISOString()}));
const banco=window.banco={sede:{ponto_partida_endereco:'Rua Oriente, 14',ponto_partida_lat:-27.6,ponto_partida_lng:-48.6},calls:[],falhar:'',semTabela:false,resolvidas:[],pedidos,pedidos_fluxo:[],
 motoristas:[mot('m1','Ana Lima',1000),mot('m2','Leandro Souza',12*60000+5000),mot('m3','Marcos Reis',3*3600000),mot('m4','Paula Dias')],
 rotas_planejadas:[rota('r1','m1','em_execucao'),rota('r2','m2','em_execucao',ontem),rota('r3','m3','planejada'),rota('r0','m2','concluida')],
 solicitacoes_acesso:[{user_id:'u7',status:'pendente'}],veiculos_motoristas:[{user_id:'u7',marca:'Honda',modelo:'Biz',status_analise:'pendente'}],perfis_usuarios:[{id:'u7',nome:'Rafael Costa'}],
 entregas:[e('1','Porto Belo','tentativa_falha',{rota_id:'r1',ordem_na_rota:1,motorista_id:'m1',clientes_enderecos:cliente('Porto Belo','5548988887777')}),
  e('2','Atlântico','em_transito',{rota_id:'r1',ordem_na_rota:3,motorista_id:'m1'}),e('3','Jardim América','entregue',{rota_id:'r1',ordem_na_rota:2,motorista_id:'m1'}),
  e('4','Dona Helena','tentativa_falha',{created_at:ontem.toISOString(),rota_id:'r2',ordem_na_rota:1}),e('5','Vogue','atribuida',{created_at:ontem.toISOString(),rota_id:'r2',ordem_na_rota:2}),
  e('6','Recanto','atribuida',{rota_id:'r3',ordem_na_rota:1,motorista_id:'m3'}),e('7','Sem Mapa','cancelada')],
 entrega_comprovantes:[],historico_atendimentos:[{entrega_id:'1',motivo_falha:'Ninguém para receber'},{entrega_id:'4',motivo_falha:'Portaria fechada'}]};
const q=table=>{const f=[];const o={};for(const m of ['select','order','limit','or','ilike','not','neq','is'])o[m]=()=>o;
 for(const [m,t] of [['eq',(a,b)=>a===b],['gte',(a,b)=>a>=b],['lt',(a,b)=>a<b],['in',(a,b)=>b.includes(a)]])o[m]=(c,v)=>{if(c!=='empresa_id')f.push(r=>t(r[c],v));return o;};
 o.or=q=>{const g=[...q.matchAll(/and\\((\\w+)\\.gte\\."([^"]+)",\\w+\\.lt\\."([^"]+)"\\)/g)];if(!g.length)throw Error('filtro or: '+q);f.push(r=>g.some(([,c,a,b])=>r[c]&&r[c]>=a&&r[c]<b));return o;};
 o.maybeSingle=o.single=()=>Promise.resolve({data:table==='empresas'?{id:empresa,nome:'Essenza Teste',...banco.sede}:null,error:null});
 o.then=(ok,bad)=>{const linhas=table==='ocorrencias_resolvidas'?banco.resolvidas:banco[table]||[];
  const r=table===banco.falhar?{data:null,error:{code:'XX',message:'falha'}}:table==='ocorrencias_resolvidas'&&banco.semTabela?{data:null,error:{code:'PGRST205',message:'ausente'}}:{data:structuredClone(linhas.filter(l=>f.every(t=>t(l)))),error:null};return Promise.resolve(r).then(ok,bad);};return o;};
window.ouvintes=[];window.mudou=t=>window.ouvintes.filter(o=>o.f.table===t&&o.f.filter==='empresa_id=eq.'+empresa).forEach(o=>o.cb());
const canal={on(_t,f,cb){window.ouvintes.push({f,cb});return canal;},subscribe(){return canal;},unsubscribe(){}};
export const supabase={auth:{getSession:async()=>({data:{session:{access_token:'t',user:{id:'u1'}}}}),getUser:async()=>({data:{user:{id:'u1',email:'g@example.com',user_metadata:{name:'Gestor'}}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},
 channel:()=>canal,removeChannel:async()=>{},from:q,
 rpc:async(name,p)=>{banco.calls.push({name,p});
  if(name==='obter_meu_status_acesso')return {data:{empresa_id:empresa,status:'aprovado',papel:'gestor'},error:null};
  if(name==='salvar_cliente_endereco'){for(const x of banco.entregas)if(x.cliente_endereco_id===p.p_dados.id)x.clientes_enderecos.whatsapp_cliente=p.p_dados.whatsapp_cliente;return {data:{sucesso:true},error:null};}
  if(['tentar_entrega_novamente','cancelar_entrega_com_problema','vincular_nova_tentativa'].includes(name)){
   if(banco.semTabela)return {data:null,error:{code:'PGRST202',message:'ausente'}};
   if(banco.resolvidas.some(r=>r.entrega_id===p.p_entrega_id))return {data:null,error:{code:'P0001',message:'Este problema já foi resolvido.'}};
   banco.resolvidas.push({entrega_id:p.p_entrega_id,resolucao:name.startsWith('cancelar')?'cancelada':'nova_tentativa'});
   if(name.startsWith('tentar'))banco.entregas.unshift({...structuredClone(banco.entregas.find(x=>x.id===p.p_entrega_id)),id:'n'+p.p_entrega_id,status:'atribuida',motorista_id:p.p_motorista_id});
   return {data:{sucesso:true},error:null};}
  return {data:null,error:null};}};
`;
const server=await createServer({server:{host:'127.0.0.1',port:0},plugins:[{
 name:'inicio-harness',enforce:'pre',
 resolveId(x){if(x==='virtual:inicio-harness')return id;if(x==='react-map-gl/mapbox')return '\0marker-falso';},
 load(x){if(x==='\0marker-falso')return 'import React from "react";export const Marker=({children})=>React.createElement("div",{"data-veiculo":""},children);';const p=x.replaceAll('\\','/');if(p.endsWith('/src/components/routing/RouteMap.tsx'))return 'import React from "react";import {VehicleMapMarker} from "/src/components/routing/VehicleMapMarker.tsx";export function RouteMap({alturaMapa,paradas,veiculosAtivos}){return React.createElement("div",{id:"mapa","data-paradas":paradas.map(p=>p.id).join(),"data-veiculos":veiculosAtivos.map(v=>v.id).join(),className:alturaMapa+" bg-slate-200 flex flex-wrap items-center justify-around"},veiculosAtivos.map(v=>React.createElement(VehicleMapMarker,{key:v.id,veiculo:v})));}';if(p.endsWith('/src/lib/supabase.ts'))return fakeSupabase;if(x===id)return ts.transpileModule(harness,{compilerOptions:{jsx:4,module:99,target:9}}).outputText;},
 configureServer(s){s.middlewares.use('/__inicio',async(_req,res)=>{res.setHeader('Content-Type','text/html');res.end(await s.transformIndexHtml('/__inicio','<html><head><meta name="viewport" content="width=device-width,initial-scale=1"/></head><body><div id="root"></div><script type="module" src="/@id/__x00__virtual:inicio-harness"></script></body></html>'));});},
}]});
let browser;
try {
 await server.listen();const port=server.httpServer.address().port;
 browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',headless:true});
 for (const tela of [{nome:'computador',width:1440,height:960},{nome:'celular',width:390,height:844}]) {
  const page=await browser.newPage();await page.setViewport(tela);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const foto=async(sufixo)=>{if(process.env.SCREENSHOT_DIR)await page.screenshot({path:`${process.env.SCREENSHOT_DIR}/inicio-${tela.nome}-${sufixo}.png`,fullPage:tela.nome==='computador'});};
  const clicar=(texto,raiz='main')=>page.evaluate((texto,raiz)=>{const b=[...document.querySelectorAll(raiz+' button')].find(b=>b.textContent.trim().startsWith(texto)&&b.offsetParent!==null);if(!b)throw Error('Botão ausente: '+texto);if(b.disabled)throw Error('Botão apagado: '+texto);b.click();},texto,raiz);
  const problema=n=>`[data-problema="${n}"]`;
  const espera=(texto,raiz='main')=>page.waitForFunction((t,r)=>document.querySelector(r)?.textContent.includes(t),{timeout:12000},texto,raiz);
  const some=sel=>page.waitForFunction(s=>!document.querySelector(s),{timeout:12000},sel);
  const mapa=()=>page.$eval('#mapa',m=>[m.dataset.paradas,m.dataset.veiculos]);
  const zap=n=>page.$eval(problema(n),li=>{const a=li.querySelector('a[href^="https://wa.me"]');return a?decodeURIComponent(a.href):[...li.querySelectorAll('button')].find(b=>b.textContent.includes('WhatsApp')).getAttribute('aria-label');});
  const caber=async()=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'cabe na largura da tela');

  await page.goto(`http://127.0.0.1:${port}/__inicio`);await espera('Precisa da sua atenção');await page.waitForSelector('#mapa');
  await caber();await foto('inicio');if(tela.nome==='celular'&&process.env.SCREENSHOT_DIR)await page.screenshot({path:process.env.SCREENSHOT_DIR+'/inicio-celular-inteira.png',fullPage:true});

  // Hoje: cancelada não conta, nem as paradas de ontem.
  assert.deepEqual(await page.$$eval('[aria-label="Resumo de hoje"] dd',ds=>ds.map(d=>d.textContent)),['4','1','2','1']);
  // Motoristas: rota de ontem ainda aberta continua valendo; quem não saiu e quem está sem rota não somem.
  assert.deepEqual(await page.$$eval('[data-motorista]',as=>as.map(a=>a.querySelector('strong').textContent+'|'+(a.textContent.match(/\d+ de \d+/)||[])[0]+'|'+a.textContent.match(/Próxima parada(.*?)Ver só/)[1])),['Ana Lima|2 de 3|Atlântico','Leandro Souza|1 de 2|Vogue']);
  await espera('Ainda não saiu: Marcos Reis (1 parada)');await espera('Sem rota: Paula Dias');
  // Todos os online juntos; sem sinal fica apagado com o tempo; sem rota e sumido há horas sai.
  assert.deepEqual(await page.$$eval('[data-veiculo]',vs=>vs.map(v=>[v.textContent.trim(),v.innerHTML.includes('grayscale')])),[['AnaABC1D23',false],['Leandrovisto há 12 min',true]]);
  await espera('Sem sinal há 12 min','[data-motorista="m2"]');assert.equal(await page.$eval('[data-motorista="m1"]',a=>a.textContent.includes('Sem sinal')),false);await espera('Veículo cinza: o app parou de enviar');
  // Mapa: escolher um motorista filtra e volta.
  assert.deepEqual(await mapa(),['1,4,6,5,2','m1,m2'],'entregue sai do mapa de todos');
  await clicar('Ver só esta rota','[data-motorista="m2"]');assert.deepEqual(await mapa(),['4,5','m2']);await clicar('Ver todas as rotas');assert.equal((await mapa())[1],'m1,m2');
  const filtro='[aria-label="Motorista no mapa"]';
  assert.deepEqual(await page.$$eval(filtro+' button',bs=>bs.map(b=>b.textContent)),['Todos','Ana Lima','Leandro Souza','Marcos Reis','Paula Dias']);
  await clicar('Marcos Reis',filtro);assert.deepEqual(await mapa(),['6','']);await espera('Última posição enviada há 3 h','[data-paradas-de="m3"]');await espera('Recanto','[data-paradas-de="m3"]');
  await clicar('Ana Lima',filtro);assert.deepEqual(await mapa(),['1,3,2','m1']);await espera('Online agora','[data-paradas-de="m1"]');await caber();await foto('motorista');
  if(process.env.SCREENSHOT_DIR)await (await page.$('[aria-label="Onde eles estão"]')).screenshot({path:`${process.env.SCREENSHOT_DIR}/inicio-${tela.nome}-mapa-motorista.png`});
  // Três botões fixos: só os números mudam, e com muitas paradas a tela não cresce.
  const abas=()=>page.$$eval('[data-paradas-de] [aria-label="Quais paradas mostrar"] button',bs=>bs.map(b=>b.innerText.replace(/\s+/g,' ')+(b.getAttribute('aria-pressed')==='true'?'*':'')));
  const aba=n=>page.evaluate(n=>[...document.querySelectorAll('[data-paradas-de] [aria-label="Quais paradas mostrar"] button')].find(b=>b.textContent.includes(n)).click(),n);
  const nomesDe=()=>page.$$eval('[data-paradas-de] li strong',ls=>ls.map(l=>l.textContent));
  assert.deepEqual(await abas(),['1 Faltam*','1 Entregues','1 Com problema']);assert.deepEqual(await nomesDe(),['Atlântico']);
  await aba('Entregues');assert.deepEqual(await nomesDe(),['Jardim América']);
  await aba('Com problema');assert.deepEqual(await nomesDe(),['Porto Belo']);await espera('Ninguém para receber','[data-paradas-de="m1"]');
  await clicar('Marcos Reis',filtro);assert.deepEqual(await abas(),['1 Faltam','0 Entregues','0 Com problema*']);await espera('Nenhum problema.','[data-paradas-de="m3"]');
  await clicar('Ana Lima',filtro);await aba('Entregues');
  await page.evaluate(()=>{const b=window.banco;const m=b.entregas.find(x=>x.id==='3');b.entregas.push(...Array.from({length:40},(_,i)=>({...structuredClone(m),id:'q'+i})));window.mudou('entregas');});
  await page.waitForFunction(()=>document.querySelectorAll('[data-paradas-de="m1"] li').length===41,{timeout:6000});
  assert.equal(await page.$eval('[data-paradas-de="m1"] ol',o=>o.offsetHeight<=300&&o.scrollHeight>o.offsetHeight),true);assert.ok(await page.$eval('[data-paradas-de="m1"]',d=>d.offsetHeight)<480);await caber();
  if(process.env.SCREENSHOT_DIR){await page.evaluate(()=>document.querySelector('[data-paradas-de]').scrollIntoView({block:'center'}));await page.screenshot({path:`${process.env.SCREENSHOT_DIR}/inicio-${tela.nome}-paradas.png`});}
  await page.evaluate(()=>{window.banco.entregas=window.banco.entregas.filter(x=>!String(x.id).startsWith('q'));window.mudou('entregas');});await page.waitForFunction(()=>document.querySelectorAll('[data-paradas-de="m1"] li').length===1);
  await clicar('Paula Dias',filtro);await espera('Nenhuma parada para hoje.','[data-paradas-de="m4"]');
  await clicar('Todos',filtro);assert.equal((await mapa())[1],'m1,m2');assert.equal(await page.$('[data-paradas-de]'),null);

  // Atenção: WhatsApp só acende com o condomínio selecionado e com celular.
  await espera('Rafael Costa quer entrar na equipe');await espera('Honda Biz, esperando análise');
  assert.match(await zap('1'),/selecione o condomínio primeiro/);await clicar('Porto Belo',problema('1'));await espera('Ninguém para receber',problema('1'));
  assert.match(await zap('1'),/wa\.me\/5548988887777\?text=Olá! Aqui é da Essenza Teste/);
  await clicar('Dona Helena',problema('4'));assert.match(await page.$eval(problema('4'),l=>l.textContent),/Dia \d\d\/\d\d: Portaria fechada/);assert.match(await zap('4'),/sem celular salvo/);assert.match(await zap('1'),/selecione/);
  await caber();await foto('atencao');
  await page.type(problema('4')+' input[type="tel"]','48977776666');await clicar('Salvar celular',problema('4'));await some(problema('4')+' input[type="tel"]');assert.match(await zap('4'),/wa\.me\/5548977776666/);

  // Resolver daqui mesmo.
  await clicar('Tentar novamente',problema('4'));await clicar('Agora, com Leandro',problema('4'));await espera('Pedido reenviado para Leandro Souza.');await some(problema('4'));
  await clicar('Porto Belo',problema('1'));await clicar('Cancelar entrega',problema('1'));await clicar('Sim, cancelar',problema('1'));await espera('Entrega de Porto Belo cancelada.');await some(problema('1'));
  await espera('Tem gente esperando a sua resposta.');
  // Sozinha: a novidade chega sem apertar nada, e sem pendência a tela diz que está tudo certo.
  await page.evaluate(()=>{window.banco.solicitacoes_acesso=[];window.banco.veiculos_motoristas=[];document.dispatchEvent(new Event('visibilitychange'));});await espera('Nada precisa da sua atenção');
  await page.evaluate(()=>{window.banco.entregas.push(...window.banco.pedidos(7));document.dispatchEvent(new Event('visibilitychange'));});await espera('Ver todos os problemas (7)');assert.equal((await page.$$('[data-problema]')).length,5);

  // O aviso do banco atualiza na hora, bem antes do relógio de 15 segundos.
  await page.evaluate(()=>{window.banco.entregas.find(x=>x.id==='6').status='entregue';window.mudou('entregas');});
  await page.waitForFunction(()=>!document.querySelector('#mapa').dataset.paradas.split(',').includes('6'),{timeout:4000});
  await page.evaluate(()=>{window.banco.entregas.find(x=>x.id==='6').status='atribuida';window.mudou('entregas');});await page.waitForFunction(()=>document.querySelector('#mapa').dataset.paradas.split(',').includes('6'),{timeout:4000});

  // Falha avisa, mantém o que já estava na tela e se recupera.
  await page.evaluate(()=>{window.banco.falhar='rotas_planejadas';document.dispatchEvent(new Event('visibilitychange'));});await page.waitForSelector('main [role="alert"]');assert.equal((await page.$$('[data-motorista]')).length,2);
  await page.evaluate(()=>{window.banco.falhar='';});await clicar('Tentar agora');await page.waitForFunction(()=>![...document.querySelectorAll('main [role="alert"]')].some(a=>a.textContent.includes('Tentar agora')));

  await clicar('Ver todos os problemas');await page.waitForFunction(()=>document.querySelectorAll('[data-entrega]').length===7);
  assert.equal(await page.$eval('[aria-label="Período"] [aria-pressed="true"]',b=>b.textContent),'7 dias');
  // Sem endereço de retirada: lembrete leva ao campo; some depois de cadastrado.
  const inicio=()=>clicar('Início',tela.nome==='celular'?'nav[aria-label="Menu do celular"]':'aside');
  await inicio();await espera('Veja como está a operação');assert.equal(await page.$('[aria-label="Endereço de retirada"]'),null);
  const irParaMais=async()=>{await clicar('Ver todos os problemas');await page.waitForFunction(()=>document.querySelector('[aria-label="Período"]'));};
  await irParaMais();await page.evaluate(()=>{window.sedeAnterior=window.banco.sede;window.banco.sede={};});await inicio();await page.waitForSelector('[aria-label="Endereço de retirada"]');await caber();await foto('sem-endereco');
  await clicar('Cadastrar endereço');await page.waitForFunction(()=>document.activeElement?.closest('form')?.getAttribute('aria-label')==='Local de saída'&&document.activeElement.tagName==='INPUT');
  await page.evaluate(()=>{window.banco.sede=window.sedeAnterior;});await inicio();await espera('Veja como está a operação');await new Promise(r=>setTimeout(r,400));assert.equal(await page.$('[aria-label="Endereço de retirada"]'),null);
  await irParaMais();await page.evaluate(()=>{window.banco.sede={};});
  // Empresa nova: primeiros passos no lugar da operação.
  await page.evaluate(()=>{window.banco.entregas=[];window.banco.rotas_planejadas=[];window.banco.motoristas=[];});await clicar('Início',tela.nome==='celular'?'nav[aria-label="Menu do celular"]':'aside');
  await espera('Primeiros passos');await espera('Você ainda não tem motoristas.');await caber();await foto('empresa-nova');assert.equal(await page.$('[aria-label="Endereço de retirada"]'),null,'um aviso só');await clicar('1. Cadastre o endereço da empresa');await page.waitForFunction(()=>document.activeElement?.closest('form')?.getAttribute('aria-label')==='Local de saída');await inicio();await espera('Primeiros passos');await clicar('2. Convide um motorista');await page.waitForFunction(()=>document.querySelector('#tela')?.textContent==='drivers');
  assert.deepEqual(errors,[]);await page.close();
  console.log(`PASS (${tela.nome}): resumo, atenção, WhatsApp, motoristas, mapa, atualização sozinha e empresa nova`);
 }
} finally {await browser?.close();await server.close();}
