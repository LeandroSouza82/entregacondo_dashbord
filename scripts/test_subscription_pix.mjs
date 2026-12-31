import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {createPixHandler,createSubscriptionReview,createSubscriptionWebhook} from '../supabase/functions/_shared/subscriptionBilling.ts';
const company='11111111-1111-1111-1111-111111111111',A='ab000000-0000-0000-0000-00000000000a',B='ab000000-0000-0000-0000-00000000000b',secret='s'.repeat(40);
const QR='00020126580014br.gov.bcb.pix0136chave';
function world(over={}){
 const s={reservas:[{id:A}],status:'pending',pedidos:[],links:[],records:[],resposta:{},pagamento:{},...over};
 const payment=(id,ref)=>({id:Number(id),external_reference:ref,payment_method_id:'pix',collector_id:77,live_mode:true,status:s.status,transaction_amount:149.9,currency_id:'BRL',date_approved:s.status==='approved'?'2026-12-31T12:00:00Z':null,date_last_updated:'2026-12-31T12:00:00Z',date_of_expiration:'2027-01-01T12:00:00.000-03:00',point_of_interaction:{transaction_data:{qr_code:QR,qr_code_base64:'QUJD'}},...s.pagamento});
 s.deps={accessToken:'t',webhookSecret:'w',publicUrl:'https://dashboard.entregacondo.com.br',live:true,reviewSecret:secret,claimReviews:async()=>[],context:async()=>({pix_id:A}),record:async()=>{throw Error('cartão não pode ser usado');},
  pix:{reserve:async(jwt,c)=>{assert.equal(jwt,'jwt');assert.equal(c,company);if(s.recusa)throw s.recusa;return {email:'a@b.c',valor:149.9,ambiente:'production',...(s.reservas.length>1?s.reservas.shift():s.reservas[0])};},
   lookup:async(_j,_c,id)=>id===A?{id:A,pagamento_id:'500',ambiente:'production'}:null,link:async p=>{s.links.push(p);return true;},record:async p=>{s.records.push(p);return true;},claim:async()=>[{pix_id:A,pagamento_id:'500'}]},
  fetch:async(url,init)=>{const path=new URL(url).pathname;s.pedidos.push([init?.method||'GET',path,init?.body&&JSON.parse(init.body),init?.headers?.['X-Idempotency-Key']]);
   if(path==='/users/me')return Response.json({id:77});
   if(init?.method==='POST')return s.falha?Response.json({message:'Collector user without key enabled for QR render'},{status:400}):Response.json({...payment(500,JSON.parse(init.body).external_reference),...s.resposta});
   return Response.json(payment(path.split('/').at(-1),A));}};
 return s;}
