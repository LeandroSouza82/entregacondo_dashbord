import assert from 'node:assert/strict';
import {criarHandler} from '../supabase/functions/conferir-cnpj/handler.ts';
const O='https://dashboard.entregacondo.com.br',C='11222333000181';
const ficha=(s,cnpj=C)=>async()=>Response.json({cnpj,situacao_cadastral:s,razao_social:' X LTDA '});
const pedir=async(over={},corpo={cnpj:C},h={})=>{const gravados=[],urls=[];const buscar=over.fetch||ficha(2);
 const r=await criarHandler({origens:[O],reservar:async()=>({consultar:true}),gravar:async(...a)=>{gravados.push(a);},...over,fetch:async u=>{urls.push(u);return buscar(u);}})(new Request('https://x',{method:'POST',headers:{authorization:'Bearer t',origin:O,...h},body:JSON.stringify(corpo)}));
 return {status:r.status,corpo:await r.json(),gravados,urls};};
let r=await pedir();assert.deepEqual(r.corpo,{situacao:'ativa',razao_social:'X LTDA'});assert.deepEqual(r.gravados,[[C,'ativa','X LTDA']]);assert.deepEqual(r.urls,['https://brasilapi.com.br/api/cnpj/v1/'+C]);
for(const s of [1,3,4,8]){r=await pedir({fetch:ficha(s)});assert.equal(r.corpo.situacao,'inativa');}
r=await pedir({fetch:async()=>new Response('{}',{status:404})});assert.equal(r.corpo.situacao,'nao_encontrada');assert.equal(r.gravados.length,1);
// Nada se conclui: cota, queda, resposta estranha, outro CNPJ ou formato novo ausente.
for(const fetch of [async()=>new Response('{}',{status:429}),async()=>{throw new Error('rede');},async()=>new Response('<html>'),ficha(2,'99999999000199'),ficha('2')]){r=await pedir({fetch});assert.equal(r.status,200);assert.equal(r.corpo.situacao,'indisponivel');assert.equal(r.gravados.length,0);}
r=await pedir({fetch:async()=>new Response('{}',{status:404})},{cnpj:'00000000E08G12'});assert.equal(r.corpo.situacao,'indisponivel');
// Resultado conhecido, limite e falha ao gravar.
r=await pedir({reservar:async()=>({consultar:false,situacao:'inativa',razao_social:null})});assert.equal(r.corpo.situacao,'inativa');assert.equal(r.urls.length,0);
r=await pedir({reservar:async()=>({consultar:false})});assert.equal(r.corpo.situacao,'indisponivel');assert.equal(r.urls.length,0);
r=await pedir({gravar:async()=>{throw new Error('x');}});assert.equal(r.corpo.situacao,'indisponivel');
// Acesso.
assert.equal((await pedir({reservar:async()=>null})).status,401);assert.equal((await pedir({},{cnpj:C},{authorization:''})).status,401);assert.equal((await pedir({},{cnpj:C},{origin:'https://mal.example'})).status,403);
r=await pedir({},{cnpj:'../../outra'});assert.equal(r.status,400);assert.equal(r.urls.length,0);
console.log('conferir-cnpj: situação, indisponibilidade, limite e acesso passaram.');
