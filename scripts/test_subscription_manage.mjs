import test from 'node:test';
import assert from 'node:assert/strict';
import {createCheckoutHandler,createManageHandler,createSubscriptionReview} from '../supabase/functions/_shared/subscriptionBilling.ts';
const company='11111111-1111-1111-1111-111111111111',A='ab000000-0000-0000-0000-00000000000a',B='ab000000-0000-0000-0000-00000000000b',url='https://www.mercadopago.com.br/subscriptions/checkout?preapproval_id=mpB',secret='s'.repeat(40);
const agora='2026-12-31T12:00:00.000Z',fim='2027-01-20T12:00:00.000Z';
/** Mercado Pago e banco de mentira, com a mesma regra: autorizou o contrato novo, o antigo precisa ser encerrado. */
function world(over={}){
 const s={mp:{mpA:{ref:A,status:'authorized'}},ativo:A,saved:{id:A,preapproval_id:'mpA',ambiente:'production'},pedidos:[],falhaPut:0,...over};
 const doc=id=>({id,external_reference:s.mp[id].ref,collector_id:77,status:s.mp[id].status,last_modified:agora,auto_recurring:{transaction_amount:149.9,currency_id:'BRL',frequency:1,frequency_type:'months',start_date:s.mp[id].start||fim}});
 s.deps={accessToken:'t',webhookSecret:'w',publicUrl:'https://dashboard.entregacondo.com.br',live:true,reviewSecret:secret,record:async()=>true,context:async()=>null,
  reserve:async()=>{throw Error('não usar');},link:async(...a)=>{s.link=a;return true;},claimReviews:async()=>[{checkout_id:B,preapproval_id:'mpB'}],
  lookup:async(jwt,c)=>{assert.equal(jwt,'jwt');assert.equal(c,company);if(s.semAcesso)throw Error('42501');return s.saved;},
  reserveSwap:async(jwt,c)=>{assert.equal(c,company);if(s.recusa)throw s.recusa;return {id:B,email:'a@b.c',valor:149.9,ambiente:'production',inicio_cobranca:fim,servidor_em:agora,...s.reserva};},
  sync:async p=>{(s.syncs??=[]).push([p.p_preapproval_id,p.p_status]);if(p.p_status==='authorized'&&p.p_checkout_id===B)s.ativo=B;return true;},
  replaced:async id=>id===s.ativo?Object.entries(s.mp).filter(([,m])=>m.ref!==id&&['authorized','paused'].includes(m.status)).map(([p,m])=>({checkout_id:m.ref,preapproval_id:p})):[],
  fetch:async(u,init)=>{const path=new URL(u).pathname,m=init?.method||'GET',id=path.split('/').at(-1);if(m!=='GET')s.pedidos.push([m,path,JSON.parse(init.body)]);
   if(path==='/users/me')return Response.json({id:77});if(path==='/authorized_payments/search')return Response.json({results:[]});
   if(m==='POST'){const b=JSON.parse(init.body);s.mp.mpB={ref:b.external_reference,status:'pending',start:b.auto_recurring.start_date};return Response.json({...doc('mpB'),init_point:url});}
   if(m==='PUT'){if(s.falhaPut-->0)return Response.json({},{status:500});s.mp[id].status=JSON.parse(init.body).status;}
   return Response.json(doc(id));}};
 return s;}