const pedir=(s,body,headers={})=>createPixHandler(s.deps)(new Request('https://x/pix',{method:'POST',headers:{authorization:'Bearer jwt',origin:'https://dashboard.entregacondo.com.br',...headers},body:JSON.stringify({empresa_id:company,...body})}));
test('gera o QR Code com preço e dono definidos no servidor',async()=>{
 const s=world(),r=await pedir(s,{acao:'criar',valor:1,transaction_amount:1});assert.equal(r.status,200);
 assert.deepEqual(await r.json(),{pix_id:A,status:'pending',qr:QR,qr_imagem:'QUJD',expira_em:'2027-01-01T15:00:00.000Z'});
 const [m,path,body,key]=s.pedidos[0];assert.deepEqual([m,path,key],['POST','/v1/payments',A]);assert.equal(body.transaction_amount,149.9);assert.equal(body.external_reference,A);assert.equal(body.payment_method_id,'pix');
 assert.equal(s.links[0].p_pagamento_id,'500');assert.equal(s.records.length,0,'gerar código não libera nada');
});
test('abrir de novo mostra o mesmo código; vencido vira um novo; já pago não gera outro',async()=>{
 const aberto={id:A,pagamento_id:'500',qr:QR,qr_imagem:'QUJD',expira_em:'x'};
 let s=world({reservas:[aberto]});assert.equal((await (await pedir(s,{acao:'criar'})).json()).qr,QR);assert.equal(s.pedidos.filter(p=>p[0]==='POST').length,0);
 s=world({reservas:[aberto,{id:B}],status:'cancelled',resposta:{status:'pending'}});assert.equal((await (await pedir(s,{acao:'criar'})).json()).pix_id,B);assert.equal(s.records[0].p_status,'cancelled');
 s=world({reservas:[aberto],status:'approved'});assert.deepEqual(await (await pedir(s,{acao:'criar'})).json(),{pix_id:A,status:'approved'});assert.equal(s.pedidos.filter(p=>p[0]==='POST').length,0);
});
test('conferir registra só o que o Mercado Pago confirma',async()=>{
 const s=world({status:'approved'});assert.deepEqual(await (await pedir(s,{acao:'conferir',pix_id:A,status:'approved'})).json(),{status:'approved'});assert.equal(s.records[0].p_status,'approved');assert.equal(s.records[0].p_id,A);
 assert.deepEqual(await (await pedir(world(),{acao:'conferir',pix_id:A})).json(),{status:'pending'});
 assert.equal((await pedir(world(),{acao:'conferir',pix_id:B})).status,404,'pix de outra empresa');
 for(const pagamento of [{transaction_amount:1},{collector_id:9},{live_mode:false},{external_reference:B},{payment_method_id:'visa'},{id:501},{currency_id:'USD'}]){const f=world({status:'approved',pagamento});assert.equal((await pedir(f,{acao:'conferir',pix_id:A})).status,502);assert.equal(f.records.length,0,JSON.stringify(pagamento));}
 const d=world({status:'approved',pagamento:{transaction_amount_refunded:149.9}});await pedir(d,{acao:'conferir',pix_id:A});assert.equal(d.records[0].p_status,'refunded');
});
test('acesso, origem e respostas estranhas são recusados com mensagem segura',async()=>{
 assert.equal((await pedir(world(),{acao:'criar'},{authorization:''})).status,401);assert.equal((await pedir(world(),{acao:'criar'},{origin:'https://golpe.test'})).status,403);
 assert.equal((await pedir(world(),{acao:'outra'})).status,400);assert.equal((await pedir(world(),{acao:'conferir',pix_id:'1'})).status,400);
 let r=await pedir(world({recusa:Object.assign(Error('x'),{aviso:'Seu plano já é cobrado no cartão.'})}),{acao:'criar'});assert.equal(r.status,409);assert.match((await r.json()).error,/cartão/);
 r=await pedir(world({recusa:Error('permission denied for table segredo')}),{acao:'criar'});assert.equal(r.status,502);assert.doesNotMatch((await r.json()).error,/segredo/);
 r=await pedir(world({falha:true}),{acao:'criar'});assert.equal(r.status,502);assert.match((await r.json()).error,/Pix não está disponível/);
 for(const resposta of [{status:'approved'},{external_reference:B},{point_of_interaction:null},{point_of_interaction:{transaction_data:{qr_code:'javascript:1',qr_code_base64:'QUJD'}}},{point_of_interaction:{transaction_data:{qr_code:QR,qr_code_base64:'"><script>'}}}]){const s=world({resposta});assert.equal((await pedir(s,{acao:'criar'})).status,502);assert.equal(s.links.length,0);}
});
test('aviso do Mercado Pago e conferência automática também registram o Pix',async()=>{
 const s=world({status:'approved'}),ts='1704908010',sig=k=>createHmac('sha256',k).update(`id:500;request-id:r;ts:${ts};`).digest('hex');
 const aviso=k=>createSubscriptionWebhook(s.deps)(new Request('https://x/w?data.id=500&type=payment',{method:'POST',headers:{'x-request-id':'r','x-signature':`ts=${ts},v1=${sig(k)}`},body:JSON.stringify({type:'payment',data:{id:'500'}})}));
 assert.equal((await aviso('errada')).status,401);assert.equal(s.records.length,0);assert.equal((await aviso('w')).status,200);assert.equal(s.records[0].p_status,'approved');
 const c=world({status:'approved'}),r=await createSubscriptionReview(c.deps)(new Request('https://x/c',{method:'POST',headers:{'x-push-worker-secret':secret}}));assert.deepEqual(await r.json(),{conferidas:1,falhas:0});assert.equal(c.records.length,1);
});
