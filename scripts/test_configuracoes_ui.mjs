import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import {createServer} from 'vite';
import ts from 'typescript';

const id='\0virtual:config-harness';
const harness=`
import '/src/index.css';
import React,{useState} from 'react';import {createRoot} from 'react-dom/client';
import {DashboardLayout} from '/src/components/layout/DashboardLayout.tsx';
import {SettingsView} from '/src/components/configuracoes/SettingsView.tsx';import {DeliveriesView} from '/src/components/deliveries/DeliveriesView.tsx';
window.clip='';Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async t=>{window.clip=t;}}});
localStorage.clear();
function App(){const [tab,setTab]=useState('settings');return <DashboardLayout activeTab={tab} onTabChange={setTab}>{tab==='settings'?<SettingsView/>:tab==='deliveries'?<DeliveriesView onAbrirNovaRota={()=>{}}/>:<h1 id="tela">{tab}</h1>}</DashboardLayout>;}
createRoot(document.getElementById('root')).render(<App/>);
`;
// Banco de mentira com as mesmas regras do verdadeiro: um problema só se resolve uma vez.
const fakeSupabase=`
export const isSupabaseConfigured=true;export const supabaseUrl='https://test.supabase.co';
const empresa='11111111-1111-1111-1111-111111111111';
const agora=new Date();agora.setHours(9,0,0,0);
const banco=window.banco={calls:[],falhar:'',semColuna:false,legado:true,saiu:false,empresa:{id:empresa,nome:'Essenza Teste',ponto_partida_endereco:'Rua Oriente, 14, Palhoça',ponto_partida_lat:-27.62,ponto_partida_lng:-48.67,mensagem_problema:null},
 entregas:[{id:'1',codigo_rastreio:'EC-1',cliente_endereco_id:'c1',rota_id:null,ordem_na_rota:null,destinatario_nome:'Porto Belo',destinatario_telefone:'5548988887777',unidade_apartamento:null,status:'tentativa_falha',tipo_tarefa:'entrega',descricao_outro:null,prioridade:'normal',observacoes_gestor:null,motorista_id:null,janela_inicio:null,janela_fim:null,data_hora_entrega:null,created_at:agora.toISOString(),clientes_enderecos:null}]};
const q=table=>{const o={};let campos='';for(const m of ['order','range','limit','or','ilike','not','neq','is','eq','gte','lt','in','abortSignal'])o[m]=()=>o;o.select=c=>{campos=c||'';return o;};
 o.update=v=>{banco.calls.push({name:'update',p:v});return o;};
 o.maybeSingle=o.single=()=>Promise.resolve(banco.semColuna&&campos.includes('mensagem_problema')?{data:null,error:{code:'42703',message:'coluna'}}:{data:structuredClone(banco.empresa),error:null});
 o.then=(ok,bad)=>Promise.resolve({data:structuredClone(banco[table]||[]),error:null}).then(ok,bad);return o;};
const canal={on(){return canal;},subscribe(){return canal;},unsubscribe(){}};
export const supabase={auth:{getSession:async()=>({data:{session:{access_token:'t',user:{id:'u1'}}}}),getUser:async()=>({data:{user:{id:'u1',email:'g@example.com',user_metadata:{name:'Gestor'}}}}),signOut:async()=>{banco.saiu=true;return {};},onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},
 channel:()=>canal,removeChannel:async()=>{},from:q,
 rpc:async(name,p)=>{banco.calls.push({name,p});
  if(name==='obter_meu_status_acesso')return {data:{empresa_id:empresa,status:'aprovado',papel:'gestor'},error:null};
  if(name===banco.falhar)return {data:null,error:{message:'interno'}};
  if(name==='configurar_nome_empresa'){banco.empresa.nome=p.p_nome;return {data:{sucesso:true},error:null};}
  if(name==='configurar_ponto_partida_empresa'){Object.assign(banco.empresa,{ponto_partida_endereco:p.p_endereco,ponto_partida_lat:p.p_lat,ponto_partida_lng:p.p_lng});return {data:{sucesso:true},error:null};}
  if(name==='configurar_mensagem_problema'){if(banco.semColuna)return {data:null,error:{code:'PGRST202'}};if(p.p_texto&&p.p_texto.trim().length<10)return {data:{sucesso:false,mensagem:'A mensagem precisa ter entre 10 e 600 letras.'},error:null};banco.empresa.mensagem_problema=p.p_texto.trim()||null;return {data:{sucesso:true},error:null};}
  if(name==='obter_minha_assinatura')return {data:banco.legado?{legado:true,operacional:true}:{legado:false,operacional:true,estado:'teste',dias_restantes:12,atendimentos_mes:214,limite_atendimentos:1000,servidor_em:new Date().toISOString(),teste_fim:new Date(Date.now()+12*864e5).toISOString()},error:null};
  return {data:null,error:null};}};
`;
const server=await createServer({server:{host:'127.0.0.1',port:0},plugins:[{
 name:'config-harness',enforce:'pre',
 resolveId(x){if(x==='virtual:config-harness')return id;},
 load(x){const p=x.replaceAll('\\','/');if(p.endsWith('/src/components/routing/PlacesAutocompleteInput.tsx'))return 'import React from "react";export function PlacesAutocompleteInput({value,onChange,onAddressSelect}){return React.createElement("span",null,React.createElement("input",{"aria-label":"Endereço",value,onChange:e=>onChange(e.target.value)}),React.createElement("button",{type:"button",onClick:()=>onAddressSelect({enderecoCompleto:"Av. Central, 50, Palhoça",coordenadas:{lat:-27.7,lng:-48.7}})},"Sugestão"));}';if(p.endsWith('/src/features/routes/services/routeOptimization.ts'))return 'export const salvarPontoPartidaPadrao=p=>{window.sedeLocal=p;};export const geocodificarEndereco=async e=>e.includes("Inexistente")?null:{coordenadas:{lat:-27.5,lng:-48.5}};';if(p.endsWith('/src/lib/supabase.ts'))return fakeSupabase;if(x===id)return ts.transpileModule(harness,{compilerOptions:{jsx:4,module:99,target:9}}).outputText;},
 configureServer(s){s.middlewares.use('/__config',async(_req,res)=>{res.setHeader('Content-Type','text/html');res.end(await s.transformIndexHtml('/__config','<html><head><meta name="viewport" content="width=device-width,initial-scale=1"/></head><body><div id="root"></div><script type="module" src="/@id/__x00__virtual:config-harness"></script></body></html>'));});},
}]});
let browser;
try {
 await server.listen();const port=server.httpServer.address().port;
 browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',headless:true});
 for (const tela of [{nome:'computador',width:1440,height:960},{nome:'celular',width:390,height:844}]) {
  const page=await browser.newPage();await page.setViewport(tela);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const foto=async(sufixo)=>{if(process.env.SCREENSHOT_DIR)await page.screenshot({path:`${process.env.SCREENSHOT_DIR}/configuracoes-${tela.nome}-${sufixo}.png`,fullPage:tela.nome==='computador'});};
  const clicar=(texto,raiz='main')=>page.evaluate((texto,raiz)=>{const b=[...document.querySelectorAll(raiz+' button')].find(b=>b.textContent.trim().startsWith(texto)&&b.offsetParent!==null);if(!b)throw Error('Botão ausente: '+texto);if(b.disabled)throw Error('Botão apagado: '+texto);b.click();},texto,raiz);
  const espera=(texto,raiz='main')=>page.waitForFunction((t,r)=>document.querySelector(r)?.textContent.includes(t),{timeout:6000},texto,raiz);
  const cartao=n=>`form[aria-label="${n}"]`,EMP=cartao('Empresa'),SAIDA=cartao('Local de saída'),MSG=cartao('Mensagem quando ninguém recebe');
  const valor=sel=>page.$eval(sel,i=>i.value);
  const escrever=async(sel,texto)=>{await page.$eval(sel,i=>{i.focus();i.select();});await page.keyboard.press('Backspace');if(texto)await page.type(sel,texto);};
  const caber=async()=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'cabe na largura da tela');
  const chamadas=nome=>page.evaluate(n=>window.banco.calls.filter(c=>c.name===n).map(c=>c.p),nome);
  const menu=tela.nome==='celular'?'nav[aria-label="Menu do celular"]':'aside';
  const PADRAO=n=>`Olá! Aqui é da ${n}. Nosso motorista esteve no local, mas não conseguiu concluir a entrega. Qual é o melhor horário para uma nova tentativa?`;

  await page.goto(`http://127.0.0.1:${port}/__config`);await page.waitForFunction(()=>document.querySelector('[aria-label="Endereço"]')?.value.startsWith('Rua Oriente')&&document.querySelector('textarea')?.value.includes('Essenza Teste'));
  await espera('Sua empresa não tem cobrança de plano no momento.');await caber();await foto('inicio');if(process.env.SCREENSHOT_DIR)await page.screenshot({path:`${process.env.SCREENSHOT_DIR}/configuracoes-${tela.nome}-inteira.png`,fullPage:true});

  // Nome: a mensagem padrão acompanha; falha não finge que salvou.
  await page.evaluate(()=>{window.banco.falhar='configurar_nome_empresa';});await escrever(EMP+' input','Gaia');await clicar('Salvar',EMP);await page.waitForSelector(EMP+' [role="alert"]');assert.equal(await valor('textarea'),PADRAO('Essenza Teste'));
  await page.evaluate(()=>{window.banco.falhar='';});await clicar('Salvar',EMP);await espera('Salvo.',EMP);await page.waitForFunction(()=>document.querySelector('textarea').value.includes('Aqui é da Gaia.'));
  await page.type(EMP+' input','x');assert.equal(await page.$(EMP+' [role="status"]'),null,'editar apaga o Salvo');

  // Local de saída: endereço sem ponto no mapa não é salvo; a sugestão leva as coordenadas.
  await escrever(SAIDA+' [aria-label="Endereço"]','Rua Inexistente, 1');await clicar('Salvar',SAIDA);await espera('Não foi possível localizar',SAIDA);assert.equal((await chamadas('configurar_ponto_partida_empresa')).length,0);
  await clicar('Sugestão',SAIDA);await clicar('Salvar',SAIDA);await espera('Salvo.',SAIDA);const sede=(await chamadas('configurar_ponto_partida_empresa'))[0];assert.deepEqual([sede.p_endereco,sede.p_lat,sede.p_lng],['Av. Central, 50, Palhoça',-27.7,-48.7]);assert.equal(await page.evaluate(()=>window.sedeLocal.lat),-27.7);assert.deepEqual((await chamadas('update'))[0],{cidade:'Palhoça'});

  // Mensagem: a escrita aqui é a que abre no WhatsApp da tela Entregas.
  const texto='Oi, somos da Gaia & Cia! Podemos voltar às 15h?';
  await escrever('textarea','curta');await clicar('Salvar',MSG);await espera('entre 10 e 600 letras',MSG);await escrever('textarea',texto);await clicar('Salvar',MSG);await espera('Salvo.',MSG);
  await clicar('Entregas',menu);await page.waitForSelector('[data-entrega="1"]');await clicar('Porto Belo','[data-entrega="1"]');
  await page.waitForFunction(t=>{const a=document.querySelector('[data-entrega="1"] a');return a&&new URL(a.href).searchParams.get('text')===t;},{timeout:6000},texto);
  const abrirConfig=async()=>{if(tela.nome==='celular')await clicar('Mais',menu);await clicar('Configurações',menu);await page.waitForFunction(()=>document.querySelector('textarea')?.value.length>5);};
  await abrirConfig();assert.equal(await valor('textarea'),texto);await clicar('Usar o texto padrão',MSG);assert.equal(await valor('textarea'),PADRAO('Gaia'));await clicar('Salvar',MSG);await espera('Salvo.',MSG);assert.equal(await page.evaluate(()=>window.banco.empresa.mensagem_problema),null);

  // Banco sem a atualização: a tela abre no texto padrão e avisa ao salvar. Empresa em teste: plano só aparece aqui, uma vez.
  await page.evaluate(()=>{window.banco.semColuna=true;window.banco.legado=false;});await clicar('Entregas',menu);await espera('Teste grátis: 12 dias restantes','[aria-label="Assinatura da empresa"]');await abrirConfig();await escrever('textarea',texto);await clicar('Salvar',MSG);await espera('Esta função ainda não foi ligada',MSG);
  await espera('214 de 1000 atendimentos','[aria-label="Assinatura da empresa"]');assert.equal((await page.$$('[aria-label="Assinatura da empresa"]')).length,1);await caber();
  assert.deepEqual(errors,[]);await page.close();
  console.log(`PASS (${tela.nome}): nome, local de saída, mensagem até o WhatsApp, plano e falhas`);
 }
} finally {await browser?.close();await server.close();}
