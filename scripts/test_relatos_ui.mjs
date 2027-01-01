import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import puppeteer from 'puppeteer-core';
import {createServer} from 'vite';
import ts from 'typescript';
const id='\0virtual:relatos-harness';
const harness=`import '/src/index.css';import React from 'react';import {createRoot} from 'react-dom/client';import {App} from '/src/App.tsx';localStorage.clear();createRoot(document.getElementById('root')).render(<App/>);`;
const fake=`export const isSupabaseConfigured=true;export const supabaseUrl='https://x.test';export const supabaseAnonKey='k';const empresa='11111111-1111-1111-1111-111111111111',u='22222222-2222-2222-2222-222222222222';
const b=window.banco={calls:[],uploads:[],falharEnvio:0,falharRelato:0,suporte:location.search.includes('suporte'),meus:[],alertas:[{id:'a1',motivo:'placa',detalhe:'ABC1D23',verificado:false,criado_em:'2026-12-31T17:00:00Z',empresa:'Entregas Novas',email:'novo@example.test',celular:'48988887777',teste_fim:'2027-01-30T17:00:00Z',anterior:'Entregas Antigas',anterior_email:'antigo@example.test',anterior_teste_fim:'2026-12-20T17:00:00Z'}],relatos:[{id:'r1',numero:41,assunto:'pagamento',descricao:'O sistema não permite essa transação.',imagens:['a.jpg'],contexto:{tela:'settings',navegador:'Chrome Android',tamanho_da_tela:'390 x 844',site:'dashboard.entregacondo.com.br',estranho:'<b>x</b>'},status:'novo',resposta:null,criado_em:'2026-12-31T17:00:00Z',empresa:'Condomínio Azul',autor:'Maria',email:'maria@example.test',celular:'48999999999'}]};
const session={access_token:'t',user:{id:u,email:'g@example.test',user_metadata:{name:'Gestor'}}};
const q=()=>{const o={};for(const m of ['select','order','range','limit','or','ilike','not','neq','is','eq','gte','lt','in','abortSignal'])o[m]=()=>o;o.single=o.maybeSingle=async()=>({data:{id:empresa,nome:'Essenza Teste'},error:null});o.then=(ok,bad)=>Promise.resolve({data:[],count:0,error:null}).then(ok,bad);return o;};
const canal={on(){return canal;},subscribe(){return canal;},unsubscribe(){}};
export const supabase={auth:{getSession:async()=>({data:{session}}),getUser:async()=>({data:{user:session.user}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signOut:async()=>({})},channel:()=>canal,removeChannel:async()=>{},from:q,functions:{invoke:async()=>({error:{message:'x'}})},
storage:{from:balde=>({upload:async(caminho,blob,op)=>{if(b.falharEnvio-->0)return {error:{message:'rede'}};const t=await blob.arrayBuffer();b.uploads.push({balde,caminho,tipo:blob.type,op,tamanho:t.byteLength});const i=await createImageBitmap(blob);b.uploads.at(-1).lado=Math.max(i.width,i.height);return {data:{path:caminho},error:null};},createSignedUrl:async c=>{b.calls.push({name:'assinada',p:c});return {data:{signedUrl:'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'},error:null};}})},
rpc:async(name,p)=>{b.calls.push({name,p});const ok=data=>({data,error:null});
if(name==='obter_meu_status_acesso')return ok({empresa_id:empresa,status:'aprovado',papel:'gestor'});
if(name==='obter_minha_assinatura')return ok({legado:false,operacional:false,estado:'expirada',dias_restantes:0,pix_liberado:true,forma:null,servidor_em:'2026-12-31T15:00:00Z',teste_fim:'2026-12-01T12:00:00Z'});
if(name==='alertas_teste_novos')return ok(b.suporte?b.alertas.filter(a=>!a.verificado).length:null);
if(name==='listar_alertas_teste')return ok(b.alertas.filter(a=>a.verificado===p.p_verificados));
if(name==='verificar_alerta_teste'){b.alertas.find(a=>a.id===p.p_id).verificado=p.p_verificado;return ok(true);}
if(name==='relatos_novos')return ok(b.suporte?b.relatos.filter(r=>r.status==='novo').length:null);
if(name==='meus_relatos')return ok(b.meus);
if(name==='registrar_relato'){if(b.falharRelato-->0)return {data:null,error:{code:'22023',message:'Você atingiu o limite de relatos de hoje.'}};b.meus.unshift({id:'m1',numero:42,assunto:p.p_assunto,descricao:p.p_descricao,status:'novo',resposta:null,imagens:p.p_imagens.length,criado_em:'2026-12-31T18:00:00Z'});return ok({sucesso:true,numero:42});}
if(name==='listar_relatos_suporte')return b.suporte?ok(b.relatos.filter(r=>(r.status==='resolvido')===p.p_resolvidos)):{data:null,error:{code:'42501',message:'x'}};
if(name==='atualizar_relato'){const r=b.relatos.find(r=>r.id===p.p_id);r.status=p.p_status;r.resposta=p.p_resposta||null;return ok(true);}
return ok(null);}};`;
const server=await createServer({server:{host:'127.0.0.1',port:0},plugins:[{name:'relatos',enforce:'pre',resolveId(x){if(x==='virtual:relatos-harness')return id;},
 load(x){const p=x.replaceAll('\\','/');if(p.endsWith('/src/lib/supabase.ts'))return fake;if(x===id)return ts.transpileModule(harness,{compilerOptions:{jsx:4,module:99,target:9}}).outputText;},
 configureServer(s){s.middlewares.use('/__relatos',async(_q,res)=>{res.setHeader('Content-Type','text/html');res.end(await s.transformIndexHtml('/__relatos','<html><head><meta name="viewport" content="width=device-width,initial-scale=1"/></head><body><div id="root"></div><script type="module" src="/@id/__x00__virtual:relatos-harness"></script></body></html>'));});}}]});
