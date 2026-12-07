import assert from 'node:assert/strict';
import {criarHandler,pontosValidos} from '../supabase/functions/rotas-viarias/handler.ts';
const O='https://entregacondo.com.br';
const pts=[[-48.55,-27.59],[-48.54,-27.60],[-48.53,-27.61]];
function deps(over={}){let chamadasOrs=0,reservas=0;const d={orsKey:'k',origens:[O],membroAprovado:async()=>true,
 reservarCota:async()=>{reservas++;return true;},
 fetch:async(url,init)=>{chamadasOrs++;const b=JSON.parse(init.body);
  if(url.includes('/matrix/')){const src=b.sources||b.locations.map((_,i)=>i);return Response.json({durations:src.map(()=>b.locations.map(()=>60)),distances:src.map(()=>b.locations.map(()=>500))});}
  return Response.json({features:[{geometry:{coordinates:b.coordinates},properties:{summary:{distance:1500,duration:300}}}]});},...over};
 return {d,get ors(){return chamadasOrs},get reservas(){return reservas}};}
const req=(body,h={})=>new Request('https://x/rotas-viarias',{method:'POST',headers:{authorization:'Bearer t',origin:O,...h},body:JSON.stringify(body)});
// matriz ok
let t=deps(); let r=await (await criarHandler(t.d)(req({tipo:'matriz',pontos:pts}))).json();
assert.equal(r.disponivel,true); assert.equal(r.duracoes_s.length,3); assert.equal(t.ors,1); assert.equal(t.reservas,1);
// trajeto ok
r=await (await criarHandler(deps().d)(req({tipo:'trajeto',pontos:pts}))).json();
assert.equal(r.disponivel,true); assert.equal(r.distancia_m,1500);
// cota esgotada: NÃO chama o ORS
t=deps({reservarCota:async()=>false}); r=await (await criarHandler(t.d)(req({tipo:'matriz',pontos:pts}))).json();
assert.deepEqual(r,{disponivel:false,motivo:'cota_diaria'}); assert.equal(t.ors,0);
// banco fora do ar: também não chama o ORS
t=deps({reservarCota:async()=>{throw new Error('db')}}); r=await (await criarHandler(t.d)(req({tipo:'matriz',pontos:pts}))).json();
assert.equal(r.motivo,'cota_diaria'); assert.equal(t.ors,0);
// sem chave: não reserva nem chama
t=deps({orsKey:''}); r=await (await criarHandler(t.d)(req({tipo:'matriz',pontos:pts}))).json();
assert.equal(r.motivo,'nao_configurado'); assert.equal(t.ors,0); assert.equal(t.reservas,0);
// ORS 429 => fallback
r=await (await criarHandler(deps({fetch:async()=>new Response('{}',{status:429})}).d)(req({tipo:'trajeto',pontos:pts}))).json();
assert.deepEqual(r,{disponivel:false,motivo:'servico'});
// não gestor / sem login / origem estranha / pontos inválidos: não reserva cota
t=deps({membroAprovado:async()=>false}); assert.equal((await criarHandler(t.d)(req({tipo:'matriz',pontos:pts}))).status,403); assert.equal(t.reservas,0);
assert.equal((await criarHandler(deps().d)(new Request('https://x',{method:'POST',headers:{origin:O},body:'{}'}))).status,401);
assert.equal((await criarHandler(deps().d)(req({tipo:'matriz',pontos:pts},{origin:'https://mal.example'}))).status,403);
assert.equal(pontosValidos([[0,0]]),null); assert.equal(pontosValidos(Array(102).fill([0,0])),null);
// 100 pontos: matriz montada em 3 chamadas (35+35+30 linhas), 3 reservas
t=deps(); const cem=Array.from({length:101},(_,i)=>[-48.5-i/1000,-27.5]); r=await (await criarHandler(t.d)(req({tipo:'matriz',pontos:cem}))).json();
assert.equal(r.disponivel,true); assert.equal(r.duracoes_s.length,101); assert.equal(r.duracoes_s[100].length,101); assert.equal(t.ors,3); assert.equal(t.reservas,3);
// cota acaba no meio: para na hora, sem chamar o ORS de novo
let n=0; t=deps({reservarCota:async()=>++n<=1}); r=await (await criarHandler(t.d)(req({tipo:'matriz',pontos:cem}))).json();
assert.equal(r.motivo,'cota_diaria'); assert.equal(t.ors,1);
// trajeto acima de 50 pontos é recusado
assert.equal((await criarHandler(deps().d)(req({tipo:'trajeto',pontos:Array.from({length:51},(_,i)=>[-48.5-i/1000,-27.5])}))).status,400); assert.equal(pontosValidos([[0,0],[200,0]]),null);
t=deps(); assert.equal((await criarHandler(t.d)(req({tipo:'matriz',pontos:[[1,2]]}))).status,400); assert.equal(t.reservas,0);
console.log('rotas-viarias: cota, fallback, acesso e validação passaram.');
