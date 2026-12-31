import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import {createServer} from 'vite';
import ts from 'typescript';
// Área de Comprovantes: busca em qualquer data, comprovante completo, WhatsApp, PDF e link.
const id='\0virtual:comprovantes-harness';
const harness=`import '/src/index.css';import React from 'react';import {createRoot} from 'react-dom/client';import {App} from '/src/App.tsx';localStorage.clear();
window.impressoes=[];window.print=()=>window.impressoes.push(document.title);window.copiado='';Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async t=>{window.copiado=t;}}});
window.abas=[];window.open=()=>{const a={closed:false,opener:window,fechada:false,close(){a.fechada=true;},location:{replace(u){a.url=u;}}};window.abas.push(a);return a;};
createRoot(document.getElementById('root')).render(<App/>);`;
const fake=`export const isSupabaseConfigured=true;export const supabaseUrl='https://test.supabase.co';export const supabaseAnonKey='k';const empresa='11111111-1111-1111-1111-111111111111';
const c=(n,nome,extra={},e={})=>{const id='da100000-0000-0000-0000-00000000000'+n;return {entrega_id:id,empresa_id:empresa,registrado_por:'d',recebedor_tipo:'porteiro',recebedor_nome:'Sônia Alves',observacao:null,foto_path:empresa+'/u/'+id+'/foto.jpg',assinatura_path:empresa+'/u/'+id+'/ass.png',chegada_em:'2026-12-0'+n+'T17:30:00Z',concluida_em:'2026-12-0'+n+'T17:32:10Z',duracao_segundos:130,latitude:-27.6001,longitude:-48.6,created_at:'2026-12-01T00:00:00Z',...extra,
 entregas:{destinatario_nome:nome,destinatario_telefone:null,unidade_apartamento:null,codigo_rastreio:'EC-10'+n,tipo_tarefa:'entrega',motorista_id:'m1',cliente_endereco_id:'c'+n,motoristas:{nome:'Leandro de Souza'},clientes_enderecos:{nome_identificador:nome,endereco_completo:'Rua São José, '+n+' - Palhoça',latitude:-27.6,longitude:-48.6,whatsapp_cliente:'5548999990000',tempo_medio_minutos:15},...e}};};
const b=window.banco={calls:[],consultas:[],falhar:false,semImagem:false,linhas:[c(9,'Jardim América'),c(8,'Porto Belo',{recebedor_tipo:'tentativa_falha',recebedor_nome:null,assinatura_path:null,latitude:-27.65}),c(7,'Edifício Âncora',{},{clientes_enderecos:{nome_identificador:'Edifício Âncora',endereco_completo:'Rua das Flores, 7',latitude:-27.6,longitude:-48.6,whatsapp_cliente:null,tempo_medio_minutos:15}}),c(6,'Atlântico',{foto_path:null,assinatura_path:null,latitude:null,longitude:null})]};
const like=p=>new RegExp('^'+p.replace(/%/g,'.*').replace(/_/g,'.')+'$','i');const ler=(l,a)=>a.split('.').reduce((o,k)=>o?.[k],l);
const q=t=>{const f=[],o={};let max=1e9,um=false;const reg=[t];b.consultas.push(reg);for(const m of ['select','order','range','not','is','abortSignal','in'])o[m]=()=>o;
 o.eq=(k,v)=>{if(k!=='sucesso')f.push(l=>l[k]===v);return o;};o.neq=(k,v)=>{f.push(l=>l[k]!==v);return o;};o.gte=(k,v)=>{f.push(l=>l[k]>=v);return o;};o.lt=(k,v)=>{f.push(l=>l[k]<v);return o;};o.limit=n=>{max=n;return o;};
 o.ilike=(k,p)=>{reg.push(p);f.push(l=>like(p).test(l[k]||''));return o;};
 o.or=(x,op)=>{if(!op)return o;const ps=x.split(',').map(s=>s.split('.ilike.'));reg.push(x);f.push(l=>ps.some(([k,p])=>like(p).test(ler(l,op.referencedTable)?.[k]||'')));return o;};
 o.single=o.maybeSingle=()=>{um=true;return o;};
 o.then=(ok,bad)=>{const base=t==='entrega_comprovantes'?b.linhas:t==='historico_atendimentos'?[{entrega_id:b.linhas[1].entrega_id,motivo_falha:'Portaria fechada'}]:t==='empresas'?[{id:empresa,nome:'Essenza Teste'}]:[];
  if(t==='entrega_comprovantes'&&b.falhar)return Promise.resolve({data:null,error:{message:'rede'}}).then(ok,bad);
  const d=structuredClone(base.filter(l=>f.every(x=>x(l))).slice(0,max));return Promise.resolve({data:um?d[0]??null:d,error:null}).then(ok,bad);};return o;};
const canal={on(){return canal;},subscribe(){return canal;},unsubscribe(){}};const session={access_token:'t',user:{id:'g',email:'g@example.test',user_metadata:{name:'Gestor'}}};
export const supabase={auth:{getSession:async()=>({data:{session}}),getUser:async()=>({data:{user:session.user}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signOut:async()=>({})},channel:()=>canal,removeChannel:async()=>{},from:q,functions:{invoke:async()=>({error:{message:'x'}})},
storage:{from:()=>({createSignedUrl:async(p,s)=>{b.calls.push({name:'imagem',p,s});return b.semImagem?{data:null,error:{message:'x'}}:{data:{signedUrl:supabaseUrl+'/storage/v1/object/sign/entregas-comprovantes/'+p+'?token=a.b.c'},error:null};}})},
rpc(name,p){b.calls.push({name,p});const r=Promise.resolve(name==='obter_meu_status_acesso'?{data:{empresa_id:empresa,status:'aprovado',papel:'gestor'},error:null}:name==='obter_minha_assinatura'?{data:{legado:true,operacional:true},error:null}:name==='criar_compartilhamento_comprovante'?(b.semLink?{data:null,error:{message:'x'}}:{data:{sucesso:true,expira_em:new Date(Date.now()+30*864e5).toISOString()},error:null}):name==='salvar_cliente_endereco'||name.startsWith('revogar')?{data:{sucesso:true},error:null}:{data:null,error:null});return Object.assign(r,{abortSignal:()=>r});}};`;
const server=await createServer({server:{host:'127.0.0.1',port:0},plugins:[{name:'comprovantes',enforce:'pre',resolveId(x){if(x==='virtual:comprovantes-harness')return id;},
 load(x){if(x.replaceAll('\\','/').endsWith('/src/lib/supabase.ts'))return fake;if(x===id)return ts.transpileModule(harness,{compilerOptions:{jsx:4,module:99,target:9}}).outputText;},
 configureServer(s){s.middlewares.use('/__comprovantes',async(_q,res)=>{res.setHeader('Content-Type','text/html');res.end(await s.transformIndexHtml('/__comprovantes','<html><head><meta name="viewport" content="width=device-width,initial-scale=1"/></head><body><div id="root"></div><script type="module" src="/@id/__x00__virtual:comprovantes-harness"></script></body></html>'));});}}]});
