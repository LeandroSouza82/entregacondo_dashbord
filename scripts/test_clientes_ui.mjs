import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import {createServer} from 'vite';
import ts from 'typescript';

const id='\0virtual:clientes-harness';
const harness=`
import '/src/index.css';
import React,{useState} from 'react';import {createRoot} from 'react-dom/client';
import {DashboardLayout} from '/src/components/layout/DashboardLayout.tsx';
import {ClientsView} from '/src/components/clientes/ClientsView.tsx';
window.clip='';Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async t=>{window.clip=t;}}});
localStorage.clear();
function App(){const [tab,setTab]=useState('condos');return <DashboardLayout activeTab={tab} onTabChange={setTab}>{tab==='condos'?<ClientsView/>:<h1 id="tela">{tab}</h1>}</DashboardLayout>;}
createRoot(document.getElementById('root')).render(<App/>);
`;
// Banco de mentira com as mesmas regras do verdadeiro: um problema só se resolve uma vez.
const fakeSupabase=`
export const isSupabaseConfigured=true;
const empresa='11111111-1111-1111-1111-111111111111';
const c=(id,nome,extra={})=>({id,nome_identificador:nome,endereco_completo:'Rua '+nome+', 10',whatsapp_cliente:null,observacoes_acesso:null,destinatario_padrao:null,latitude:-27.6,longitude:-48.6,tempo_medio_minutos:21.9,...extra});
const banco=window.banco={calls:[],falhar:'',semLimpeza:true,clientes_enderecos:[c('1','Vogue Residence',{whatsapp_cliente:'5548988887777',observacoes_acesso:'Interfonar antes'}),c('2','Atlântico'),c('3','Sem Endereço',{endereco_completo:null,latitude:null,longitude:null}),...Array.from({length:22},(_,i)=>c('b'+i,'Bloco '+(i+1)))]};
const q=table=>{const f=[];const o={};for(const m of ['select','order','range','limit','or','ilike','not','neq','is'])o[m]=()=>o;
 for(const [m,t] of [['eq',(a,b)=>a===b],['gte',(a,b)=>a>=b],['lt',(a,b)=>a<b],['in',(a,b)=>b.includes(a)]])o[m]=(c,v)=>{if(c!=='empresa_id')f.push(r=>t(r[c],v));return o;};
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
 name:'clientes-harness',enforce:'pre',
 resolveId(x){if(x==='virtual:clientes-harness')return id;},
 load(x){const p=x.replaceAll('\\','/');if(p.endsWith('/src/components/routing/PlacesAutocompleteInput.tsx'))return 'import React from "react";export function PlacesAutocompleteInput({value,onChange,onAddressSelect}){return React.createElement("span",null,React.createElement("input",{"aria-label":"Endereço",value,onChange:e=>onChange(e.target.value)}),React.createElement("button",{type:"button",onClick:()=>onAddressSelect({enderecoCompleto:"Av. Central, 50, Palhoça",coordenadas:{lat:-27.7,lng:-48.7}})},"Sugestão"));}';if(p.endsWith('/src/features/routes/services/routeOptimization.ts'))return 'export const geocodificarEndereco=async e=>e.includes("Inexistente")?null:{coordenadas:{lat:-27.5,lng:-48.5}};';if(p.endsWith('/src/lib/supabase.ts'))return fakeSupabase;if(x===id)return ts.transpileModule(harness,{compilerOptions:{jsx:4,module:99,target:9}}).outputText;},
 configureServer(s){s.middlewares.use('/__clientes',async(_req,res)=>{res.setHeader('Content-Type','text/html');res.end(await s.transformIndexHtml('/__clientes','<html><head><meta name="viewport" content="width=device-width,initial-scale=1"/></head><body><div id="root"></div><script type="module" src="/@id/__x00__virtual:clientes-harness"></script></body></html>'));});},
}]});
let browser;
try {
 await server.listen();const port=server.httpServer.address().port;
 browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',headless:true});
 for (const tela of [{nome:'computador',width:1440,height:960},{nome:'celular',width:390,height:844}]) {
  const page=await browser.newPage();await page.setViewport(tela);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const foto=async(sufixo)=>{if(process.env.SCREENSHOT_DIR)await page.screenshot({path:`${process.env.SCREENSHOT_DIR}/clientes-${tela.nome}-${sufixo}.png`,fullPage:tela.nome==='computador'});};
  const clicar=(texto,raiz='main')=>page.evaluate((texto,raiz)=>{const b=[...document.querySelectorAll(raiz+' button')].find(b=>b.textContent.trim().startsWith(texto)&&b.offsetParent!==null);if(!b)throw Error('Botão ausente: '+texto);if(b.disabled)throw Error('Botão apagado: '+texto);b.click();},texto,raiz);
  const linha=n=>`[data-cliente="${n}"]`;
  const espera=(texto,raiz='main')=>page.waitForFunction((t,r)=>document.querySelector(r)?.textContent.includes(t),{timeout:6000},texto,raiz);
  const chamadas=nome=>page.evaluate(n=>window.banco.calls.filter(c=>c.name===n).map(c=>c.p),nome);
  const escrever=async(sel,texto)=>{await page.$eval(sel,i=>{i.focus();i.select();});await page.keyboard.press('Backspace');if(texto)await page.type(sel,texto);};
  const caber=async()=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'cabe na largura da tela');
  const nomes=()=>page.$$eval('[data-cliente] strong',ns=>ns.map(n=>n.textContent));

  await page.goto(`http://127.0.0.1:${port}/__clientes`);await espera('Atlântico');await caber();await foto('inicio');
  assert.deepEqual((await nomes()).slice(0,4),['Atlântico','Bloco 1','Bloco 2','Bloco 3']);assert.equal((await nomes()).length,20);await clicar('Mostrar mais (5)');assert.equal((await nomes()).length,25);
  await espera('(48) 98888-7777',linha('1'));await espera('Interfonar antes',linha('1'));
  await clicar('Copiar endereço',linha('1'));await espera('Endereço copiado.');assert.equal(await page.evaluate(()=>window.clip),'Rua Vogue Residence, 10');
  assert.equal(await page.$eval('[aria-label="Copiar endereço de Sem Endereço"]',b=>b.disabled),true);

  // Busca sem acento e por número.
  await page.type('[aria-label="Buscar cliente"]','atlantico');assert.deepEqual(await nomes(),['Atlântico']);
  await escrever('[aria-label="Buscar cliente"]','98888-7777');assert.deepEqual(await nomes(),['Vogue Residence']);
  await escrever('[aria-label="Buscar cliente"]','xyz');await espera('Nenhum cliente encontrado.');await escrever('[aria-label="Buscar cliente"]','');

  // Adicionar celular já cai no campo certo; número errado avisa; o resto do cadastro não muda.
  await clicar('Adicionar celular',linha('2'));assert.equal(await page.evaluate(()=>document.activeElement.type),'tel');await caber();await foto('editar');
  await page.type(linha('2')+' input[type="tel"]','4899');await clicar('Salvar cliente',linha('2'));await page.waitForSelector(linha('2')+' [role="alert"]');
  await escrever(linha('2')+' input[type="tel"]','48977776666');await clicar('Salvar cliente',linha('2'));await espera('Atlântico foi atualizado.');await espera('(48) 97777-6666',linha('2'));
  const d=(await chamadas('salvar_cliente_endereco'))[0].p_dados;assert.deepEqual([d.id,d.whatsapp_cliente,d.endereco_completo,d.latitude,d.tempo_medio_minutos],['2','5548977776666','Rua Atlântico, 10',-27.6,22]);

  // Endereço trocado leva o ponto novo do mapa; endereço que não existe não é salvo.
  await clicar('Editar',linha('2'));await escrever(linha('2')+' [aria-label="Endereço"]','Rua Inexistente, 1');await clicar('Salvar cliente',linha('2'));await espera('Não foi possível localizar este endereço',linha('2'));
  await clicar('Sugestão',linha('2'));await clicar('Salvar cliente',linha('2'));await espera('Av. Central, 50, Palhoça',linha('2'));assert.equal((await chamadas('salvar_cliente_endereco')).at(-1).p_dados.latitude,-27.7);

  // Apagar a observação: avisa se o banco ainda não permite; depois apaga.
  const obs=linha('1')+' input[placeholder^="Ex.: portaria"]';
  await clicar('Mostrar mais');
  await clicar('Editar',linha('1'));await escrever(obs,'');await clicar('Salvar cliente',linha('1'));await espera('a observação antiga não pôde ser apagada');await espera('Interfonar antes',linha('1'));
  await page.evaluate(()=>{window.banco.semLimpeza=false;});await clicar('Editar',linha('1'));await escrever(obs,'');await clicar('Salvar cliente',linha('1'));await espera('Vogue Residence foi atualizado.');assert.equal(await page.$eval(linha('1'),l=>l.textContent.includes('Interfonar')),false);

  // Novo: vazio avisa, repetido é recusado, falha não perde o que foi digitado.
  const form='form[aria-label="Novo cliente"]';
  await clicar('Novo cliente');await clicar('Salvar cliente',form);await espera('Preencha o nome e o endereço.');
  await page.type(form+' input','bloco 1');await page.type(form+' [aria-label="Endereço"]','rua bloco 1, 10');await clicar('Salvar cliente',form);await espera('já está salvo');
  await escrever(form+' input','Âncora');await page.evaluate(()=>{window.banco.falhar='salvar';});await clicar('Salvar cliente',form);await espera('Não foi possível salvar');assert.equal(await page.$eval(form+' input',i=>i.value),'Âncora');
  await page.evaluate(()=>{window.banco.falhar='';});await clicar('Salvar cliente',form);await espera('Âncora foi salvo.');assert.equal((await nomes())[0],'Âncora');assert.equal((await chamadas('salvar_cliente_endereco')).at(-1).p_dados.id,undefined);
  assert.deepEqual(errors,[]);await page.close();
  console.log(`PASS (${tela.nome}): lista, busca, copiar, celular, endereço, observação, cliente novo e falhas`);
 }
} finally {await browser?.close();await server.close();}