const pedir=(s,body,h=createManageHandler,headers={})=>h(s.deps)(new Request('https://x/g',{method:'POST',headers:{authorization:'Bearer jwt',origin:'https://dashboard.entregacondo.com.br',...headers},body:JSON.stringify({empresa_id:company,...body})}));
test('cancelar encerra no Mercado Pago e só confirma depois disso',async()=>{
 const s=world(),r=await pedir(s,{acao:'cancelar'});assert.equal(r.status,200);assert.deepEqual(await r.json(),{estado:'cancelled'});assert.equal(s.mp.mpA.status,'cancelled');assert.deepEqual(s.syncs.at(-1),['mpA','cancelled']);
 const f=world({falhaPut:9}),x=await pedir(f,{acao:'cancelar'});assert.equal(x.status,502);assert.match((await x.json()).error,/Não foi possível cancelar/);assert.equal(f.mp.mpA.status,'authorized');
 const j=world({mp:{mpA:{ref:A,status:'cancelled'}}});assert.equal((await pedir(j,{acao:'cancelar'})).status,200);assert.equal(j.pedidos.length,0,'já cancelada não envia de novo');
 assert.equal((await pedir(world({mp:{mpA:{ref:A,status:'pending'}}}),{acao:'cancelar'})).status,409);assert.equal((await pedir(world({saved:null}),{acao:'cancelar'})).status,409);
 const t=world({mp:{mpA:{ref:A,status:'authorized'},mpB:{ref:B,status:'pending'}},saved:{id:A,preapproval_id:'mpA',ambiente:'production',troca:{id:B,preapproval_id:'mpB'}}});assert.equal((await pedir(t,{acao:'cancelar'})).status,200);assert.deepEqual([t.mp.mpA.status,t.mp.mpB.status],['cancelled','cancelled'],'troca inacabada também é encerrada');
});
test('trocar abre a página do Mercado Pago sem tocar no cartão atual',async()=>{
 const s=world(),r=await pedir(s,{acao:'trocar'});assert.equal(r.status,200);assert.deepEqual(await r.json(),{url});
 assert.equal(s.mp.mpA.status,'authorized');assert.equal(s.pedidos.length,1);const [,path,b]=s.pedidos[0];assert.equal(path,'/preapproval');assert.equal(b.external_reference,B);assert.equal(b.auto_recurring.start_date,fim,'não cobra o período já pago');assert.equal(b.auto_recurring.transaction_amount,149.9);assert.deepEqual(s.link,[B,'mpB',url]);
 const n=world({recusa:Object.assign(Error('x'),{aviso:'Não há cartão cadastrado para substituir.'})});const x=await pedir(n,{acao:'trocar'});assert.equal(x.status,409);assert.match((await x.json()).error,/Não há cartão/);
 const o=await pedir(world({recusa:Error('segredo')}),{acao:'trocar'});assert.equal(o.status,502);assert.doesNotMatch(await o.text(),/segredo/);
});
test('cartão novo autorizado encerra o antigo; falha é tentada outra vez',async()=>{
 const mp=()=>({mpA:{ref:A,status:'authorized'},mpB:{ref:B,status:'authorized'}}),troca={id:A,preapproval_id:'mpA',ambiente:'production',troca:{id:B,preapproval_id:'mpB'}};
 const v=world({mp:mp(),saved:troca}),r=await pedir(v,{consultar:true},createCheckoutHandler);assert.equal(r.status,200);assert.equal((await r.json()).estado,'authorized');assert.deepEqual([v.mp.mpA.status,v.mp.mpB.status,v.ativo],['cancelled','authorized',B]);
 const c=world({mp:mp(),falhaPut:1}),rever=()=>createSubscriptionReview(c.deps)(new Request('https://x/c',{method:'POST',headers:{'x-push-worker-secret':secret}}));
 assert.deepEqual(await (await rever()).json(),{conferidas:0,falhas:1});assert.equal(c.mp.mpA.status,'authorized');assert.deepEqual(await (await rever()).json(),{conferidas:1,falhas:0});assert.equal(c.mp.mpA.status,'cancelled');
});
test('contratação antiga com período pago no meio é refeita com a data certa',async()=>{
 const s=world({mp:{mpA:{ref:A,status:'pending'}}});let vez=0;s.deps.reserve=async()=>++vez===1?{id:A,email:'a@b.c',valor:149.9,ambiente:'production',url,preapproval_id:'mpA',servidor_em:agora,renovar:true}:{id:B,email:'a@b.c',valor:149.9,ambiente:'production',inicio_cobranca:fim,servidor_em:agora};
 assert.equal((await pedir(s,{},createCheckoutHandler)).status,200);assert.equal(s.mp.mpA.status,'cancelled');assert.equal(s.mp.mpB.start,fim);
});
test('acesso, origem e pedidos estranhos são recusados',async()=>{
 for(const acao of ['cancelar','trocar'])assert.equal((await pedir(world(),{acao},createManageHandler,{authorization:''})).status,401);assert.equal((await pedir(world(),{acao:'cancelar'},createManageHandler,{origin:'https://golpe.test'})).status,403);assert.equal((await pedir(world(),{acao:'outra'})).status,400);
 const s=world({semAcesso:true});assert.equal((await pedir(s,{acao:'cancelar'})).status,502);assert.equal(s.mp.mpA.status,'authorized');assert.equal(s.pedidos.length,0);
 const e=world({saved:{id:A,preapproval_id:'mpA',ambiente:'test'}});assert.equal((await pedir(e,{acao:'cancelar'})).status,503);assert.equal(e.pedidos.length,0);
});
