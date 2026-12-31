import test from 'node:test';
import assert from 'node:assert/strict';
import {createCheckoutHandler,createSubscriptionReview} from '../supabase/functions/_shared/subscriptionBilling.ts';
const checkout='ab000000-0000-0000-0000-000000000001',company='11111111-1111-1111-1111-111111111111',secret='s'.repeat(40);
const invoice=(id,payment,day)=>({id,preapproval_id:'sub-1',transaction_amount:'149.90',debit_date:`2026-${day}T12:00:00Z`,payment:payment&&{id:payment}});
function world(over={}){
 const s={estado:'authorized',results:[invoice(2,202,'12-28'),invoice(1,201,'11-28'),invoice(3,null,'12-31'),{...invoice(4,204,'12-30'),preapproval_id:'sub-de-outro'}],status:{},patch:{},records:[],calls:[],jobs:[{checkout_id:checkout,preapproval_id:'sub-1'}],...over};
 s.deps={accessToken:'t',webhookSecret:'w',publicUrl:'https://dashboard.entregacondo.com.br',live:true,reviewSecret:secret,claimReviews:async()=>s.jobs,
  lookup:async()=>({id:checkout,preapproval_id:'sub-1',ambiente:'production'}),sync:async()=>true,record:async a=>{s.records.push(a);return true;},
  fetch:async url=>{s.calls.push(url);const path=new URL(url).pathname;let data;
   if(path==='/users/me')data={id:77};
   else if(path==='/preapproval/sub-1')data={id:'sub-1',external_reference:checkout,collector_id:77,status:s.estado,last_modified:'2026-12-28T12:00:00Z',auto_recurring:{transaction_amount:149.9,currency_id:'BRL',frequency:1,frequency_type:'months'}};
   else if(path==='/authorized_payments/search')data={results:s.results};
   else{const id=Number(path.split('/').at(-1));data={id,collector_id:77,live_mode:true,status:s.status[id]||'approved',transaction_amount:149.9,currency_id:'BRL',date_approved:'2026-12-28T12:00:00Z',date_last_updated:'2026-12-28T12:00:00Z',...s.patch[id]};}
   return new Response(JSON.stringify(data));}};
 return s;}
const run=(s,key=secret)=>createSubscriptionReview(s.deps)(new Request('https://x/conferir',{method:'POST',headers:{'x-push-worker-secret':key}}));
const consultar=s=>createCheckoutHandler(s.deps)(new Request('https://x/checkout',{method:'POST',headers:{authorization:'Bearer jwt'},body:JSON.stringify({empresa_id:company,consultar:true})}));
test('conferência automática registra as mensalidades em ordem e ignora o que não é desta assinatura',async()=>{
 const s=world();assert.deepEqual(await(await run(s)).json(),{conferidas:1,falhas:0});
 assert.deepEqual(s.records.map(r=>r.p_pagamento_id),['201','202']);assert.ok(s.records.every(r=>r.p_checkout_id===checkout&&r.p_status==='approved'));
});
test('sem o segredo do servidor não consulta nada',async()=>{
 const s=world();assert.equal((await run(s,'errado')).status,401);assert.equal((await run(world({}),'')).status,401);assert.equal(s.calls.length,0);
 s.deps.reviewSecret='';assert.equal((await run(s,'')).status,503);
});
test('botão conferir libera quem pagou e informa cartão recusado',async()=>{
 assert.deepEqual(await(await consultar(world())).json(),{estado:'authorized',pagamento:'approved'});
 assert.deepEqual(await(await consultar(world({status:{202:'rejected'}}))).json(),{estado:'authorized',pagamento:'rejected'});
 const pendente=world({estado:'pending'});assert.deepEqual(await(await consultar(pendente)).json(),{estado:'pending',pagamento:null});assert.equal(pendente.records.length,0);
});
test('cobrança estranha não é registrada nem esconde a boa; uma empresa com erro não para as outras',async()=>{
 for(const patch of [{transaction_amount:1},{collector_id:9},{live_mode:false},{id:999}]){const s=world({patch:{201:patch}});assert.deepEqual(await(await run(s)).json(),{conferidas:0,falhas:1});assert.deepEqual(s.records.map(r=>r.p_pagamento_id),['202']);}
 const s=world({jobs:[{checkout_id:checkout,preapproval_id:'nao-existe'},{checkout_id:checkout,preapproval_id:'sub-1'}]});
 assert.deepEqual(await(await run(s)).json(),{conferidas:1,falhas:1});
 const d=world({patch:{202:{transaction_amount_refunded:1}}});await run(d);assert.equal(d.records.at(-1).p_status,'refunded');
});

