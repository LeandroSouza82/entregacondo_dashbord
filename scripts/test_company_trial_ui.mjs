import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import {createServer} from 'vite';
import ts from 'typescript';
const moduleId='\0virtual:company-trial-ui';
const harness=`import '/src/index.css';import React from 'react';import {createRoot} from 'react-dom/client';import {App} from '/src/App.tsx';createRoot(document.getElementById('root')).render(<App/>);`;
const fake=`export const isSupabaseConfigured=true;export const supabaseUrl='https://example.supabase.co';
window.calls=[];window.phase=new URLSearchParams(location.search).get('phase')||'confirmed';window.provisioned=['existing','expired','paid'].includes(window.phase);
const user={id:'manager',email:'manager@example.test',user_metadata:{name:'Gestor',empresa_nome:'Essenza Teste',papel:'admin'}};
const session=window.phase==='anonymous'?null:{access_token:'synthetic',user};
function query(table){const q={select(){return q;},eq(){return q;},in(){return q;},gte(){return q;},lt(){return q;},order(){return q;},limit(){return q;},range(){return q;},single:async()=>({data:{nome:'Essenza Teste'}}),maybeSingle:async()=>({data:null}),then(ok,bad){return Promise.resolve({data:[],count:0}).then(ok,bad);}};return q;}
export const supabase={auth:{getSession:async()=>({data:{session}}),getUser:async()=>({data:{user}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signUp:async args=>{window.signup=args;return {data:{user:{...user,email_confirmed_at:null},session:null}};},signOut:async()=>({})},
from(table){window.calls.push({table});return query(table);},channel(){return{on(){return this;},subscribe(){return this;}};},removeChannel(){},
functions:{invoke:async(name,body)=>{window.calls.push({name,body});return {error:{message:'not configured'}};}},
rpc:async(name,args)=>{window.calls.push({name,args});
if(name==='sincronizar_meu_perfil')return {data:{sucesso:true}};
if(name==='obter_meu_status_acesso'){
 if(window.phase==='missing')return {error:{code:'PGRST202',message:'missing RPC'}};
 if(window.phase==='suspended')return {data:{status:'suspenso',papel:'admin',empresa_id:'11111111-1111-1111-1111-111111111111',mensagem:'Sua conta está suspensa.'}};
 if(window.phase==='driver')return {data:{status:'aprovado',papel:'motorista',empresa_id:'11111111-1111-1111-1111-111111111111',mensagem:'Perfil de motorista.'}};
 return {data:window.provisioned?{status:'aprovado',papel:'admin',empresa_id:'11111111-1111-1111-1111-111111111111'}:{status:'sem_vinculo'}};
}
if(name==='registrar_teste_empresa'){if(window.phase==='duplicate')return {error:{message:'Não foi possível liberar um novo teste com este documento. Entre na conta original ou contate o suporte para recuperar o acesso.'}};window.provisioned=true;return {data:{sucesso:true,empresa_id:'11111111-1111-1111-1111-111111111111'}};}
if(name==='obter_minha_assinatura')return {data:{legado:false,operacional:window.phase!=='expired',estado:window.phase==='expired'?'expirada':window.phase==='paid'?'ativa':'teste',dias_restantes:30,atendimentos_mes:0,servidor_em:new Date().toISOString(),teste_fim:new Date(Date.now()+(window.phase==='expired'?-1000:2592000000)).toISOString(),...window.assinatura}};
return {data:[]};}};`;
const server=await createServer({server:{host:'127.0.0.1',port:0},plugins:[{name:'company-trial-ui',enforce:'pre',resolveId(id){if(id==='virtual:company-trial-ui')return moduleId;},load(id){if(id.replaceAll('\\','/').endsWith('/src/lib/supabase.ts'))return fake;if(id===moduleId)return ts.transpileModule(harness,{compilerOptions:{jsx:4,module:99,target:9}}).outputText;},configureServer(s){s.middlewares.use('/__trial_ui',async(_req,res)=>{res.setHeader('Content-Type','text/html');res.end(await s.transformIndexHtml('/__trial_ui','<html><head><meta name="viewport" content="width=device-width,initial-scale=1"/></head><body><div id="root"></div><script type="module" src="/@id/__x00__virtual:company-trial-ui"></script></body></html>'));});}}]});
let browser;
try{
 await server.listen();browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:process.env.CHROME_PATH ? ['--no-sandbox','--disable-dev-shm-usage'] : []});const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));const base='http://127.0.0.1:'+server.httpServer.address().port+'/__trial_ui';
 await page.setViewport({width:390,height:844});await page.goto(base+'?phase=anonymous#/conheca');await page.waitForSelector('#presentation-title');
 assert.equal(await page.$$eval('a[href="/#/cadastro"]',a=>a.length),2);assert.equal(await page.evaluate(()=>document.body.textContent.includes('Acessar painel')),false);
 await page.goto(base+'?phase=anonymous#/cadastro');await page.waitForSelector('input[autocomplete="new-password"]');assert.match(await page.evaluate(()=>document.body.innerText),/30 dias grátis, sem cartão/);
 await page.type('input[placeholder="Ex: Carlos Oliveira"]','Gestor');await page.type('input[type="email"]','test@example.test');await page.type('input[autocomplete="new-password"]','password-123');await page.evaluate(()=>document.querySelector('form').requestSubmit());await page.waitForFunction(()=>window.signup);
 assert.equal(await page.evaluate(()=>window.calls.some(c=>c.name==='registrar_teste_empresa')),false,'no provisioning before confirmation/session');
 assert.equal(await page.evaluate(()=>Object.keys(window.signup.options.data).some(k=>/cpf|cnpj|documento|celular/.test(k))),false,'private data stays out of auth metadata');
 await page.setViewport({width:1200,height:900});await page.goto(base+'?phase=confirmed');await page.waitForSelector('#trial-document');
 assert.equal(await page.evaluate(()=>window.calls.some(c=>c.name==='registrar_teste_empresa')),false,'no automatic provisioning');
 await page.type('#trial-document','529.982.247-25');await page.type('#trial-phone','(48) 99999-9999');
 await page.evaluate(()=>document.querySelector('form').requestSubmit());await page.waitForSelector('[aria-label="Assinatura da empresa"]');
 assert.equal(await page.evaluate(()=>window.calls.filter(c=>c.name==='registrar_teste_empresa').length),1);assert.equal(await page.evaluate(()=>document.body.textContent.includes('30 dias restantes')),true);assert.equal(await page.evaluate(()=>window.calls.some(c=>['empresas','empresa_membros'].includes(c.table)&&c.write)),false);
 await page.evaluate(()=>{window.phase='expired';window.dispatchEvent(new Event('focus'));});await page.waitForFunction(()=>document.body.innerText.includes('Seu período de acesso terminou'));assert.match(await page.$eval('[aria-label="Assinatura da empresa"]',e=>e.innerText),/R\$ 149,90/);
 await page.click('[aria-label="Assinatura da empresa"] button');await page.waitForFunction(()=>document.body.textContent.includes('Não foi possível abrir o pagamento'));assert.equal(await page.evaluate(()=>window.calls.filter(c=>c.name==='assinatura-checkout').length),1);assert.equal(await page.evaluate(()=>document.body.innerText.includes('Seu período de acesso terminou')),true,'checkout failure never activates access');
 await page.evaluate(()=>{window.phase='paid';window.dispatchEvent(new Event('focus'));});await page.waitForFunction(()=>!document.body.innerText.includes('Seu período de acesso terminou')&&!document.body.textContent.includes('Não foi possível abrir o pagamento'));await page.evaluate(()=>[...document.querySelectorAll('aside button')].find(b=>b.textContent.includes('Configurações')).click());await page.waitForFunction(()=>document.querySelector('main [aria-label="Assinatura da empresa"]')?.textContent.includes('Assinatura ativa'));assert.equal(await page.$$eval('[aria-label="Assinatura da empresa"]',s=>s.length),1);
 // Mensalidade atrasada: continua trabalhando, com prazo e o que fazer.
 await page.evaluate(()=>{window.assinatura={estado:'tolerancia',operacional:true,checkout_estado:'authorized',pagamento_estado:'rejected',teste_fim:'2026-12-01T12:00:00Z',acesso_ate:'2027-01-05T13:00:00Z'};window.dispatchEvent(new Event('focus'));});
 await page.waitForFunction(()=>{const x=document.querySelector('[aria-label="Assinatura da empresa"]')?.innerText||'';return x.includes('continuar trabalhando até 05/01/2027')&&x.includes('O cartão foi recusado')&&x.includes('Conferir no Mercado Pago')&&!x.includes('ficam bloqueadas');});
 if(process.env.SCREENSHOT_DIR)await page.screenshot({path:process.env.SCREENSHOT_DIR+'/tolerancia.png'});
 // Existing managers never see the new registration or receive a fresh trial.
 await page.goto(base+'?phase=existing');await page.waitForSelector('[aria-label="Assinatura da empresa"]');
 assert.equal(await page.$('#trial-document'),null);assert.equal(await page.evaluate(()=>window.calls.some(c=>c.name==='registrar_teste_empresa')),false);
 // Mobile business registration, validation and duplicate-document recovery guidance.
 await page.setViewport({width:390,height:844});await page.goto(base+'?phase=duplicate');await page.waitForSelector('#trial-document');
 await page.click('input[value="pj"]');await page.waitForSelector('#trial-legal-name');
 await page.type('#trial-document','11.222.333/0001-82');await page.type('#trial-legal-name','Empresa Teste Ltda');await page.type('#trial-phone','(48) 99999-9999');
 await page.evaluate(()=>document.querySelector('form').requestSubmit());await page.waitForFunction(()=>document.body.textContent.includes('Informe um CNPJ válido.'));
 assert.equal(await page.evaluate(()=>window.calls.some(c=>c.name==='registrar_teste_empresa')),false,'bad document never submits');
 await page.$eval('#trial-document',e=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'11.222.333/0001-81');e.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.evaluate(()=>document.querySelector('form').requestSubmit());await page.waitForFunction(()=>document.body.textContent.includes('contate o suporte'));
 assert.equal(await page.$('[aria-label="Assinatura da empresa"]'),null,'duplicate never enters dashboard');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'registration fits mobile');if(process.env.TRIAL_SCREENSHOT_PATH)await page.screenshot({path:process.env.TRIAL_SCREENSHOT_PATH,fullPage:true});
 const registration=await page.evaluate(()=>window.calls.find(c=>c.name==='registrar_teste_empresa').args.p_cadastro);
 assert.equal(registration.documento,'11222333000181');assert.equal(registration.tipo_pessoa,'pj');
 assert.equal(await page.evaluate(()=>Object.keys(localStorage).some(k=>/cpf|cnpj|documento/.test(k))),false);
 for(const phase of ['missing','suspended','driver']){await page.goto(base+'?phase='+phase);await page.waitForFunction(()=>document.body.textContent.includes('Atualizar acesso'));assert.equal(await page.$('[data-company-identity]'),null);assert.equal(await page.evaluate(()=>window.calls.some(c=>c.name==='registrar_teste_empresa')),false);}
 assert.deepEqual(errors,[]);console.log('PASS: two-step signup, no document in auth metadata, CPF registration, mobile CNPJ validation, duplicate recovery guidance, existing managers, trial expiry, billing errors and suspended/driver authorization.');
}finally{await browser?.close();await server.close();}
