import assert from 'node:assert/strict';import fs from 'node:fs';
import puppeteer from 'puppeteer-core';import {createServer} from 'vite';import ts from 'typescript';
const moduleId='\0virtual:receipt-sharing-test';
const harness=`
import '/src/index.css';import React from 'react';import {createRoot} from 'react-dom/client';
import {App} from '/src/App.tsx';
window.printCalls=0;window.print=()=>{window.printCalls++;};
window.mode='valid';window.calls=[];window.signed=[];window.copied='';window.signFailure=false;window.copyFailure=false;
Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{if(window.copyFailure)throw Error('Clipboard unavailable');window.copied=text;}}});
localStorage.setItem('receipt_cache_da100000-0000-0000-0000-000000000001',JSON.stringify({entrega_id:'da100000-0000-0000-0000-000000000001',destinatario_nome:'POISONED CACHE',foto_url:'https://attacker.test/private.png'}));
createRoot(document.getElementById('root')).render(<App/>);
`;
const fake=`
export const supabaseUrl='https://test.supabase.co';export const isSupabaseConfigured=true;
const company='11111111-1111-1111-1111-111111111111',id='da100000-0000-0000-0000-000000000001';
const path=company+'/cccccccc-cccc-cccc-cccc-cccccccccccc/'+id+'/foto.jpg';
function signed(p){return supabaseUrl+'/storage/v1/object/sign/entregas-comprovantes/'+p+'?token=synthetic.signature';}
const receipt={entrega_id:id,empresa_id:company,registrado_por:'driver',recebedor_tipo:new URLSearchParams(location.search).has('failure')?'tentativa_falha':'porteiro',recebedor_nome:'Pessoa A',observacao:'Conteúdo teste',foto_path:path,assinatura_path:null,concluida_em:new Date().toISOString(),duracao_segundos:90,entregas:{destinatario_nome:'CLIENT A',motorista_id:'driver'}};
function query(value){const q={select(){return q;},eq(){return q;},gte(){return q;},lt(){return q;},order(){return q;},range(){return q;},then(ok,bad){return Promise.resolve(value).then(ok,bad);}};return q;}
function abortable(p){return Object.assign(p,{abortSignal(){return p;}});}
export const supabase={auth:{getSession:async()=>({data:{session:{access_token:'synthetic-test-session',user:{id:'manager'}}}})},
from(table){window.calls.push({table});return query({data:table==='entrega_comprovantes'?[receipt]:[]});},
storage:{from(bucket){return{createSignedUrl:async(p,ttl)=>{window.signed.push({bucket,p,ttl});return window.signFailure?{error:{message:'denied'}}:{data:{signedUrl:signed(p)}};}};}},
rpc(name,args){window.calls.push({name,args});let value;
if(name==='sincronizar_meu_perfil')value={data:{}};
else if(name==='obter_meu_status_acesso')value={data:{empresa_id:company,papel:'gestor',status:'aprovado'}};
else if(name==='criar_compartilhamento_comprovante')value={data:{sucesso:true,expira_em:new Date(Date.now()+30*86400000).toISOString()}};
else if(name==='revogar_compartilhamento_comprovante')value={data:{sucesso:true}};
else if(name==='obter_comprovante_compartilhado'){
 if(window.mode==='network')value={error:{message:'network'}};
 else if(window.mode==='revoked')value={data:{sucesso:false}};
 else value={data:{sucesso:true,entrega_id:id,destinatario_nome:args.p_token==='b'.repeat(64)?'CLIENT B':'CLIENT A',empresa_nome:'Empresa teste',tipo_tarefa:window.mode==='collection'?'coleta':window.mode==='other'?'outros':'entrega',recebedor_tipo:window.mode.startsWith('failed')?'tentativa_falha':'porteiro',recebedor_nome:'Pessoa A',motivo_falha:window.mode==='failed'?'Portaria fechada <teste>':null,duracao_segundos:90,concluida_em:new Date().toISOString(),...(window.mode==='antigo'?{}:{chegada_em:new Date(Date.now()-90000).toISOString(),codigo_rastreio:'EC-777',motorista_nome:'Carlos',latitude:-27.6351,longitude:-48.6789}),endereco:'Rua Vereador Jacó, 3080 - Pedra Branca, Palhoça - SC',observacao:'Conteúdo entregue: Balancete 10/2026. Conferência do síndico.',foto_url:window.mode==='foreign'?signed(path).replace('test.supabase.co','attacker.test'):window.mode==='broken-print'?signed(path).replace('synthetic.signature','broken.signature'):signed(path),assinatura_url:window.mode==='print-both'?signed(path.replace('foto.jpg','assinatura.png')):null,expira_em:new Date(Date.now()+(window.mode==='short'?500:30*86400000)).toISOString(),servidor_em:new Date().toISOString()}};
 if(window.mode==='slow')return abortable(new Promise(resolve=>{window.resolveOld=()=>resolve(value);}));
}else value={data:[]};return abortable(Promise.resolve(value));}};
`;
const server=await createServer({server:{host:'127.0.0.1',port:0},plugins:[{name:'receipt-sharing-test',enforce:'pre',resolveId(id){if(id==='virtual:receipt-sharing-test')return moduleId;},load(id){if(id.replaceAll('\\','/').endsWith('/src/lib/supabase.ts'))return fake;if(id===moduleId)return ts.transpileModule(harness,{compilerOptions:{jsx:4,module:99,target:9}}).outputText;},configureServer(s){s.middlewares.use('/__receipt_test',async(_req,res)=>{res.setHeader('Content-Type','text/html');res.end(await s.transformIndexHtml('/__receipt_test','<html><head><meta name="viewport" content="width=device-width,initial-scale=1"/></head><body><div id="root"></div><script type="module" src="/@id/__x00__virtual:receipt-sharing-test"></script></body></html>'));});}}]});
let browser;
try{
 await server.listen();const port=server.httpServer.address().port;
 browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 const page=await browser.newPage();await page.setViewport({width:390,height:844});
 const syntheticImage=Buffer.from(await page.evaluate(()=>{
   const canvas=document.createElement('canvas');canvas.width=600;canvas.height=240;
   const ctx=canvas.getContext('2d');ctx.fillStyle='#eef2f6';ctx.fillRect(0,0,600,240);ctx.fillStyle='#0f1b2d';ctx.font='24px Arial';ctx.fillText('Evidência fictícia para teste de PDF',40,100);ctx.fillText('Foto / assinatura do atendimento',40,145);
   return canvas.toDataURL('image/png').split(',')[1];
 }),'base64');
 const errors=[],imageRequests=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setRequestInterception(true);page.on('request',req=>{const u=new URL(req.url());if(u.hostname==='127.0.0.1'||u.protocol==='data:'||u.protocol==='blob:')return req.continue();imageRequests.push(req.url());return req.respond({status:u.searchParams.get('token')?.startsWith('broken')?404:200,contentType:'image/png',body:u.searchParams.get('token')?.startsWith('broken')?Buffer.from('image unavailable'):syntheticImage});});
 const token='a'.repeat(64),base='http://127.0.0.1:'+port+'/__receipt_test';
 const previewDir=process.env.RECEIPT_PREVIEW_DIR || 'docs/previews';fs.mkdirSync(previewDir,{recursive:true});
 let run=0;const open=async(fragment='')=>page.goto(base+(fragment.startsWith('?')?fragment.replace('?','?run='+(++run)+'&'):'?run='+(++run)+fragment));
 const refresh=()=>page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
 await open('#/comprovante/da100000-0000-0000-0000-000000000001');await page.waitForFunction(()=>document.body.textContent.includes('Link antigo ou inválido'));
 assert.equal(await page.evaluate(()=>window.calls.length),0);assert.equal(await page.evaluate(()=>document.body.textContent.includes('POISONED CACHE')),false);
 await open('#/comprovante/'+token);await page.waitForFunction(()=>document.body.textContent.includes('CLIENT A'));
 assert.equal(await page.evaluate(()=>window.signed.length),0);assert.equal(await page.evaluate(()=>window.calls.some(c=>c.table)),false);
 assert.equal(await page.$eval('meta[name="robots"]',e=>e.content),'noindex, nofollow, noarchive');assert.equal(await page.$eval('meta[name="referrer"]',e=>e.content),'no-referrer');
 assert.deepEqual(await page.evaluate(()=>window.calls.find(c=>c.name==='obter_comprovante_compartilhado').args),{p_token:token});
 await page.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Ampliar')).click());await page.waitForSelector('[role="dialog"]');
 await page.evaluate(()=>{window.mode='revoked';});await refresh();await page.waitForFunction(()=>document.body.textContent.includes('expirado ou revogado'));
 assert.equal(await page.$('[role="dialog"]'),null);assert.equal(await page.evaluate(()=>document.body.textContent.includes('CLIENT A')),false);
 console.log('PASS: legacy UUID/cache ignored; anonymous reader uses token RPC only; revocation clears receipt, image and zoom');
 await open('#/comprovante/'+token);await page.waitForFunction(()=>document.body.textContent.includes('CLIENT A'));
 await page.evaluate(()=>{window.mode='short';});await refresh();await page.waitForFunction(()=>document.body.textContent.includes('Este link expirou'));
 assert.equal(await page.$('img[src*="object/sign"]'),null);
 await open('#/comprovante/'+token);await page.waitForFunction(()=>document.body.textContent.includes('CLIENT A'));
 await page.evaluate(()=>{window.mode='network';});await refresh();await page.waitForFunction(()=>document.body.textContent.includes('Não foi possível atualizar'));
 assert.equal(await page.evaluate(()=>document.body.textContent.includes('CLIENT A')),false);
 console.log('PASS: local lifetime timer and network errors discard protected data');
 await open('#/comprovante/'+token);await page.waitForFunction(()=>document.body.textContent.includes('CLIENT A'));
 await page.evaluate(()=>{window.mode='slow';});await refresh();await page.waitForFunction(()=>typeof window.resolveOld==='function');
 await page.evaluate(()=>{window.mode='valid';location.hash='/comprovante/'+'b'.repeat(64);});await page.waitForFunction(()=>document.body.textContent.includes('CLIENT B'));
 await page.evaluate(()=>window.resolveOld());await page.waitForFunction(()=>document.body.textContent.includes('CLIENT B'));
 assert.equal(await page.evaluate(()=>document.body.textContent.includes('CLIENT A')),false);
 await page.evaluate(()=>{window.mode='foreign';});await refresh();await page.waitForFunction(()=>!document.querySelector('img[src*="object/sign"]'));
 assert.equal(imageRequests.some(u=>u.includes('attacker.test')),false);
 console.log('PASS: old asynchronous response cannot replace another token; foreign image origins are never requested');
 await open('#/comprovante/'+token);await page.waitForFunction(()=>document.body.textContent.includes('CLIENT A'));
 assert.equal(await page.evaluate(()=>document.body.textContent.includes('Entrega concluída')),true);
 assert.equal(await page.evaluate(()=>document.body.textContent.includes('Recebedor')),true);
 assert.equal(await page.evaluate(()=>document.body.textContent.includes('Motivo da falha')),false);
 assert.equal(await page.evaluate(()=>document.body.textContent.includes('horário de Brasília')),true);
 for(const t of ['Chegada ao local','EC-777','Carlos','Local da confirmação'])assert.equal(await page.evaluate(t=>document.body.innerText.includes(t),t),true,t);
 await page.evaluate(()=>{window.mode='print-both';});await refresh();await page.waitForFunction(()=>document.querySelectorAll('main button img').length===2); // foto E assinatura na tela
 await page.screenshot({path:previewDir+'/secure-receipt-mobile.png',fullPage:true});
 await page.evaluate(()=>{window.mode='antigo';});await refresh();await page.waitForFunction(()=>document.body.innerText.includes('CLIENT A')&&!document.body.innerText.includes('Chegada ao local')); // banco ainda sem a atualização
 assert.equal(await page.evaluate(()=>/undefined|null|NaN|Invalid/.test(document.body.innerText)),false);
 await page.evaluate(()=>{window.mode='failed';});await refresh();await page.waitForFunction(()=>document.body.textContent.includes('Portaria fechada <teste>'));
 const failureText=await page.evaluate(()=>document.body.textContent);
 assert.match(failureText,/Atendimento não realizado/);assert.match(failureText,/Registro de tentativa/);assert.match(failureText,/Horário da tentativa/);
 assert.equal(failureText.includes('Recebedor'),false);assert.equal(failureText.includes('Registrado'),false);assert.equal(failureText.includes('Entrega concluída'),false);
 assert.equal(await page.$('teste'),null);
 await page.screenshot({path:previewDir+'/failed-mobile.png',fullPage:true});
 await page.setViewport({width:320,height:844});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.screenshot({path:previewDir+'/failed-narrow.png',fullPage:true});
 await page.setViewport({width:1280,height:900});await page.screenshot({path:previewDir+'/failed-desktop.png',fullPage:true});
 await page.evaluate(()=>{window.mode='failed-without-reason';});await refresh();await page.waitForFunction(()=>document.body.textContent.includes('Motivo não informado no registro.'));
 await page.evaluate(()=>{window.mode='collection';});await refresh();await page.waitForFunction(()=>document.body.textContent.includes('Coleta concluída'));
 assert.equal(await page.evaluate(()=>document.body.textContent.includes('Entregue por')),true);
 assert.equal(await page.evaluate(()=>document.body.textContent.includes('Motivo da falha')),false);
 await page.evaluate(()=>{window.mode='other';});await refresh();await page.waitForFunction(()=>document.body.textContent.includes('Atendimento concluído'));
 console.log('PASS: delivery, collection and service outcomes, failure reason, missing legacy reason, escaped text, narrow layout and explicit expiry');
 assert.deepEqual(errors,[]);console.log('PASS: mobile layout, no browser exceptions and no messages actually sent');
 await page.evaluate(()=>{window.mode='print-both';});await refresh();await page.waitForFunction(()=>document.body.textContent.includes('Entrega concluída'));
 const printButton=async()=>page.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Salvar em PDF')).click());
 await printButton();await page.waitForFunction(()=>window.printCalls===1);
 assert.equal(await page.$$eval('.receipt-print-media img',imgs=>imgs.length),2);
 await page.emulateMediaType('print');
 assert.equal(await page.$eval('.receipt-print-copy',e=>getComputedStyle(e).display),'block');
 assert.equal(await page.$eval('main',e=>getComputedStyle(e).display),'none');
 await page.pdf({path:previewDir+'/comprovante-sucesso.pdf',format:'A4',printBackground:true,preferCSSPageSize:true});
 await page.emulateMediaType('screen');
 await page.evaluate(()=>{window.mode='failed';});await refresh();await page.waitForFunction(()=>document.body.textContent.includes('Atendimento não realizado'));
 await printButton();await page.waitForFunction(()=>window.printCalls===2);
 await page.emulateMediaType('print');
 await page.pdf({path:previewDir+'/comprovante-falha.pdf',format:'A4',printBackground:true,preferCSSPageSize:true});
 await page.emulateMediaType('screen');
 await page.evaluate(()=>{window.mode='broken-print';});await refresh();await page.waitForFunction(()=>document.body.textContent.includes('Entrega concluída'));
 await printButton();await page.waitForFunction(()=>document.body.textContent.includes('Não foi possível carregar as evidências para o PDF.'),{timeout:5000}).catch(async(error)=>{console.error(await page.evaluate(()=>({body:document.body.textContent,printCalls:window.printCalls,mode:window.mode})));throw error;});
 assert.equal(await page.evaluate(()=>window.printCalls),2);
 await page.evaluate(()=>{window.mode='revoked';});await printButton();await page.waitForFunction(()=>document.body.textContent.includes('Link inválido, expirado ou revogado.'));
 assert.equal(await page.evaluate(()=>window.printCalls),2);
 assert.equal(await page.$('.receipt-print-copy'),null);
 assert.deepEqual(errors,[]);console.log('PASS: PDF/print revalidates access, embeds both photo and signature, prints full data, rejects missing evidence and revoked links');
}finally{await browser?.close();await server.close();}
