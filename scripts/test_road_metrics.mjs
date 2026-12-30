import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchRoadPlan, fetchRoadMatrix, setRoadTransport, QUOTA_MESSAGE } from '../src/features/routes/services/roadGeometry.ts';

const ok = (pontos) => ({disponivel:true, linha:[pontos[0],pontos.at(-1)], distancia_m:12500, duracao_s:600});
test('road totals use provider meters and seconds across overlapping chunks of 50', async () => {
  const calls = [];
  setRoadTransport(async (body) => { calls.push(body); return ok(body.pontos); });
  try {
    const points = Array.from({length:52}, (_,i) => [-48-i/100,-27-i/100]);
    const plan = await fetchRoadPlan(points,'ignored');
    assert.equal(calls.length,2);
    assert.ok(calls.every(c => c.tipo==='trajeto' && c.pontos.length<=50));
    assert.deepEqual(calls[1].pontos[0], points[49]);
    assert.equal(plan.kilometers,25);
    assert.equal(plan.minutes,20);
    assert.equal(plan.lines.length,2);
  } finally { setRoadTransport(null); }
});
test('same route is answered from cache without spending quota again', async () => {
  let calls = 0;
  setRoadTransport(async (body) => { calls++; return ok(body.pontos); });
  try {
    const p = [[-48,-27],[-48.1,-27.1]];
    await fetchRoadPlan(p); await fetchRoadPlan(p);
    assert.equal(calls,1);
  } finally { setRoadTransport(null); }
});
test('a passing failure is asked again instead of staying in the cache', async () => {
  let calls = 0;
  setRoadTransport(async (body) => ++calls === 1 ? {disponivel:false, motivo:'servico'} : ok(body.pontos));
  try {
    const p = [[-48.5,-27.5],[-48.6,-27.6]];
    await assert.rejects(fetchRoadPlan(p));
    assert.equal((await fetchRoadPlan(p)).kilometers,12.5);
    assert.equal(calls,2);
  } finally { setRoadTransport(null); }
});
test('missing duration never becomes a fabricated estimate', async () => {
  setRoadTransport(async (body) => ({...ok(body.pontos), duracao_s: undefined}));
  try { await assert.rejects(fetchRoadPlan([[-48,-27],[-48.1,-27.1]]),/estimativa/); }
  finally { setRoadTransport(null); }
});
test('daily quota and provider failure propagate without a straight line plan', async () => {
  try {
    setRoadTransport(async () => ({disponivel:false, motivo:'cota_diaria'}));
    await assert.rejects(fetchRoadPlan([[-48,-27],[-48.1,-27.1]]),{message:QUOTA_MESSAGE});
    setRoadTransport(async () => ({disponivel:false, motivo:'servico'}));
    await assert.rejects(fetchRoadPlan([[-48,-27],[-48.1,-27.2]]),/calcular/);
    setRoadTransport(async () => { throw new Error('rede'); });
    await assert.rejects(fetchRoadPlan([[-48,-27],[-48.1,-27.3]]),/rede/);
    // falha não fica no cache: a próxima tentativa chama de novo
    let calls = 0; setRoadTransport(async (b) => { calls++; return ok(b.pontos); });
    await fetchRoadPlan([[-48,-27],[-48.1,-27.3]]); assert.equal(calls,1);
    setRoadTransport(async (b) => ok(b.pontos));
    const controller = new AbortController(); controller.abort();
    await assert.rejects(fetchRoadPlan([[-48,-27],[-48.1,-27.4]],'',controller.signal),{name:'AbortError'});
  } finally { setRoadTransport(null); }
});
test('fewer than two points is unavailable', async () => {
  await assert.rejects(fetchRoadPlan([[-48,-27]]));
});
test('matrix returns meters and seconds and rejects incomplete answers', async () => {
  try {
    setRoadTransport(async (b) => ({disponivel:true, duracoes_s:b.pontos.map(()=>b.pontos.map(()=>60)), distancias_m:b.pontos.map(()=>b.pontos.map(()=>900))}));
    const m = await fetchRoadMatrix([[-48,-27],[-48.1,-27.1],[-48.2,-27.2]]);
    assert.equal(m.meters[0][2],900); assert.equal(m.seconds.length,3);
    setRoadTransport(async () => ({disponivel:true, duracoes_s:[[0]], distancias_m:[[0]]}));
    await assert.rejects(fetchRoadMatrix([[-48,-27],[-48.1,-27.5]]),/incompleta/);
    await assert.rejects(fetchRoadMatrix(Array.from({length:101},(_,i)=>[-48,-27-i/100])));
  } finally { setRoadTransport(null); }
});
test('circuit breaker stops a runaway loop without calling the provider', async () => {
  const { zerarOrcamento } = await import('../src/lib/apiBudget.ts');
  zerarOrcamento(); let calls = 0;
  setRoadTransport(async (b) => { calls++; return ok(b.pontos); });
  try {
    for (let i = 0; i < 200; i++) await fetchRoadPlan([[-48,-27],[-48.1,-27.1-i/1000]]).catch(() => {});
    assert.equal(calls, 120);
  } finally { setRoadTransport(null); zerarOrcamento(); }
});