test('contratação abandonada com data vencida é trocada por uma nova; a que ainda vale é reaproveitada',async()=>{
 const novo='ab000000-0000-0000-0000-000000000002',h=3600000;
 async function assinar({inicio,estado='pending',teimoso=false,cancelaFalha=false}){
  const pedidos=[],vinculos=[];let atual=estado,reservas=0;
  const deps={...world().deps,link:async(...a)=>{vinculos.push(a);return true;},
   reserve:async()=>{reservas++;return atual==='cancelled'?{id:novo,email:'a@b.c',valor:149.9,ambiente:'production',inicio_cobranca:null,servidor_em:new Date().toISOString()}
    :{id:checkout,email:'a@b.c',valor:149.9,ambiente:'production',url:'https://www.mercadopago.com.br/antigo',preapproval_id:'sub-1',inicio_cobranca:inicio};},
   fetch:async(url,init)=>{const path=new URL(url).pathname,m=init?.method||'GET';if(m!=='GET')pedidos.push([m,path,JSON.parse(init.body)]);
    if(path==='/users/me')return Response.json({id:77});
    if(path==='/authorized_payments/search')return Response.json({results:[]});
    if(m==='PUT'){if(cancelaFalha)return Response.json({},{status:500});if(!teimoso)atual='cancelled';return Response.json({});}
    if(m==='POST')return Response.json({id:'sub-novo',init_point:'https://www.mercadopago.com.br/novo'});
    return Response.json({id:'sub-1',external_reference:checkout,collector_id:77,status:atual,last_modified:new Date().toISOString(),auto_recurring:{start_date:inicio,transaction_amount:149.9,currency_id:'BRL',frequency:1,frequency_type:'months'}});}};
  const r=await createCheckoutHandler(deps)(new Request('https://x/c',{method:'POST',headers:{authorization:'Bearer jwt'},body:JSON.stringify({empresa_id:company})}));
  return {status:r.status,body:await r.json(),pedidos,vinculos,reservas};}
 const quando=ms=>new Date(Date.now()+ms).toISOString();
 let r=await assinar({inicio:quando(-33*24*h)});assert.equal(r.body.url,'https://www.mercadopago.com.br/novo');
 assert.deepEqual(r.pedidos[0],['PUT','/preapproval/sub-1',{status:'cancelled'}]);assert.equal(r.pedidos[1][2].external_reference,novo);assert.equal('start_date' in r.pedidos[1][2].auto_recurring,false);
 assert.deepEqual(r.vinculos,[[novo,'sub-novo','https://www.mercadopago.com.br/novo']]);
 for(const inicio of [quando(5*24*h),quando(-60000),undefined]){r=await assinar({inicio});assert.equal(r.body.url,'https://www.mercadopago.com.br/antigo');assert.equal(r.pedidos.length,0);}
 // Quem já colocou o cartão nunca é cancelado, mesmo com a data passada.
 r=await assinar({inicio:quando(-33*24*h),estado:'authorized'});assert.equal(r.body.estado,'authorized');assert.equal(r.pedidos.length,0);
 // Se o Mercado Pago não confirmar o cancelamento, não abre uma segunda contratação.
 for(const x of [{teimoso:true},{cancelaFalha:true}]){r=await assinar({inicio:quando(-33*24*h),...x});assert.equal(r.status,400);assert.equal(r.pedidos.filter(p=>p[0]==='POST').length,0);}
});
