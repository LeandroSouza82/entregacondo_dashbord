import assert from 'node:assert/strict';
import {criarHandler} from '../supabase/functions/enderecos/handler.ts';
const O='https://entregacondo.com.br';
function deps(over={}){const calls=[];return {calls,d:{googleKey:'k',referer:O+'/',origens:[O],usuarioLogado:async()=>true,
 fetch:async(url,init)=>{calls.push({url,init});
  if(url.includes(':autocomplete'))return Response.json({suggestions:[{placePrediction:{placeId:'ChIJabcdefghij',text:{text:'Rua Oriente, 14 - Passa Vinte, Palhoça'},structuredFormat:{mainText:{text:'Rua Oriente, 14'},secondaryText:{text:'Passa Vinte, Palhoça - SC'}}}}]});
  return Response.json({displayName:{text:'Rua Oriente, 14'},formattedAddress:'R. Oriente, 14 - Passa Vinte, Palhoça - SC',location:{latitude:-27.65,longitude:-48.66}});},...over}};}
const req=(b,h={})=>new Request('https://x/enderecos',{method:'POST',headers:{authorization:'Bearer t',origin:O,...h},body:JSON.stringify(b)});
let t=deps(); let r=await (await criarHandler(t.d)(req({tipo:'sugestoes',texto:'Rua Oriente 14',sessao:'abcdef12-3456'}))).json();
assert.equal(r.disponivel,true); assert.equal(r.sugestoes[0].mainText,'Rua Oriente, 14');
assert.equal(t.calls[0].init.headers['X-Goog-Api-Key'],'k'); assert.equal(t.calls[0].init.headers.Referer,O+'/');
assert.ok(!JSON.stringify(r).includes('"k"'),'chave não volta para o navegador');
r=await (await criarHandler(deps().d)(req({tipo:'detalhes',placeId:'ChIJabcdefghij'}))).json();
assert.equal(r.lugar.lat,-27.65);
// sem chave, cota e erro => fallback
t=deps({googleKey:''}); r=await (await criarHandler(t.d)(req({tipo:'sugestoes',texto:'Rua'}))).json(); assert.equal(r.motivo,'nao_configurado'); assert.equal(t.calls.length,0);
r=await (await criarHandler(deps({fetch:async()=>new Response('{}',{status:429})}).d)(req({tipo:'sugestoes',texto:'Rua'}))).json(); assert.equal(r.motivo,'cota_diaria');
r=await (await criarHandler(deps({fetch:async()=>{throw new Error('rede')}}).d)(req({tipo:'detalhes',placeId:'ChIJabcdefghij'}))).json(); assert.equal(r.motivo,'servico');
// acesso e validação: nada chega ao Google
t=deps({usuarioLogado:async()=>false}); assert.equal((await criarHandler(t.d)(req({tipo:'sugestoes',texto:'Rua'}))).status,401); assert.equal(t.calls.length,0);
assert.equal((await criarHandler(deps().d)(new Request('https://x',{method:'POST',headers:{origin:O},body:'{}'}))).status,401);
assert.equal((await criarHandler(deps().d)(req({tipo:'sugestoes',texto:'Rua'},{origin:'https://mal.example'}))).status,403);
t=deps(); assert.equal((await criarHandler(t.d)(req({tipo:'detalhes',placeId:'../../outra-api'}))).status,400); assert.equal(t.calls.length,0);
assert.equal((await criarHandler(deps().d)(req({tipo:'sugestoes',texto:'x'.repeat(201)}))).status,400);
assert.equal((await criarHandler(deps().d)(req({tipo:'outro'}))).status,400);
console.log('enderecos: chave no servidor, fallback, acesso e validação passaram.');
