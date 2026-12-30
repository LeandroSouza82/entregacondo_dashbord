import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const fonte = fs.readFileSync(new URL('../src/features/routes/services/melhorOrdem.ts', import.meta.url), 'utf8');
const M = {};
vm.runInNewContext(ts.transpileModule(fonte, { compilerOptions: { module: 1, target: 9 } }).outputText, { exports: M });
const lista = o => Array.from(o);

let semente = 7;
const sorteio = () => (semente = (semente * 16807) % 2147483647) / 2147483647;
const aleatorio = n => Array.from({ length: n + 1 }, (_, i) => Array.from({ length: n + 1 }, (__, j) => i === j ? 0 : 0.2 + sorteio() * 9));
const permutacoes = l => l.length < 2 ? [l] : l.flatMap((x, i) => permutacoes([...l.slice(0, i), ...l.slice(i + 1)]).map(p => [x, ...p]));

test('três paradas: ir primeiro à mais perto nem sempre dá a rota mais curta', () => {
  // Saída perto da parada 2, mas começar por ela obriga a voltar todo o caminho.
  const custos = [[0, 1.9, 1.8, 2.2], [1.9, 0, 2.4, 2.6], [1.8, 2.9, 0, 0.5], [2.2, 2.8, 0.5, 0]];
  assert.deepEqual(lista(M.melhorOrdem(custos)), [1, 2, 3]);
  assert.ok(M.custoDaOrdem(custos, [1, 2, 3]) < M.custoDaOrdem(custos, [2, 3, 1]));
});

test('até 7 paradas é igual a testar todas as ordens', () => {
  for (let n = 1; n <= 7; n++) for (let v = 0; v < 6; v++) {
    const custos = aleatorio(n), ordem = lista(M.melhorOrdem(custos));
    const menor = Math.min(...permutacoes(custos.slice(1).map((_, i) => i + 1)).map(p => M.custoDaOrdem(custos, p)));
    assert.ok(Math.abs(M.custoDaOrdem(custos, ordem) - menor) < 1e-6, `${n} paradas`);
  }
});

test('nunca é pior que a ordem digitada e não perde nem repete parada', () => {
  for (const n of [0, 1, 2, 9, 10, 11, 25, 99]) {
    const custos = aleatorio(n), digitada = custos.slice(1).map((_, i) => i + 1), inicio = Date.now();
    const ordem = lista(M.melhorOrdem(custos));
    assert.deepEqual([...ordem].sort((a, b) => a - b), digitada);
    assert.ok(M.custoDaOrdem(custos, ordem) <= M.custoDaOrdem(custos, digitada) + 1e-6);
    assert.ok(Date.now() - inicio < 1500, `${n} paradas em ${Date.now() - inicio} ms`);
  }
});

test('empate mantém a ordem do gestor', () => {
  const custos = Array.from({ length: 5 }, (_, i) => Array.from({ length: 5 }, (__, j) => i === j ? 0 : 1));
  assert.deepEqual(lista(M.melhorOrdem(custos)), [1, 2, 3, 4]);
});
