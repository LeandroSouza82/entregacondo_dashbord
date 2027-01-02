import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import {createServer} from 'vite';
import ts from 'typescript';

const id='\0virtual:entregas-harness';
const harness=`
import '/src/index.css';
import React,{useState} from 'react';import {createRoot} from 'react-dom/client';
import {DashboardLayout} from '/src/components/layout/DashboardLayout.tsx';
import {DeliveriesView} from '/src/components/deliveries/DeliveriesView.tsx';
import {vincularNovasTentativas} from '/src/features/deliveries/resolverOcorrencia.ts';
window.vincular=vincularNovasTentativas;
localStorage.clear();
function App(){const [tab,setTab]=useState('deliveries');return <DashboardLayout activeTab={tab} onTabChange={setTab}>{tab==='deliveries'?<DeliveriesView onAbrirNovaRota={()=>setTab('new_route')}/>:<h1 id="tela">{tab}</h1>}</DashboardLayout>;}
createRoot(document.getElementById('root')).render(<App/>);
`;
// Banco de mentira com as mesmas regras do verdadeiro: um problema só se resolve uma vez.
const fakeSupabase=`
export const isSupabaseConfigured=true;export const supabaseUrl='https://test.supabase.co';
const empresa='11111111-1111-1111-1111-111111111111';
const hoje=new Date();hoje.setHours(9,10,0,0);const ontem=new Date(hoje);ontem.setDate(ontem.getDate()-1);
const cliente=(nome,whatsapp)=>({nome_identificador:nome,endereco_completo:'Rua '+nome+', 10',latitude:-27.6,longitude:-48.6,whatsapp_cliente:whatsapp,tempo_medio_minutos:19.6});
const e=(id,nome,status,extra={})=>({id,codigo_rastreio:'EC-'+id,cliente_endereco_id:'c-'+nome,destinatario_nome:nome,destinatario_telefone:null,unidade_apartamento:null,chegada_em:null,status,tipo_tarefa:'entrega',descricao_outro:null,prioridade:'normal',observacoes_gestor:null,motorista_id:'m2',janela_inicio:null,janela_fim:null,data_hora_entrega:null,created_at:hoje.toISOString(),clientes_enderecos:cliente(nome,null),...extra});
const banco=window.banco={calls:[],falhar:'',semTabela:false,resolvidas:[],pedidos_fluxo:[],
 motoristas:['Ana Lima','Leandro Souza','Marcos Reis','Paula Dias','Zeca Antigo'].map((nome,i)=>({id:'m'+(i+1),nome,ativo:i<4,empresa_id:empresa})),
 entregas:[e('1','Porto Belo','tentativa_falha',{clientes_enderecos:cliente('Porto Belo','5548988887777'),observacoes_gestor:'Boletos'}),e('2','Dona Helena','tentativa_falha'),e('3','Jardim América','entregue',{destinatario_telefone:'5548933332222'}),e('4','Atlântico','em_transito',{janela_inicio:'14:00:00',janela_fim:'15:00:00',tipo_tarefa:'coleta'}),e('5','Terceiro','tentativa_falha'),
  ...Array.from({length:9},(_,i)=>e('9'+i,'Bloco '+i,'atribuida')),e('8','Só Ontem','entregue',{created_at:ontem.toISOString()})],
 entrega_comprovantes:[{entrega_id:'3',recebedor_tipo:'zelador',recebedor_nome:'Sônia',observacao:null,foto_path:'x',assinatura_path:'y',concluida_em:hoje.toISOString(),duracao_segundos:300},{entrega_id:'1',recebedor_tipo:'tentativa_falha',recebedor_nome:null,observacao:null,foto_path:'e/u/1/foto.jpg',assinatura_path:null,concluida_em:hoje.toISOString(),duracao_segundos:300}],
 historico_atendimentos:[{entrega_id:'1',motivo_falha:'Ninguém para receber'},{entrega_id:'2',motivo_falha:'Portaria fechada'}]};
const q=table=>{const f=[];const o={};for(const m of ['select','order','limit','or','ilike','not','neq','is'])o[m]=()=>o;
 for(const [m,t] of [['eq',(a,b)=>a===b],['gte',(a,b)=>a>=b],['lt',(a,b)=>a<b],['in',(a,b)=>b.includes(a)]])o[m]=(c,v)=>{if(c!=='empresa_id'&&c!=='sucesso')f.push(r=>t(r[c],v));return o;};
 o.or=q=>{const g=[...q.matchAll(/and\\((\\w+)\\.gte\\."([^"]+)",\\w+\\.lt\\."([^"]+)"\\)/g)];if(!g.length)throw Error('filtro or: '+q);f.push(r=>g.some(([,c,a,b])=>r[c]&&r[c]>=a&&r[c]<b));return o;};
 o.maybeSingle=o.single=()=>table==='entrega_comprovantes'?o.then(r=>({data:r.data?.[0]??null,error:r.error})):Promise.resolve({data:table==='empresas'?{id:empresa,nome:'Essenza Teste'}:null,error:null});
 o.then=(ok,bad)=>{const linhas=table==='ocorrencias_resolvidas'?banco.resolvidas:banco[table]||[];
  const r=table===banco.falhar?{data:null,error:{code:'XX',message:'falha'}}:table==='ocorrencias_resolvidas'&&banco.semTabela?{data:null,error:{code:'PGRST205',message:'ausente'}}:{data:structuredClone(linhas.filter(l=>f.every(t=>t(l)))),error:null};return Promise.resolve(r).then(ok,bad);};return o;};
window.ouvintes=[];window.mudou=t=>window.ouvintes.filter(o=>o.f.table===t&&o.f.filter==='empresa_id=eq.'+empresa).forEach(o=>o.cb());
const canal={on(_t,f,cb){window.ouvintes.push({f,cb});return canal;},subscribe(){return canal;},unsubscribe(){}};
export const supabase={auth:{getSession:async()=>({data:{session:{access_token:'t',user:{id:'u1'}}}}),getUser:async()=>({data:{user:{id:'u1',email:'g@example.com',user_metadata:{name:'Gestor'}}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},
 storage:{from:b=>({createSignedUrl:async c=>{banco.calls.push({name:'imagem',p:{b,c}});return {data:{signedUrl:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='},error:null};}})},
 channel:()=>canal,removeChannel:async()=>{},from:q,
 rpc:async(name,p)=>{banco.calls.push({name,p});
  if(name==='obter_meu_status_acesso')return {data:{empresa_id:empresa,status:'aprovado',papel:'gestor'},error:null};
  if(name==='salvar_cliente_endereco'){for(const x of banco.entregas)if(x.cliente_endereco_id===p.p_dados.id)x.clientes_enderecos.whatsapp_cliente=p.p_dados.whatsapp_cliente;return {data:{sucesso:true},error:null};}
  if(name==='cancelar_pedido_com_motorista'){const x=banco.entregas.find(x=>x.id===p.p_entrega_id);if(x.chegada_em)return {data:null,error:{code:'P0001',message:'O motorista já chegou neste endereço.'}};x.status='cancelada';return {data:{sucesso:true},error:null};}
  if(name==='passar_pedidos_para_motorista'){
   if(banco.recusarPassar)return {data:null,error:{code:'P0001',message:'Um dos pedidos já foi finalizado ou mudou. Atualize a lista.'}};
   for(const x of p.p_ids.map(id=>banco.entregas.find(e=>e.id===id))){const novo='p'+x.id;banco.entregas.unshift({...structuredClone(x),id:novo,status:'atribuida',motorista_id:p.p_motorista_id});banco.pedidos_fluxo.push({entrega_id:novo,etapa:'ofertado'});x.status='cancelada';banco.resolvidas.push({entrega_id:x.id,resolucao:'nova_tentativa'});}
   return {data:{sucesso:true},error:null};}
  if(['tentar_entrega_novamente','cancelar_entrega_com_problema','vincular_nova_tentativa'].includes(name)){
   if(banco.semTabela)return {data:null,error:{code:'PGRST202',message:'ausente'}};
   if(banco.resolvidas.some(r=>r.entrega_id===p.p_entrega_id))return {data:null,error:{code:'P0001',message:'Este problema já foi resolvido.'}};
   banco.resolvidas.push({entrega_id:p.p_entrega_id,resolucao:name.startsWith('cancelar')?'cancelada':'nova_tentativa'});
   if(name.startsWith('tentar'))banco.entregas.unshift({...structuredClone(banco.entregas.find(x=>x.id===p.p_entrega_id)),id:'n'+p.p_entrega_id,status:'atribuida',motorista_id:p.p_motorista_id});
   return {data:{sucesso:true},error:null};}
  return {data:null,error:null};}};
`;
const server=await createServer({server:{host:'127.0.0.1',port:0},plugins:[{
 name:'entregas-harness',enforce:'pre',
 resolveId(x){if(x==='virtual:entregas-harness')return id;},
 load(x){const p=x.replaceAll('\\','/');if(p.endsWith('/src/lib/supabase.ts'))return fakeSupabase;if(x===id)return ts.transpileModule(harness,{compilerOptions:{jsx:4,module:99,target:9}}).outputText;},
 configureServer(s){s.middlewares.use('/__entregas',async(_req,res)=>{res.setHeader('Content-Type','text/html');res.end(await s.transformIndexHtml('/__entregas','<html><head><meta name="viewport" content="width=device-width,initial-scale=1"/></head><body><div id="root"></div><script type="module" src="/@id/__x00__virtual:entregas-harness"></script></body></html>'));});},
}]});
let browser;
try {
 await server.listen();const port=server.httpServer.address().port;
 browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',headless:true});
 for (const tela of [{nome:'computador',width:1440,height:960},{nome:'celular',width:390,height:844}]) {
  const page=await browser.newPage();await page.setViewport(tela);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const foto=async(sufixo)=>{if(process.env.SCREENSHOT_DIR)await page.screenshot({path:`${process.env.SCREENSHOT_DIR}/entregas-${tela.nome}-${sufixo}.png`,fullPage:tela.nome==='computador'});};
  const clicar=(texto,raiz='main')=>page.evaluate((texto,raiz)=>{const b=[...document.querySelectorAll(raiz+' button')].find(b=>b.textContent.trim().startsWith(texto)&&b.offsetParent!==null);if(!b)throw Error('Botão ausente: '+texto);if(b.disabled)throw Error('Botão apagado: '+texto);b.click();},texto,raiz);
  const linha=n=>`[data-entrega="${n}"]`;
  const espera=(texto,raiz='main')=>page.waitForFunction((t,r)=>document.querySelector(r)?.textContent.includes(t),{timeout:6000},texto,raiz);
  const chamadas=nome=>page.evaluate(n=>window.banco.calls.filter(c=>c.name===n).map(c=>c.p),nome);
  const zap=n=>page.$eval(linha(n),li=>{const a=li.querySelector('a[href^="https://wa.me"]');return a?decodeURIComponent(a.href):[...li.querySelectorAll('button')].find(b=>b.textContent.includes('WhatsApp'))?.getAttribute('aria-label')??null;});
  const caber=async()=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'cabe na largura da tela');

  await page.goto(`http://127.0.0.1:${port}/__entregas`);await espera('Todas (14)');await espera('Com problema (3)');await espera('A caminho (10)');
  await caber();await foto('inicio');
  assert.equal((await page.$$('[data-entrega]')).length,10);await clicar('Mostrar mais (4)');assert.equal((await page.$$('[data-entrega]')).length,14);

  // WhatsApp apagado até selecionar; aceso, abre a conversa do cliente certo.
  assert.match(await zap('1'),/selecione o condomínio primeiro/);
  await clicar('Porto Belo',linha('1'));await espera('Ninguém para receber às 09:10.',linha('1'));await espera('Celular: (48) 98888-7777',linha('1'));
  await page.waitForFunction(()=>document.querySelector('[data-entrega="1"] a')?.href.includes('Essenza'));
  assert.match(await zap('1'),/^https:\/\/wa\.me\/5548988887777\?text=Olá! Aqui é da Essenza Teste\. Nosso motorista/);
  assert.match(await zap('2'),/selecione o condomínio primeiro/);await caber();await foto('problema');

  // O que muda na rua chega sozinho, sem fechar o detalhe aberto.
  await page.evaluate(()=>{window.banco.entregas.find(x=>x.id==='4').status='entregue';window.mudou('entregas');});await espera('A caminho (9)');assert.equal(await page.$eval(linha('1')+' button',b=>b.getAttribute('aria-expanded')),'true');
  await page.evaluate(()=>{window.banco.entregas.find(x=>x.id==='4').status='em_transito';window.mudou('entregas');});await espera('A caminho (10)');
  // Enviado e ainda não aceito: o painel não diz "a caminho"; quando o motorista aceita, muda sozinho.
  await page.evaluate(()=>{window.banco.pedidos_fluxo=[{entrega_id:'4',etapa:'ofertado'}];window.mudou('pedidos_fluxo');});await espera('Esperando aceitar',linha('4'));await espera('A caminho (10)');
  await clicar('Ver detalhes',linha('4'));await espera('O motorista ainda não aceitou este pedido.',linha('4'));await caber();await foto('esperando-aceitar');
  await page.evaluate(()=>{window.banco.pedidos_fluxo[0].etapa='aguardando_retirada';window.mudou('pedidos_fluxo');});await espera('O motorista ainda não chegou neste endereço.',linha('4'));await espera('A caminho',linha('4'));
  await clicar('Porto Belo',linha('1'));
  // O comprovante abre daqui mesmo.
  await page.evaluate(()=>{const r=window.banco.entrega_comprovantes.find(r=>r.entrega_id==='1');r.entregas={...window.banco.entregas.find(e=>e.id==='1'),motoristas:{nome:'Leandro Souza'}};});
  await clicar('Ver comprovante',linha('1'));await page.waitForSelector('[role="dialog"] img[alt="Foto do atendimento"]');await espera('Ninguém para receber','[role="dialog"]');
  assert.equal((await page.evaluate(()=>window.banco.calls.find(c=>c.name==='imagem').p.c)),'e/u/1/foto.jpg');await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('[role="dialog"]'));
  // Sem celular: continua apagado; número errado avisa; salvo, acende na hora.
  await clicar('Dona Helena',linha('2'));assert.match(await zap('2'),/sem celular salvo/);assert.match(await zap('1'),/selecione/);
  await page.type(linha('2')+' input[type="tel"]','4899');await clicar('Salvar celular',linha('2'));await page.waitForSelector(linha('2')+' [role="alert"]');
  await page.$eval(linha('2')+' input[type="tel"]',i=>i.select());await page.type(linha('2')+' input[type="tel"]','48977776666');
  assert.equal(await page.$eval(linha('2')+' input[type="tel"]',i=>i.value),'(48) 97777-6666');
  await clicar('Salvar celular',linha('2'));await espera('Celular: (48) 97777-6666',linha('2'));assert.match(await zap('2'),/wa\.me\/5548977776666/);
  const salvo=(await chamadas('salvar_cliente_endereco'))[0].p_dados;
  assert.deepEqual([salvo.id,salvo.whatsapp_cliente,salvo.nome_identificador,salvo.latitude,salvo.tempo_medio_minutos],['c-Dona Helena','5548977776666','Dona Helena',-27.6,20]);

  // Cancelar pede confirmação e some dos problemas.
  await clicar('Cancelar entrega',linha('2'));await espera('Cancelar a entrega de Dona Helena?');await clicar('Não, voltar',linha('2'));assert.equal((await chamadas('cancelar_entrega_com_problema')).length,0);
  await clicar('Cancelar entrega',linha('2'));await clicar('Sim, cancelar',linha('2'));await espera('Entrega de Dona Helena cancelada.');await espera('Canceladas (1)');await espera('Com problema (2)');

  // Tentar agora: motorista da entrega primeiro, inativo fora da lista, um pedido só mesmo com toque duplo.
  await clicar('Porto Belo',linha('1'));await clicar('Tentar novamente',linha('1'));await foto('tentar');
  assert.deepEqual(await page.$$eval(linha('1')+' button',bs=>bs.map(b=>b.textContent).filter(t=>t.startsWith('Agora'))),['Agora, com Leandro','Agora, com Ana','Agora, com Marcos']);
  assert.deepEqual(await page.$$eval(linha('1')+' option',os=>os.map(o=>o.textContent)),['Outro motorista','Paula Dias']);
  await page.evaluate(()=>{const b=[...document.querySelectorAll('[data-entrega="1"] button')].find(b=>b.textContent==='Agora, com Ana');b.click();b.click();});
  await espera('Pedido reenviado para Ana Lima.');await espera('Com problema (1)');await espera('A caminho (11)');await espera('Reenviada',linha('1'));
  assert.deepEqual((await chamadas('tentar_entrega_novamente'))[0],{p_entrega_id:'1',p_motorista_id:'m1'});
  assert.equal(await page.evaluate(()=>window.banco.resolvidas.length),2);

  // Detalhes de quem não tem problema, busca, situação e período.
  await clicar('Ver detalhes',linha('3'));await espera('Recebido por Sônia (zelador) às 09:10. Com foto e assinatura.',linha('3'));assert.match(await zap('3'),/5548933332222.*concluída/);
  await page.type('[aria-label="Buscar entrega"]','ATLANTICO');await espera('Todas (1)');await clicar('Ver detalhes',linha('4'));await espera('Horário combinado: 14:00–15:00.',linha('4'));
  await page.$eval('[aria-label="Buscar entrega"]',i=>i.select());await page.keyboard.press('Backspace');
  await clicar('Canceladas');assert.deepEqual(await page.$$eval('[data-entrega]',ls=>ls.map(l=>l.dataset.entrega)),['2']);
  await clicar('Todas');await clicar('Ontem');await espera('Só Ontem');await espera('Todas (1)');await clicar('Outro dia');await page.waitForSelector('input[type="date"]');await caber();await clicar('7 dias');await espera('Todas (16)');

  // Erro de conexão avisa e o Atualizar recupera; banco sem a atualização não derruba a tela.
  await page.evaluate(()=>{window.banco.falhar='entregas';});await clicar('Atualizar');await espera('Não foi possível carregar as entregas');
  await page.evaluate(()=>{window.banco.falhar='';window.banco.semTabela=true;});await clicar('Atualizar');await espera('Com problema (3)');
  await clicar('Com problema');await clicar('Terceiro',linha('5'));await clicar('Cancelar entrega',linha('5'));await clicar('Sim, cancelar',linha('5'));await espera('Esta função ainda não foi ligada',linha('5'));
  await page.evaluate(()=>{window.banco.semTabela=false;});

  // Outro dia: vai para o rascunho da Nova rota e só resolve quando a rota sai.
  await clicar('Não, voltar',linha('5'));await clicar('Tentar novamente',linha('5'));await clicar('Outro dia: incluir na Nova rota',linha('5'));
  await page.waitForFunction(()=>document.querySelector('#tela')?.textContent==='new_route');
  const rascunho=await page.evaluate(()=>JSON.parse(localStorage.getItem('ec_draft_current_route')).entregasDaRota);
  assert.equal(rascunho.length,1);assert.equal(rascunho[0].novaTentativaDe,'5');assert.equal(rascunho[0].destinatario,'Terceiro');assert.equal(await page.evaluate(()=>window.banco.resolvidas.length),2);
  assert.equal(await page.evaluate(p=>window.vincular(p),rascunho),true);
  assert.deepEqual((await chamadas('vincular_nova_tentativa'))[0],{p_entrega_id:'5',p_nova_entrega_id:rascunho[0].id});
  assert.deepEqual(errors,[]);

  // Pedido que está com o motorista: cancela com confirmação; se ele já chegou, só avisa.
  await page.goto(`http://127.0.0.1:${port}/__entregas`);await espera('A caminho (10)');
  await clicar('Ver detalhes',linha('4'));await clicar('Cancelar pedido',linha('4'));await espera('Cancelar o pedido de Atlântico?');await caber();await foto('cancelar-com-motorista');
  await clicar('Não, voltar',linha('4'));assert.equal((await chamadas('cancelar_pedido_com_motorista')).length,0);
  await page.evaluate(()=>{window.banco.entregas.find(x=>x.id==='4').chegada_em=new Date().toISOString();});
  await clicar('Cancelar pedido',linha('4'));await clicar('Sim, cancelar',linha('4'));await espera('já chegou neste endereço',linha('4'));
  await clicar('Atualizar');await espera('Fale com ele antes de cancelar',linha('4'));
  await page.evaluate(()=>{window.banco.entregas.find(x=>x.id==='4').chegada_em=null;});await clicar('Atualizar');
  await page.waitForFunction(()=>[...document.querySelectorAll('[data-entrega="4"] button')].some(b=>b.textContent==='Cancelar pedido'));
  await clicar('Cancelar pedido',linha('4'));await clicar('Sim, cancelar',linha('4'));await espera('Pedido de Atlântico cancelado.');await espera('Canceladas (1)');await espera('A caminho (9)');
  // Passar para outro motorista: várias de uma vez, avisando do pacote que já saiu.
  await page.goto(`http://127.0.0.1:${port}/__entregas`);await espera('A caminho (10)');
  await page.evaluate(()=>{const b=window.banco;b.pedidos_fluxo=[{entrega_id:'90',etapa:'aguardando_retirada'},{entrega_id:'91',etapa:'liberado'}];b.entregas.find(x=>x.id==='93').coleta_origem_id='92';b.entregas.find(x=>x.id==='92').tipo_tarefa='coleta';b.entregas.find(x=>x.id==='98').chegada_em=new Date().toISOString();window.mudou('entregas');});await new Promise(r=>setTimeout(r,1200));
  await clicar('Ver detalhes',linha('90'));await clicar('Passar para outro motorista',linha('90'));await espera('Marque as entregas que saem de Leandro Souza.');
  const marcar=n=>page.evaluate(n=>[...document.querySelectorAll('main label')].find(l=>l.querySelector('strong')?.textContent===n).click(),n);
  const marcadas=()=>page.$$eval('main label:has(input:checked) strong',xs=>xs.map(x=>x.textContent));
  const temBotaoApagado=t=>page.evaluate(t=>[...document.querySelectorAll('main button')].find(b=>b.textContent.trim()===t)?.disabled,t);
  assert.deepEqual(await marcadas(),['Bloco 0']);assert.equal(await temBotaoApagado('Passar 1 entrega'),true);
  assert.equal(await page.evaluate(()=>document.querySelector('main').textContent.includes('Bloco 8')),false,'quem já chegou não aparece');
  await marcar('Bloco 3');assert.deepEqual(await marcadas(),['Bloco 0','Bloco 2','Bloco 3'],'coleta e entrega ligadas');await marcar('Bloco 2');assert.deepEqual(await marcadas(),['Bloco 0']);
  await marcar('Bloco 1');await espera('1 pacote já está com Leandro Souza.');
  assert.deepEqual(await page.$$eval('main option',os=>os.map(o=>o.textContent)),['Escolha o motorista','Ana Lima','Marcos Reis','Paula Dias']);
  await page.select('main select','m1');await caber();await foto('passar');
  await page.evaluate(()=>{window.banco.recusarPassar=true;});await clicar('Passar 2 entregas');await espera('já foi finalizado ou mudou');assert.deepEqual(await marcadas(),['Bloco 0','Bloco 1']);
  await page.evaluate(()=>{window.banco.recusarPassar=false;const b=[...document.querySelectorAll('main button')].find(b=>b.textContent==='Passar 2 entregas');b.click();b.click();});
  await espera('2 entregas passaram para Ana Lima.');await espera('Esperando aceitar',linha('p90'));await espera('Ana Lima',linha('p90'));await espera('A caminho (10)');await espera('Canceladas (0)');
  const pedidas=await chamadas('passar_pedidos_para_motorista');assert.equal(pedidas.length,2);assert.deepEqual(pedidas[1],{p_ids:['90','91'],p_motorista_id:'m1'});
  await page.evaluate(()=>{[...document.querySelectorAll('main button')].find(b=>b.textContent.startsWith('Mostrar mais'))?.click();});
  await espera('Com outro motorista',linha('90'));await clicar('Ver detalhes',linha('90'));await espera('passou para outro motorista',linha('90'));
  assert.equal(await page.$eval(linha('90'),l=>l.textContent.includes('Cancelar pedido')),false);await foto('passou');
  assert.deepEqual(errors,[]);await page.close();
  console.log(`PASS (${tela.nome}): WhatsApp, celular, tentar novamente, cancelar, busca, período e falhas`);
 }
} finally {await browser?.close();await server.close();}