let browser;
try{
 await server.listen();const base='http://127.0.0.1:'+server.httpServer.address().port+'/__relatos';
 browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 // Captura grande, para provar que é reduzida, e um arquivo que não é imagem.
 const gerador=await browser.newPage();const png=await gerador.evaluate(()=>{const c=document.createElement('canvas');c.width=1440;c.height=3200;const x=c.getContext('2d');x.fillStyle='#fde047';x.fillRect(0,0,1440,3200);x.fillStyle='#111';x.font='80px sans-serif';x.fillText('Erro no pagamento',100,300);return c.toDataURL('image/png').split(',')[1];});await gerador.close();
 writeFileSync('/tmp/print.png',Buffer.from(png,'base64'));writeFileSync('/tmp/nota.png','isto não é imagem');
 for(const tela of [{nome:'computador',width:1280,height:900},{nome:'celular',width:390,height:844}]){
  const page=await browser.newPage();await page.setViewport(tela);const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const foto=async n=>{if(process.env.SCREENSHOT_DIR)await page.screenshot({path:`${process.env.SCREENSHOT_DIR}/relatos-${tela.nome}-${n}.png`,fullPage:true});};
  const clicar=t=>page.evaluate(t=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.trim().startsWith(t)&&b.offsetParent!==null);if(!b)throw Error('Botão ausente: '+t);b.click();},t);
  const espera=t=>page.waitForFunction(t=>document.body.innerText.includes(t),{timeout:6000},t);
  const chamadas=n=>page.evaluate(n=>window.banco.calls.filter(c=>c.name===n).map(c=>c.p),n);
  // Do aviso de pagamento direto para o relato, já com o assunto.
  await page.goto(base);await espera('Seu teste grátis terminou');await clicar('Relatar problema no pagamento');await page.waitForSelector('form[aria-label="Relatar problema"]');
  assert.equal(await page.$eval('select',s=>s.value),'pagamento');await espera('Você ainda não enviou nenhum relato.');assert.equal(await page.evaluate(()=>document.body.innerText.includes('Relatos recebidos')),false,'cliente não vê a caixa de entrada');
  await clicar('Enviar relato');await espera('Descreva o problema com mais detalhes.');
  const [seletor]=await Promise.all([page.waitForFileChooser(),page.evaluate(()=>document.querySelector('input[type="file"]').click())]);await seletor.accept(['/tmp/print.png','/tmp/nota.png']);
  await espera('não é uma imagem compatível');assert.equal(await page.$$eval('form img',i=>i.length),1);
  await page.type('textarea','Tentei pagar com cartão e apareceu: o sistema não permite essa transação.');await foto('formulario');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'cabe na tela');
  // Falha no envio mantém tudo; na segunda vez a imagem já enviada não vai de novo.
  await page.evaluate(()=>{window.banco.falharEnvio=1;window.banco.falharRelato=1;});await clicar('Enviar relato');await espera('Não foi possível enviar as imagens');assert.equal((await chamadas('registrar_relato')).length,0);
  await clicar('Enviar relato');await espera('Você atingiu o limite de relatos de hoje.');await clicar('Enviar relato');await espera('Protocolo nº 42');
  const envios=await page.evaluate(()=>window.banco.uploads);assert.equal(envios.length,1);assert.equal(envios[0].balde,'relatos-imagens');assert.equal(envios[0].tipo,'image/jpeg');assert.equal(envios[0].lado,1600);assert.match(envios[0].caminho,/^11111111-1111-1111-1111-111111111111\/22222222-2222-2222-2222-222222222222\/[0-9a-f-]{36}\.jpg$/);
  const [,p]=await chamadas('registrar_relato');assert.deepEqual([p.p_assunto,p.p_imagens,p.p_contexto.tela],['pagamento',[envios[0].caminho],'overview']);await espera('nº 42 · Pagamento ou plano');assert.equal(await page.$eval('a[href^="mailto:"]',a=>a.href),'mailto:suporte@entregacondo.com.br');await foto('enviado');
  // Suporte: contador no menu, imagem, resposta e resolução.
  await page.goto(base+'?suporte');await page.waitForFunction(()=>document.querySelector('nav [aria-label*="1 relato novo"]'));
  if(tela.nome==='celular')await clicar('Mais');await page.evaluate(()=>[...document.querySelectorAll('nav button')].find(b=>b.textContent.startsWith('Relatar problema')).click());await espera('Condomínio Azul');await espera('Relatos recebidos (1)');assert.equal(await page.evaluate(()=>document.body.innerHTML.includes('<b>x</b>')),false);
  assert.match(await page.$eval('a[href*="wa.me"]',a=>decodeURIComponent(a.href)),/wa\.me\/5548999999999\?text=.*relato nº 41/);await foto('caixa');
  await clicar('Ver imagem 1');await page.waitForSelector('[role="dialog"] img');await page.click('[aria-label="Fechar"]');
  await page.type('[data-relato="41"] textarea','Pagamento liberado.');await clicar('Marcar como resolvido');await espera('Nenhum relato em aberto.');assert.deepEqual((await chamadas('atualizar_relato'))[0],{p_id:'r1',p_status:'resolvido',p_resposta:'Pagamento liberado.'});
  await page.waitForFunction(()=>document.querySelector('nav [aria-label*="1 alerta novo"]')&&!document.querySelector('nav [aria-label*="relato novo"]'));
  await clicar('Alertas do teste grátis (1)');await espera('ABC1D23');await espera('Entregas Antigas');assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);await foto('alertas');
  await clicar('Marcar como verificado');await espera('Nenhum alerta pendente.');await page.waitForFunction(()=>!document.querySelector('nav [aria-label*="novo"]'));await clicar('Relatos recebidos');await espera('Nenhum relato em aberto.');
  await page.waitForFunction(()=>!document.querySelector('nav [aria-label*="novo"]'));await clicar('Resolvidos');await espera('Reabrir');
  assert.deepEqual(errors,[]);await page.close();console.log(`PASS (${tela.nome}): relato com imagem, falhas, protocolo, caixa do suporte, resposta e contador`);
 }
}finally{await browser?.close();await server.close();}