let browser;
try{
 process.env.VITE_MAPBOX_TOKEN??='pk.teste';await server.listen();const base='http://127.0.0.1:'+server.httpServer.address().port+'/__comprovantes';
 browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 for(const tela of [{nome:'computador',width:1280,height:900},{nome:'celular',width:390,height:844}]){
  const page=await browser.newPage();await page.setViewport(tela);const errors=[];page.on('pageerror',e=>errors.push(e.message));let semMapa=false;
  const imagem=Buffer.from((await page.evaluate(()=>{const c=document.createElement('canvas');c.width=640;c.height=400;const x=c.getContext('2d');x.fillStyle='#cbd5e1';x.fillRect(0,0,640,400);x.fillStyle='#0f1b2d';x.font='36px sans-serif';x.fillText('Imagem de teste',180,210);return c.toDataURL().split(',')[1];})),'base64');
  await page.setRequestInterception(true);page.on('request',r=>{const u=new URL(r.url());if(u.hostname==='127.0.0.1'||u.protocol!=='https:')return r.continue();if(semMapa&&u.hostname.includes('mapbox'))return r.abort();if(/supabase|mapbox/.test(u.hostname))return r.respond({status:200,contentType:'image/png',body:imagem});return r.abort();});
  const foto=async n=>{if(process.env.SCREENSHOT_DIR)await page.screenshot({path:`${process.env.SCREENSHOT_DIR}/comprovantes-${tela.nome}-${n}.png`});};
  const clicar=(t,onde='body')=>page.evaluate((t,onde)=>{const b=[...document.querySelectorAll(onde+' button')].find(b=>b.textContent.trim().startsWith(t)&&b.offsetParent!==null);if(!b)throw Error('Botão ausente: '+t);b.click();},t,onde);
  const espera=t=>page.waitForFunction(t=>document.body.innerText.includes(t),{timeout:6000},t);
  const nomes=async(...n)=>page.waitForFunction(n=>{const l=[...document.querySelectorAll('[data-comprovante] strong')].map(e=>e.textContent);return l.length===n.length&&n.every((x,i)=>l[i]===x);},{timeout:6000},n);
  const buscar=async t=>{await page.$eval('[aria-label="Buscar comprovante"]',e=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'');e.dispatchEvent(new Event('input',{bubbles:true}));});if(t)await page.type('[aria-label="Buscar comprovante"]',t);};
  const abrir=n=>page.evaluate(n=>document.querySelector(`[data-comprovante$="${n}"] button`).click(),n);
  const fechar=async()=>{await page.click('[role="dialog"] [aria-label="Fechar"]');await page.waitForFunction(()=>!document.querySelector('[role="dialog"]'));};
  await page.goto(base);await page.waitForSelector('nav');if(tela.nome==='celular')await clicar('Mais');await clicar('Comprovantes','nav');
  await nomes('Jardim América','Porto Belo','Edifício Âncora','Atlântico');await foto('lista');assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  // Busca: sem acento, por endereço, recebedor, código e mais de uma palavra; caracteres especiais não quebram a consulta.
  for(const [t,...n] of [['ancora','Edifício Âncora'],['flores','Edifício Âncora'],['EC-108','Porto Belo'],['jardim sao jose','Jardim América'],['jose sonia','Jardim América','Atlântico'],['a,b)(%'],['']]){await buscar(t);await nomes(...(t?n:['Jardim América','Porto Belo','Edifício Âncora','Atlântico']));}
  assert.equal(await page.evaluate(()=>window.banco.consultas.flat().some(p=>/[()]/.test(p))),false);
  await clicar('Não realizados');await nomes('Porto Belo');await clicar('Todos');
  await page.$eval('[aria-label="Data do comprovante"]',e=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'2026-12-07');e.dispatchEvent(new Event('input',{bubbles:true}));});await nomes('Edifício Âncora');await clicar('Qualquer data');await nomes('Jardim América','Porto Belo','Edifício Âncora','Atlântico');
  // Comprovante completo.
  await abrir(9);await page.waitForFunction(()=>document.querySelectorAll('[role="dialog"] figure img').length===2);
  for(const t of ['Entrega concluída','Sônia Alves · Porteiro','14:30','14:32 (Brasília)','2 min 10 s','Leandro de Souza','EC-109','cerca de 11 m do endereço'])await espera(t);
  assert.match(await page.$eval('[role="dialog"] img[alt^="Mapa"]',i=>i.src),/pin-l\+C2410C\(-48\.600000,-27\.600100\)/);assert.equal(await page.evaluate(()=>{const d=document.querySelector('[role="dialog"]');return d.scrollWidth<=d.clientWidth;}),true);await foto('completo');
  await page.click('[aria-label="Ampliar foto do atendimento"]');await page.waitForFunction(()=>document.querySelectorAll('[role="dialog"]').length===2);await page.keyboard.press('Escape');await page.waitForFunction(()=>document.querySelectorAll('[role="dialog"]').length===1);
  // WhatsApp e link usam o mesmo endereço: o segundo não derruba o primeiro.
  await clicar('Enviar no WhatsApp');await espera('Mensagem preparada no WhatsApp');const zap=new URL(await page.evaluate(()=>window.abas[0].url));assert.equal(zap.pathname,'/5548999990000');
  const texto=zap.searchParams.get('text');assert.match(texto,/Aqui é da Essenza Teste\.\n\nSegue o comprovante da entrega para Jardim América, em 09\/12\/2026 às 14:32\./);const url=texto.match(/http\S+#\/comprovante\/[a-f0-9]{64}/)[0];
  await clicar('Copiar link');await espera('Link copiado');assert.equal(await page.evaluate(()=>window.copiado),url);assert.equal(await page.evaluate(()=>window.banco.calls.filter(c=>c.name==='criar_compartilhamento_comprovante').length),1);
  await clicar('Cancelar link já enviado');await espera('foi cancelado');await clicar('Copiar link');await page.waitForFunction(u=>window.copiado!==u,{},url);
  // PDF: só o comprovante sai na folha, com foto, assinatura e mapa.
  await clicar('Salvar em PDF');await page.waitForFunction(()=>window.impressoes.length===1);assert.equal(await page.evaluate(()=>window.impressoes[0]),'Comprovante - Jardim América');
  await page.emulateMediaType('print');assert.deepEqual(await page.evaluate(()=>[getComputedStyle(document.querySelector('#root')).display,getComputedStyle(document.querySelector('.receipt-print-copy')).display,document.querySelectorAll('.receipt-print-copy img:not(.receipt-print-logo)').length]),['none','block',3]);
  if(process.env.SCREENSHOT_DIR)await page.pdf({path:`${process.env.SCREENSHOT_DIR}/comprovantes-${tela.nome}.pdf`,preferCSSPageSize:true});await page.emulateMediaType('screen');await fechar();
  // Mapa fora do ar não impede o PDF nem deixa imagem quebrada.
  semMapa=true;await abrir(8);await espera('Portaria fechada');await page.waitForFunction(()=>!document.querySelector('[role="dialog"] img[alt^="Mapa"]'));await clicar('Salvar em PDF');await page.waitForFunction(()=>window.impressoes.length===2);
  assert.equal(await page.evaluate(()=>document.querySelector('[role="dialog"]').innerText.includes('Recebedor')),false);await clicar('Enviar no WhatsApp');await espera('Mensagem preparada');assert.match(await page.evaluate(()=>decodeURIComponent(window.abas.at(-1).url)),/registro da tentativa de atendimento para Porto Belo/);await fechar();semMapa=false;
  // Sem celular: pede, grava e libera o envio.
  await abrir(7);await espera('ainda não tem celular salvo');assert.equal(await page.evaluate(()=>document.querySelector('[role="dialog"]').innerText.includes('Enviar no WhatsApp')),false);await foto('sem-celular');
  await page.type('[role="dialog"] input[type="tel"]','48988887777');await clicar('Salvar celular');await espera('Enviar no WhatsApp');assert.equal(await page.evaluate(()=>window.banco.calls.find(c=>c.name==='salvar_cliente_endereco').p.p_dados.whatsapp_cliente),'5548988887777');
  // Falha ao criar o link: fecha a aba vazia e avisa.
  await page.evaluate(()=>{window.banco.semLink=true;});await clicar('Enviar no WhatsApp');await espera('Não foi possível criar o link');assert.equal(await page.evaluate(()=>window.abas.at(-1).fechada),true);await fechar();
  // Registro sem imagens nem local, e falha de imagem que nunca vira PDF incompleto.
  await abrir(6);await espera('Sem foto ou assinatura neste registro.');assert.equal(await page.evaluate(()=>document.body.innerText.includes('Local da confirmação')),false);await fechar();
  await page.evaluate(()=>{window.banco.semImagem=true;});await abrir(9);await espera('não pôde ser carregada');await clicar('Salvar em PDF');await espera('As imagens não foram carregadas');assert.equal(await page.evaluate(()=>window.impressoes.length),2);await fechar();
  await page.evaluate(()=>{window.banco.falhar=true;});await abrir(9);await espera('Não foi possível abrir este comprovante');await page.evaluate(()=>{window.banco.falhar=false;window.banco.semImagem=false;});await clicar('Tentar novamente');await espera('Entrega concluída');await fechar();
  await page.evaluate(()=>{window.banco.falhar=true;});await clicar('Atualizar');await espera('Não foi possível carregar os comprovantes');
  assert.deepEqual(errors,[]);await page.close();console.log(`PASS (${tela.nome}): busca, comprovante completo, WhatsApp, link, PDF, celular e falhas`);
 }
}finally{await browser?.close();await server.close();}
