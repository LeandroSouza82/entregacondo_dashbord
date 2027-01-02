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
export const supabase={auth:{getSession:async()=>({data:{session}}),getUser:async()=>({data:{user}}),updateUser:async a=>{window.calls.push({name:'updateUser',args:a});return {data:{}};},onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signUp:async args=>{window.signup=args;return {data:{user:{...user,email_confirmed_at:null},session:null}};},signOut:async()=>({})},
from(table){window.calls.push({table});return query(table);},channel(){return{on(){return this;},subscribe(){return this;}};},removeChannel(){},
functions:{invoke:async(name,body)=>{window.calls.push({name,body});if(name==='conferir-cnpj'&&window.cnpj)return window.cnpj(body.body);if(name==='assinatura-pix'&&window.pix)return window.pix(body.body);if(name==='assinatura-gerenciar'&&window.gerenciar)return window.gerenciar(body.body);return {error:{message:'not configured'}};}},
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
 await page.type('#trial-document','52998224724');await page.waitForFunction(()=>document.body.innerText.includes('Este CPF não existe'));await page.keyboard.press('Backspace');await page.keyboard.type('5');
 await page.type('#trial-phone','48999999999');assert.deepEqual(await page.$$eval('#trial-document,#trial-phone',e=>e.map(i=>i.value)),['529.982.247-25','(48) 99999-9999']);
 assert.equal(await page.evaluate(()=>document.body.innerText.includes('não existe')),false);assert.equal(await page.$eval('#company-name',e=>e.required),true);
 await page.type('#company-name',' ');await page.keyboard.type(' ');await page.evaluate(()=>document.querySelector('form').requestSubmit());await page.waitForFunction(()=>document.body.innerText.includes('Informe o nome da empresa.'));
 assert.equal(await page.evaluate(()=>window.calls.some(c=>c.name==='registrar_teste_empresa')),false,'nome da empresa é obrigatório');
 await page.type('#company-name','Essenza');await page.$eval('#trial-name',e=>{e.focus();e.select();});await page.keyboard.type('Maria Gestora');
 await page.evaluate(()=>document.querySelector('form').requestSubmit());await page.waitForSelector('[aria-label="Assinatura da empresa"]');
 assert.equal(await page.evaluate(()=>window.calls.filter(c=>c.name==='registrar_teste_empresa').length),1);assert.equal(await page.evaluate(()=>document.body.textContent.includes('30 dias restantes')),true);assert.equal(await page.evaluate(()=>window.calls.some(c=>['empresas','empresa_membros'].includes(c.table)&&c.write)),false);
 assert.deepEqual(await page.evaluate(()=>window.calls.find(c=>c.name==='updateUser').args.data),{nome_gestor:'Maria Gestora'});
 await page.evaluate(()=>{window.phase='expired';window.dispatchEvent(new Event('focus'));});await page.waitForFunction(()=>document.body.innerText.includes('Seu teste grátis terminou'));assert.match(await page.$eval('[aria-label="Assinatura da empresa"]',e=>e.innerText),/R\$ 149,90/);
 await page.evaluate(()=>[...document.querySelectorAll('[aria-label="Assinatura da empresa"] button')].find(b=>b.textContent.startsWith('Assinar no cartão')).click());await page.waitForFunction(()=>document.body.textContent.includes('Não foi possível abrir o pagamento'));assert.equal(await page.evaluate(()=>window.calls.filter(c=>c.name==='assinatura-checkout').length),1);assert.equal(await page.evaluate(()=>document.body.innerText.includes('Seu teste grátis terminou')),true,'checkout failure never activates access');
 await page.evaluate(()=>{window.phase='paid';window.dispatchEvent(new Event('focus'));});await page.waitForFunction(()=>!document.body.innerText.includes('Seu teste grátis terminou')&&!document.body.textContent.includes('Não foi possível abrir o pagamento'));await page.evaluate(()=>[...document.querySelectorAll('aside button')].find(b=>b.textContent.includes('Configurações')).click());await page.waitForFunction(()=>document.querySelector('main [aria-label="Assinatura da empresa"]')?.textContent.includes('Plano ativo'));assert.equal(await page.$$eval('[aria-label="Assinatura da empresa"]',s=>s.length),1);
 // Mensalidade atrasada: continua trabalhando, com prazo e o que fazer.
 await page.evaluate(()=>{window.assinatura={estado:'tolerancia',operacional:true,checkout_estado:'authorized',pagamento_estado:'rejected',teste_fim:'2026-12-01T12:00:00Z',acesso_ate:'2027-01-05T13:00:00Z'};window.dispatchEvent(new Event('focus'));});
 await page.waitForFunction(()=>{const x=document.querySelector('[aria-label="Assinatura da empresa"]')?.innerText||'';return x.includes('continuar trabalhando até 05/01/2027')&&x.includes('O cartão foi recusado')&&x.includes('Já paguei')&&!x.includes('pausados');});
 if(process.env.SCREENSHOT_DIR)await page.screenshot({path:process.env.SCREENSHOT_DIR+'/tolerancia.png'});
 // Pix: faixa fina, sinal no menu, QR Code e liberação percebida sozinha.
 for(const [nome,w,h] of [['computador',1200,900],['celular',390,844]]){
  await page.setViewport({width:w,height:h});await page.goto(base+'?phase=existing');await page.waitForSelector('[aria-label="Assinatura da empresa"]');
  const mudar=a=>page.evaluate(a=>{window.assinatura={forma:'pix',operacional:true,checkout_estado:null,pix_liberado:true,...a};window.dispatchEvent(new Event('focus'));},a),faixa='[aria-label="Aviso do plano"]';
  const some=()=>page.waitForFunction(()=>!document.querySelector('[aria-label="Aviso do plano"]')&&!document.querySelector('[aria-label*="Seu plano"]'));
  const foto=async n=>{if(process.env.SCREENSHOT_DIR)await page.screenshot({path:`${process.env.SCREENSHOT_DIR}/pix-${nome}-${n}.png`});};
  await mudar({estado:'ativa',dias_restantes:6});await some();assert.equal(await page.$('[aria-label="Assinatura da empresa"]'),null,'pago e em dia não mostra nada');
  await mudar({estado:'ativa',dias_restantes:5});await page.waitForFunction(()=>document.querySelector('[aria-label="Aviso do plano"]')?.innerText.includes('Seu plano vence em 5 dias.')&&document.querySelector('nav [aria-label*="Seu plano vence em 5 dias"]'));await foto('amarelo');
  assert.ok(await page.$eval(faixa,e=>e.getBoundingClientRect().height)<(w<500?110:70),'faixa pequena');
  await mudar({estado:'tolerancia',dias_restantes:0,acesso_ate:'2027-01-05T13:00:00Z'});await page.waitForFunction(()=>document.querySelector('[aria-label="Aviso do plano"]')?.innerText.includes('trabalhar até 05/01/2027'));await foto('laranja');
  await mudar({estado:'expirada',operacional:false,dias_restantes:0});await page.waitForFunction(()=>document.querySelector('[aria-label="Aviso do plano"]')?.innerText.includes('pausadas'));await foto('vermelho');
  await page.evaluate(()=>{window.calls=[];window.pixStatus='pending';window.pix=b=>b.acao==='criar'?(window.semPix?{error:{context:{json:async()=>({error:'O Pix não está disponível agora.'})}}}:{data:{pix_id:'p1',status:'pending',qr:'00020126580014br.gov.bcb.pix0136teste',qr_imagem:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',expira_em:'2027-01-01T15:00:00Z'}}):{data:{status:window.pixStatus}};window.semPix=true;});
  await page.click(faixa+' button');await page.waitForFunction(()=>document.querySelector('[role="dialog"]')?.innerText.includes('não está disponível agora'));
  await page.evaluate(()=>{window.semPix=false;[...document.querySelectorAll('[role="dialog"] button')].find(b=>b.textContent==='Tentar novamente').click();});
  await page.waitForFunction(()=>document.querySelector('[role="dialog"] img')?.complete&&document.querySelector('[role="dialog"] input').value.startsWith('000201'));
  assert.equal(await page.$eval('[role="dialog"] img',i=>i.naturalWidth>0),true);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);assert.match(await page.$eval('[role="dialog"]',e=>e.innerText),/recebedor pode aparecer como Leandro Ditamar de Souza/);await foto('qrcode');
  await new Promise(r=>setTimeout(r,5600));assert.ok(await page.evaluate(()=>window.calls.some(c=>c.body?.body?.acao==='conferir'&&c.body.body.pix_id==='p1')));assert.equal(await page.evaluate(()=>document.body.innerText.includes('Pagamento confirmado')),false);
  await page.evaluate(()=>{window.pixStatus='approved';window.assinatura={forma:'pix',operacional:true,estado:'ativa',dias_restantes:31,pix_liberado:false};});
  await page.waitForFunction(()=>document.querySelector('[role="dialog"]')?.innerText.includes('Pagamento confirmado'));await foto('confirmado');
  await page.evaluate(()=>[...document.querySelectorAll('[role="dialog"] button')].find(b=>b.textContent==='Voltar ao painel').click());await some();assert.equal(await page.$('[role="dialog"]'),null);
  const n=await page.evaluate(()=>window.calls.length);await new Promise(r=>setTimeout(r,5600));assert.equal(await page.evaluate(()=>window.calls.filter(c=>c.name==='assinatura-pix').length)<=n,true);
 }
 // Cartão recusado e teste grátis mostram as duas formas; cartão ativo não oferece Pix.
 await page.setViewport({width:1200,height:900});
 for(const [a,cartao,pix] of [[{estado:'teste',forma:null,pix_liberado:true,dias_restantes:3},true,true],[{estado:'tolerancia',forma:'cartao',checkout_estado:'authorized',pagamento_estado:'rejected',pix_liberado:true},false,true],[{estado:'tolerancia',forma:'cartao',checkout_estado:'authorized',pix_liberado:false},false,false]]){
  await page.evaluate(a=>{window.assinatura={operacional:true,marca:Math.random(),...a};window.dispatchEvent(new Event('focus'));},a);await new Promise(r=>setTimeout(r,300));
  const bs=await page.$$eval('[aria-label="Assinatura da empresa"] button',b=>b.map(x=>x.textContent));assert.deepEqual([bs.some(b=>b.startsWith('Assinar no cartão')),bs.some(b=>b.startsWith('Pagar com Pix'))],[cartao,pix],JSON.stringify(a)+bs);
 }
 if(process.env.SCREENSHOT_DIR)await page.screenshot({path:process.env.SCREENSHOT_DIR+'/pix-formas.png'});
 // Teste com tempo de sobra ocupa só uma linha; as opções abrem quando a pessoa quiser.
 const aviso='[aria-label="Assinatura da empresa"]',texto2=()=>page.$eval(aviso,e=>e.innerText),por=a=>page.evaluate(a=>{window.assinatura={operacional:true,marca:Math.random(),...a};window.dispatchEvent(new Event('focus'));},a);
 await page.setViewport({width:390,height:844});await page.goto(base+'?phase=existing');await page.waitForSelector(aviso);await por({estado:'teste',forma:null,pix_liberado:true,dias_restantes:20});
 await page.waitForFunction(()=>document.querySelector('[aria-label="Assinatura da empresa"]')?.innerText.includes('20 dias restantes'));assert.ok(await page.$eval(aviso,e=>e.offsetHeight)<70);
 if(process.env.SCREENSHOT_DIR)await page.screenshot({path:process.env.SCREENSHOT_DIR+'/plano-teste.png'});
 await page.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='Escolher plano').click());await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent.startsWith('Pagar com Pix')));
 // Teste vencido no celular: curto, dois botões iguais e sem falar de contratação abandonada.
 await por({estado:'expirada',operacional:false,forma:null,pix_liberado:true,checkout_estado:'pending',checkout_pendente:true});await page.waitForFunction(()=>document.body.innerText.includes('Seu teste grátis terminou'));
 assert.equal(/pendente|Contratação/.test(await texto2()),false);const alturas=await page.$$eval(aviso+' button',b=>b.filter(x=>x.textContent.includes('149,90')).map(x=>[x.offsetWidth,x.offsetHeight].join()));assert.equal(alturas.length,2);assert.equal(alturas[0],alturas[1]);
 if(process.env.SCREENSHOT_DIR)await page.screenshot({path:process.env.SCREENSHOT_DIR+'/plano-vencido.png'});
 // Primeiro Pix: o plano muda para "pix" e a confirmação continua na tela.
 await page.evaluate(()=>{window.calls=[];window.pix=b=>b.acao==='criar'?{data:{pix_id:'p1',status:'pending',qr:'00020126580014br.gov.bcb.pix0136teste',qr_imagem:'iVBORw0KGgo=',expira_em:'2027-01-01T15:00:00Z'}}:{data:{status:'approved'}};[...document.querySelectorAll('button')].find(b=>b.textContent.startsWith('Pagar com Pix')).click();});
 await page.waitForFunction(()=>document.querySelector('[role="dialog"] input')?.value.startsWith('0002'));await page.evaluate(()=>{window.assinatura={estado:'ativa',operacional:true,forma:'pix',dias_restantes:31,pix_liberado:false};});
 await page.waitForFunction(()=>document.querySelector('[role="dialog"]')?.innerText.includes('Pagamento confirmado')&&!document.querySelector('[aria-label="Assinatura da empresa"]'));
 await new Promise(r=>setTimeout(r,500));assert.match(await page.$eval('[role="dialog"]',e=>e.innerText),/Pagamento confirmado/);assert.equal(await page.evaluate(()=>window.calls.filter(c=>c.body?.body?.acao==='criar').length),1,'não gera outra cobrança');
 // Plano ativo, mesmo com um cartão começado e abandonado, não pergunta se já pagou.
 await page.goto(base+'?phase=existing');await page.waitForSelector(aviso);await page.setViewport({width:1200,height:900});await page.waitForFunction(()=>[...document.querySelectorAll('aside button')].some(b=>b.textContent.includes('Configurações')));
 await page.evaluate(()=>[...document.querySelectorAll('aside button')].find(b=>b.textContent.includes('Configurações')).click());await por({estado:'ativa',forma:'pix',pago_ate:'2027-01-31T15:24:14Z',dias_restantes:31,checkout_estado:'pending',checkout_pendente:true});
 await page.waitForFunction(()=>document.querySelector('[aria-label="Assinatura da empresa"]')?.innerText.includes('Pago até 31/01/2027'));assert.equal((await texto2()).includes('Já paguei'),false);
 // Cartão: trocar e cancelar em Configurações, sempre com confirmação e com a data até quando vale.
 const cartao={estado:'ativa',teste_fim:'2026-12-01T12:00:00Z',forma:'cartao',checkout_estado:'authorized',pago_ate:'2027-01-31T15:24:14Z',proxima_cobranca:'2027-01-31T15:24:14Z',servidor_em:'2026-12-31T15:00:00Z',dias_restantes:31,pix_liberado:false};
 const toque=(nome,onde='')=>page.evaluate(([n,o])=>[...document.querySelectorAll(o+' button')].find(b=>b.textContent.trim()===n).click(),[nome,onde]),janela=()=>page.$eval('[role="dialog"]',e=>e.innerText),tela=async n=>{if(process.env.SCREENSHOT_DIR)await page.screenshot({path:process.env.SCREENSHOT_DIR+'/cartao-'+n+'.png'});};
 await page.setViewport({width:390,height:844});await por(cartao);await page.waitForFunction(()=>document.body.innerText.includes('Próxima cobrança no cartão em 31/01/2027'));await page.$eval(aviso,e=>e.scrollIntoView({block:'center'}));await tela('plano');
 await page.evaluate(()=>{window.calls=[];window.gerenciar=()=>({error:{context:{json:async()=>({error:'Não foi possível cancelar agora. Nenhuma alteração foi confirmada.'})}}});});
 await toque('Cancelar assinatura');assert.match(await janela(),/acesso continua liberado até 31\/01\/2027/);assert.equal(await page.evaluate(()=>window.calls.some(c=>c.name==='assinatura-gerenciar')),false,'só abre a confirmação');await tela('cancelar');
 await toque('Manter assinatura');await page.waitForFunction(()=>!document.querySelector('[role="dialog"]'));
 await toque('Cancelar assinatura');await toque('Confirmar cancelamento');await page.waitForFunction(()=>document.body.innerText.includes('Nenhuma alteração foi confirmada'));assert.match(await texto2(),/Plano ativo/);assert.match(await texto2(),/Cancelar assinatura/);
 await page.evaluate(c=>{window.gerenciar=b=>{window.assinatura={operacional:true,...c,forma:null,checkout_estado:'cancelled',proxima_cobranca:null};return b.acao==='cancelar'?{data:{estado:'cancelled'}}:{data:{}};};},cartao);
 await toque('Cancelar assinatura');await toque('Confirmar cancelamento');await page.waitForFunction(()=>document.body.innerText.includes('Assinatura cancelada. Nenhuma nova cobrança')&&document.body.innerText.includes('acesso continua liberado até 31/01/2027'));assert.equal((await texto2()).includes('Trocar cartão'),false);assert.match(await texto2(),/Assinar no cartão/);await tela('cancelada');
 assert.deepEqual(await page.evaluate(()=>window.calls.filter(c=>c.name==='assinatura-gerenciar').map(c=>c.body.body.acao)),['cancelar','cancelar']);
 await por(cartao);await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent==='Trocar cartão'));await page.evaluate(()=>{window.gerenciar=b=>({data:{url:'https://golpe.test/x'}});});
 await toque('Trocar cartão');assert.match(await janela(),/O cartão atual permanece ativo/);assert.match(await janela(),/somente em 31\/01\/2027/);await tela('trocar');await toque('Continuar para o Mercado Pago');await page.waitForFunction(()=>document.body.innerText.includes('O cartão atual continua cadastrado'));assert.ok(page.url().startsWith(base),'só abre endereço do Mercado Pago');
 // Cartão recusado: o botão aparece no aviso de qualquer tela, e cancelar sem período pago avisa que encerra na hora.
 await por({...cartao,estado:'tolerancia',pagamento_estado:'rejected',pago_ate:'2026-12-30T12:00:00Z',acesso_ate:'2027-01-04T12:00:00Z',pix_liberado:true});await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent.startsWith('Cadastrar outro cartão')));await toque('Cancelar assinatura');assert.match(await janela(),/encerrado imediatamente/);await toque('Manter assinatura');
 await page.goto(base+'?phase=existing');await page.waitForSelector(aviso);await por({...cartao,estado:'tolerancia',pagamento_estado:'rejected',pago_ate:'2026-12-30T12:00:00Z',acesso_ate:'2027-01-04T12:00:00Z',pix_liberado:true});await page.waitForFunction(()=>document.body.innerText.includes('O cartão foi recusado')&&[...document.querySelectorAll('button')].some(b=>b.textContent.startsWith('Cadastrar outro cartão')));await tela('recusado');
 // Cancelada e perto do fim: a faixa lembra de renovar.
 await por({...cartao,forma:null,checkout_estado:'cancelled',dias_restantes:3,pix_liberado:true});await page.waitForFunction(()=>document.querySelector('[aria-label="Aviso do plano"]')?.innerText.includes('Seu plano termina em 3 dias.'));
 // Voltar do Mercado Pago confere sozinho, uma vez.
 await page.goto(base+'?phase=expired#/assinatura');await page.waitForFunction(()=>window.calls?.some(c=>c.name==='assinatura-checkout'));await new Promise(r=>setTimeout(r,400));
 assert.deepEqual(await page.evaluate(()=>window.calls.filter(c=>c.name==='assinatura-checkout').map(c=>c.body.body.consultar)),[true]);
 await page.setViewport({width:1200,height:900});
 // Existing managers never see the new registration or receive a fresh trial.
 await page.goto(base+'?phase=existing');await page.waitForSelector('[aria-label="Assinatura da empresa"]');
 assert.equal(await page.$('#trial-document'),null);assert.equal(await page.evaluate(()=>window.calls.some(c=>c.name==='registrar_teste_empresa')),false);
 // Com dias de sobra as opções abrem e fecham; nos últimos dias e vencido não há como fechar.
 const textoFaixa=()=>page.$eval('[aria-label="Assinatura da empresa"]',s=>s.innerText),naFaixa=t=>page.evaluate(t=>{const b=[...document.querySelectorAll('[aria-label="Assinatura da empresa"] button')].find(b=>b.textContent.trim()===t);b?.click();return !!b;},t);
 for(const largura of [390,1280]){await page.setViewport({width:largura,height:800});await page.goto(base+'?phase=existing');await page.waitForSelector('[aria-label="Assinatura da empresa"]');
  assert.equal(await naFaixa('Fechar'),false);assert.equal(await naFaixa('Escolher plano'),true);await page.waitForFunction(()=>document.body.innerText.includes('Assinar no cartão'));if(process.env.SCREENSHOT_DIR)await page.screenshot({path:`${process.env.SCREENSHOT_DIR}/plano-aberto-${largura}.png`});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);assert.equal(await naFaixa('Fechar'),true);await page.waitForFunction(()=>!document.body.innerText.includes('Assinar no cartão'));assert.match(await textoFaixa(),/30 dias restantes[\s\S]*Escolher plano/);}
 for(const url of ['?phase=expired']){await page.goto(base+url);await page.waitForFunction(()=>document.body.innerText.includes('Assinar no cartão'));assert.equal(await naFaixa('Fechar'),false);}
 await page.evaluateOnNewDocument(()=>{window.assinatura={dias_restantes:5};});await page.goto(base+'?phase=existing');await page.waitForFunction(()=>document.body.innerText.includes('5 dias restantes')&&document.body.innerText.includes('Assinar no cartão'));assert.equal(await naFaixa('Fechar'),false);
 await page.evaluateOnNewDocument(()=>{delete window.assinatura;});
 // "Ver plano e assinar" abre o cartão do plano em Configurações, de qualquer tela e também já estando nela.
 await page.setViewport({width:1280,height:620});await page.goto(base+'?phase=existing');
 const verPlano=()=>page.evaluate(()=>[...document.querySelectorAll('aside button')].find(b=>b.textContent.includes('Ver plano e assinar')).click());
 const noPlano=()=>page.waitForFunction(()=>{const p=document.getElementById('assinatura'),r=p?.getBoundingClientRect();return document.activeElement===p&&p.innerText.includes('Assinar no cartão')&&r.top<innerHeight&&r.bottom>0;},{timeout:6000});
 await page.waitForFunction(()=>[...document.querySelectorAll('aside button')].some(b=>b.textContent.includes('Ver plano e assinar')));
 await verPlano();await noPlano();assert.equal(await page.$eval('main h1',h=>h.textContent),'Configurações');if(process.env.SCREENSHOT_DIR)await page.screenshot({path:process.env.SCREENSHOT_DIR+'/ver-plano.png'});
 await page.evaluate(()=>{scrollTo(0,0);document.activeElement.blur();});await verPlano();await noPlano();
 // Mobile business registration, validation and duplicate-document recovery guidance.
 await page.setViewport({width:390,height:844});await page.goto(base+'?phase=duplicate');await page.waitForSelector('#trial-document');
 await page.click('input[value="pj"]');await page.waitForSelector('#trial-legal-name');
 await page.type('#trial-document','11.222.333/0001-82');await page.type('#trial-legal-name','Empresa Teste Ltda');await page.type('#company-name','Empresa Teste');await page.type('#trial-phone','(48) 99999-9999');
 await page.evaluate(()=>document.querySelector('form').requestSubmit());await page.waitForFunction(()=>document.body.textContent.includes('Informe um CNPJ válido.'));
 assert.equal(await page.evaluate(()=>window.calls.some(c=>c.name==='registrar_teste_empresa')),false,'bad document never submits');
 await page.$eval('#trial-document',e=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'11.222.333/0001-81');e.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.evaluate(()=>document.querySelector('form').requestSubmit());await page.waitForFunction(()=>document.body.textContent.includes('contate o suporte'));
 assert.equal(await page.$('[aria-label="Assinatura da empresa"]'),null,'duplicate never enters dashboard');
 assert.equal(await page.evaluate(()=>window.calls.filter(c=>c.name==='conferir-cnpj').length),1,'uma consulta por CNPJ; indisponível não impede o envio');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'registration fits mobile');if(process.env.TRIAL_SCREENSHOT_PATH)await page.screenshot({path:process.env.TRIAL_SCREENSHOT_PATH,fullPage:true});
 const registration=await page.evaluate(()=>window.calls.find(c=>c.name==='registrar_teste_empresa').args.p_cadastro);
 assert.equal(registration.documento,'11222333000181');assert.equal(registration.tipo_pessoa,'pj');
 assert.equal(await page.evaluate(()=>Object.keys(localStorage).some(k=>/cpf|cnpj|documento/.test(k))),false);
 // CNPJ inativo ou não localizado não segue; ativo preenche a razão social.
 const cnpj=async r=>{await page.goto(base+'?phase=confirmed');await page.waitForSelector('#trial-document');await page.evaluate(r=>{window.cnpj=async()=>({data:r});},r);await page.click('input[value="pj"]');await page.type('#trial-document','11222333000181');};
 for(const [situacao,texto] of [['inativa','não está ativo na Receita Federal'],['nao_encontrada','Não localizamos este CNPJ']]){
  await cnpj({situacao});await page.waitForFunction(t=>document.body.innerText.includes(t),{},texto);if(process.env.SCREENSHOT_DIR)await page.screenshot({path:process.env.SCREENSHOT_DIR+'/cnpj-'+situacao+'.png',fullPage:true});
  await page.type('#trial-legal-name','X Ltda');await page.type('#company-name','Empresa');await page.type('#trial-phone','48999999999');await page.evaluate(()=>document.querySelector('form').requestSubmit());await page.waitForFunction(t=>document.querySelector('form [role="alert"]')?.innerText.includes(t),{},texto);
  assert.equal(await page.evaluate(()=>window.calls.some(c=>c.name==='registrar_teste_empresa')),false);
 }
 await cnpj({situacao:'ativa',razao_social:'EMPRESA MODELO LTDA'});await page.waitForFunction(()=>document.querySelector('#trial-legal-name').value==='EMPRESA MODELO LTDA');
 if(process.env.SCREENSHOT_DIR)await page.screenshot({path:process.env.SCREENSHOT_DIR+'/cnpj-ativa.png',fullPage:true});
 for(const phase of ['missing','suspended','driver']){await page.goto(base+'?phase='+phase);await page.waitForFunction(()=>document.body.textContent.includes('Entrar com outra conta'));assert.equal(await page.$('[data-company-identity]'),null);assert.equal(await page.evaluate(()=>window.calls.some(c=>c.name==='registrar_teste_empresa')),false);}
 // Cada recusa diz o motivo, com qual conta entrou e o que fazer. Falha passageira não fecha o painel de quem trabalha.
 const texto=()=>page.evaluate(()=>document.querySelector('[role="alert"]')?.innerText||''),clicar=t=>page.evaluate(t=>[...document.querySelectorAll('button')].find(b=>b.textContent===t).click(),t);
 await page.setViewport({width:390,height:844});
 await page.goto(base+'?phase=driver');await page.waitForFunction(()=>document.body.innerText.includes('Esta conta é de motorista'));
 assert.match(await texto(),/entre com a conta de gestor/);assert.match(await texto(),/Você entrou como\s+\S+@/);assert.equal((await texto()).includes('sucesso'),false);
 if(process.env.SCREENSHOT_DIR)await page.screenshot({path:process.env.SCREENSHOT_DIR+'/acesso-motorista.png'});
 await page.goto(base+'?phase=suspended');await page.waitForFunction(()=>document.body.innerText.includes('Acesso suspenso'));
 await page.goto(base+'?phase=missing');await page.waitForFunction(()=>document.body.innerText.includes('Não conseguimos conferir seu acesso'));
 if(process.env.SCREENSHOT_DIR)await page.screenshot({path:process.env.SCREENSHOT_DIR+'/acesso-internet.png'});
 await page.evaluate(()=>{window.phase='existing';window.provisioned=true;});await clicar('Tentar novamente');await page.waitForFunction(()=>!document.body.innerText.includes('Não conseguimos conferir')&&document.querySelector('nav'));
 assert.deepEqual(errors,[]);console.log('PASS: two-step signup, no document in auth metadata, CPF registration, mobile CNPJ validation, duplicate recovery guidance, existing managers, trial expiry, billing errors and suspended/driver authorization.');
}finally{await browser?.close();await server.close();}
