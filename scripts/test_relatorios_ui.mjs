import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import {createServer} from 'vite';
import ts from 'typescript';

const id='\0virtual:relatorios-harness';
const harness=`
import '/src/index.css';
import React,{useState} from 'react';import {createRoot} from 'react-dom/client';
import {DashboardLayout} from '/src/components/layout/DashboardLayout.tsx';
import {ReportsView} from '/src/components/relatorios/ReportsView.tsx';window.baixados=[];URL.createObjectURL=b=>{b.text().then(t=>window.baixados.push(t));return 'blob:x';};HTMLAnchorElement.prototype.click=function(){window.nomeArquivo=this.download;};
window.clip='';Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async t=>{window.clip=t;}}});
localStorage.clear();
function App(){const [tab,setTab]=useState('history');return <DashboardLayout activeTab={tab} onTabChange={setTab}>{tab==='history'?<ReportsView/>:<h1 id="tela">{tab}</h1>}</DashboardLayout>;}
createRoot(document.getElementById('root')).render(<App/>);
`;
// Banco de mentira com as mesmas regras do verdadeiro: um problema só se resolve uma vez.
const fakeSupabase=`
export const isSupabaseConfigured=true;
const empresa='11111111-1111-1111-1111-111111111111';
const em=(dias,h=10)=>{const d=new Date();d.setDate(d.getDate()-dias);d.setHours(h,0,0,0);return d.toISOString();};
const a=(id,dias,m,ok,extra={})=>({id,entrega_id:'e'+id,motorista_id:m,data_hora_conclusao:em(dias),sucesso:ok,motivo_falha:ok?null:'Portaria fechada',tempo_total_minutos:ok?10:4,entregas:{empresa_id:empresa,codigo_rastreio:'EC-'+id,destinatario_nome:'Cliente '+id,tipo_tarefa:'entrega',descricao_outro:null,...extra},motoristas:{nome:m==='m1'?'Ana Lima':'Marcos Reis'},clientes_enderecos:{nome_identificador:'x',endereco_completo:'Rua '+id}});
const banco=window.banco={calls:[],falhar:'',historico_atendimentos:[...Array.from({length:24},(_,i)=>a('h'+i,0,'m1',true)),a('b1',1,'m2',false),a('b2',3,'m2',true,{tipo_tarefa:'coleta'}),{...a('o1',12,'m1',true),tempo_total_minutos:9999.99},a('v1',20,'m1',false),a('w1',400,'m1',true)],
 rotas_planejadas:[{motorista_id:'m1',distancia_original_km:30,distancia_otimizada_km:22.5,metricas_fonte:'mapbox_directions_planejamento',created_at:em(0)},{motorista_id:'m2',distancia_original_km:10,distancia_otimizada_km:12,metricas_fonte:'mapbox_directions_planejamento',created_at:em(1)},{motorista_id:'m1',distancia_original_km:900,distancia_otimizada_km:1,metricas_fonte:null,created_at:em(0)}]};
const q=table=>{const f=[];const o={};for(const m of ['select','order','range','abortSignal','limit','or','ilike','not','neq','is'])o[m]=()=>o;
 for(const [m,t] of [['eq',(a,b)=>a===b],['gte',(a,b)=>a>=b],['lt',(a,b)=>a<b],['in',(a,b)=>b.includes(a)]])o[m]=(c,v)=>{if(!c.endsWith('empresa_id'))f.push(r=>t(r[c],v));return o;};
 o.maybeSingle=o.single=()=>Promise.resolve({data:table==='empresas'?{id:empresa,nome:'Essenza Teste'}:null,error:null});
 o.then=(ok,bad)=>{const linhas=banco[table]||[];
  const r=table===banco.falhar?{data:null,error:{code:'XX',message:'falha'}}:{data:structuredClone(linhas.filter(l=>f.every(t=>t(l)))),error:null};return Promise.resolve(r).then(ok,bad);};return o;};
const canal={on(){return canal;},subscribe(){return canal;},unsubscribe(){}};
export const supabase={auth:{getSession:async()=>({data:{session:{access_token:'t',user:{id:'u1'}}}}),getUser:async()=>({data:{user:{id:'u1',email:'g@example.com',user_metadata:{name:'Gestor'}}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},
 channel:()=>canal,removeChannel:async()=>{},from:q,
 rpc:async(name,p)=>{banco.calls.push({name,p});
  if(name==='obter_meu_status_acesso')return {data:{empresa_id:empresa,status:'aprovado',papel:'gestor'},error:null};
  if(name==='salvar_cliente_endereco'){if(banco.falhar==='salvar')return {data:null,error:{message:'interno'}};const d=p.p_dados;let r=banco.clientes_enderecos.find(x=>x.id===d.id);if(!r){r=c('novo','');banco.clientes_enderecos.push(r);}
   Object.assign(r,{nome_identificador:d.nome_identificador,endereco_completo:d.endereco_completo,whatsapp_cliente:d.whatsapp_cliente,latitude:d.latitude,longitude:d.longitude,observacoes_acesso:d.observacoes_acesso??r.observacoes_acesso});return {data:{sucesso:true},error:null};}
  if(name==='limpar_observacao_cliente'){if(banco.semLimpeza)return {data:null,error:{code:'PGRST202'}};banco.clientes_enderecos.find(x=>x.id===p.p_id).observacoes_acesso=null;return {data:{sucesso:true},error:null};}
  return {data:null,error:null};}};
`;
const server=await createServer({server:{host:'127.0.0.1',port:0},plugins:[{
 name:'relatorios-harness',enforce:'pre',
 resolveId(x){if(x==='virtual:relatorios-harness')return id;},
 load(x){const p=x.replaceAll('\\','/');if(p.endsWith('/src/components/routing/PlacesAutocompleteInput.tsx'))return 'import React from "react";export function PlacesAutocompleteInput({value,onChange,onAddressSelect}){return React.createElement("span",null,React.createElement("input",{"aria-label":"Endereço",value,onChange:e=>onChange(e.target.value)}),React.createElement("button",{type:"button",onClick:()=>onAddressSelect({enderecoCompleto:"Av. Central, 50, Palhoça",coordenadas:{lat:-27.7,lng:-48.7}})},"Sugestão"));}';if(p.endsWith('/src/features/routes/services/routeOptimization.ts'))return 'export const geocodificarEndereco=async e=>e.includes("Inexistente")?null:{coordenadas:{lat:-27.5,lng:-48.5}};';if(p.endsWith('/src/lib/supabase.ts'))return fakeSupabase;if(x===id)return ts.transpileModule(harness,{compilerOptions:{jsx:4,module:99,target:9}}).outputText;},
 configureServer(s){s.middlewares.use('/__relatorios',async(_req,res)=>{res.setHeader('Content-Type','text/html');res.end(await s.transformIndexHtml('/__relatorios','<html><head><meta name="viewport" content="width=device-width,initial-scale=1"/></head><body><div id="root"></div><script type="module" src="/@id/__x00__virtual:relatorios-harness"></script></body></html>'));});},
}]});
let browser;
try {
 await server.listen();const port=server.httpServer.address().port;
 browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',headless:true});
 for (const tela of [{nome:'computador',width:1440,height:960},{nome:'celular',width:390,height:844}]) {
  const page=await browser.newPage();await page.setViewport(tela);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const foto=async(sufixo)=>{if(process.env.SCREENSHOT_DIR)await page.screenshot({path:`${process.env.SCREENSHOT_DIR}/relatorios-${tela.nome}-${sufixo}.png`,fullPage:tela.nome==='computador'});};
  const clicar=(texto,raiz='main')=>page.evaluate((texto,raiz)=>{const b=[...document.querySelectorAll(raiz+' button')].find(b=>b.textContent.trim().startsWith(texto)&&b.offsetParent!==null);if(!b)throw Error('Botão ausente: '+texto);if(b.disabled)throw Error('Botão apagado: '+texto);b.click();},texto,raiz);
  const espera=(texto,raiz='main')=>page.waitForFunction((t,r)=>document.querySelector(r)?.textContent.includes(t),{timeout:6000},texto,raiz);
  const numeros=()=>page.$$eval('[data-numero]',ns=>ns.map(n=>n.textContent).join(' '));
  const mostra=t=>page.waitForFunction(t=>[...document.querySelectorAll('[data-numero]')].map(n=>n.textContent).join(' ')===t,{timeout:6000},t).catch(async()=>assert.equal(await numeros(),t));
  const caber=async()=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'cabe na largura da tela');
  const barras=()=>page.$$eval('[data-barra]',bs=>bs.map(b=>+b.dataset.barra));

  await page.goto(`http://127.0.0.1:${port}/__relatorios`);await mostra('26 25 1 10 min');await caber();await foto('inicio');
  assert.deepEqual(await barras(),[0,0,0,1,0,1,24]);await espera('A rota inteligente economizou 7,5 km em 34,5 km de rotas planejadas.');
  await page.evaluate(()=>[...document.querySelectorAll('[data-barra]')].at(-2).click());await espera('1 atendimento, 0 concluídos, 1 não realizado.','[role="status"]');
  assert.deepEqual(await page.$$eval('tbody tr',ts=>ts.map(t=>[...t.children].map(c=>c.textContent).join(' '))),['Ana Lima 24 24 0 10 min','Marcos Reis 2 1 1 10 min']);await espera('Portaria fechada1','[aria-label="Motivos das ocorrências"]');

  await page.select('[aria-label="Motorista do histórico"]','m2');await mostra('2 1 1 10 min');await espera('12 km de rotas planejadas.');
  await page.select('[aria-label="Tipo do histórico"]','coleta');await mostra('1 1 0 10 min');await espera('Nenhum problema no período.');assert.equal(await page.evaluate(()=>document.body.textContent.includes('rotas planejadas')),false);
  await page.select('[aria-label="Tipo do histórico"]','');await page.select('[aria-label="Motorista do histórico"]','');
  await clicar('30 dias');await mostra('28 26 2 10 min');await espera('1 atendimento ficou aberto por mais de 3 horas e não entra no tempo médio.');assert.equal((await barras()).length,30);await caber();await foto('30-dias');

  await clicar('Ver cada atendimento');await espera('Cada atendimento (28)');assert.equal((await page.$$('[data-attendance-id]')).length,20);await clicar('Mostrar mais (8)');assert.equal((await page.$$('[data-attendance-id]')).length,28);await espera('ficou aberto mais de 3 h','[data-attendance-id="o1"]');
  await page.select('[aria-label="Resultado do histórico"]','falha');await espera('Cada atendimento (2)');await page.type('[aria-label="Buscar no histórico"]','V1');await espera('Cada atendimento (1)');await espera('Motivo: Portaria fechada','[data-attendance-id="v1"]');await caber();
  await clicar('Baixar planilha');await page.waitForFunction(()=>window.baixados.length===1);assert.equal(await page.evaluate(()=>window.baixados[0].split('\r\n').length),29);assert.match(await page.evaluate(()=>window.nomeArquivo),/^relatorio-\d{4}-\d\d-\d\d-a-/);

  // Datas: escolher um começo depois do fim não quebra; período sem nada avisa.
  await clicar('Escolher datas');await page.waitForSelector('input[type="date"]');await caber();
  const data=(n,dias)=>page.evaluate((n,dias)=>{const d=new Date();d.setDate(d.getDate()-dias);const v=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');const i=document.querySelectorAll('input[type="date"]')[n];Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,v);i.dispatchEvent(new Event('input',{bubbles:true}));},n,dias);
  await data(0,410);await mostra('29 27 2 10 min');assert.ok((await barras()).length<=15);await caber();
  await data(1,405);await espera('Nenhum atendimento neste período.');await data(0,0);await mostra('24 24 0 10 min');assert.equal((await barras()).length,1);

  // Sem os km o relatório continua; sem o histórico avisa e se recupera.
  await page.evaluate(()=>{window.banco.falhar='rotas_planejadas';});await clicar('7 dias');await mostra('26 25 1 10 min');assert.equal(await page.evaluate(()=>document.body.textContent.includes('rotas planejadas')),false);
  await page.evaluate(()=>{window.banco.falhar='historico_atendimentos';});await clicar('30 dias');await espera('Não foi possível consultar o histórico');assert.equal(await numeros(),'– – – –');
  await page.evaluate(()=>{window.banco.falhar='';});await clicar('Tentar novamente');await mostra('28 26 2 10 min');
  assert.deepEqual(errors,[]);await page.close();
  console.log(`PASS (${tela.nome}): números, gráfico, motoristas, motivos, km, filtros, datas, planilha e falhas`);
 }
} finally {await browser?.close();await server.close();}
