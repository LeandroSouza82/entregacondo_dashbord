process.env.TZ = 'America/Sao_Paulo';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const cache = {};
function carregar(caminho) {
  if (cache[caminho]) return cache[caminho];
  const exports = cache[caminho] = {}, base = new URL('../' + caminho, import.meta.url);
  const codigo = ts.transpileModule(fs.readFileSync(base, 'utf8'), { compilerOptions: { module: 1, target: 9 } }).outputText;
  vm.runInNewContext(codigo, { exports, Date, Intl, Map, Math, Number, String, DOMException, require: nome => nome.includes('/lib/') ? {} : carregar('src/' + new URL(nome + '.ts', base).pathname.split('/src/')[1]) });
  return exports;
}
const R = carregar('src/features/history/relatorio.ts');
const reg = (dia, extra = {}) => ({ id: dia, driverId: 'a', driver: 'Ana', client: 'Atlântico', address: 'Rua A', code: 'EC-1', type: 'entrega', description: '', completedAt: `${dia}T23:30:00-03:00`, success: true, reason: '', minutes: 10, ...extra });

test('bars never lose an attendance, whatever the period', () => {
  const rs = ['2026-01-01', '2026-02-28', '2026-03-31', '2026-12-30'].map(d => reg(d));
  for (const [de, ate, barras] of [['2026-12-24', '2026-12-30', 7], ['2026-12-01', '2026-12-31', 31], ['2026-01-01', '2026-03-31', 13], ['2026-01-01', '2026-12-30', 12], ['2026-12-30', '2026-12-30', 1]]) {
    const b = R.barrasDoPeriodo(rs, de, ate);
    assert.equal(b.length, barras, `${de} a ${ate}`);
    assert.equal(b.reduce((s, x) => s + x.total, 0), rs.filter(r => r.id >= de && r.id <= ate).length);
  }
  assert.equal(R.barrasDoPeriodo(rs, '2026-12-24', '2026-12-30').at(-1).total, 1, '23:30 fica no próprio dia');
  assert.equal(R.barrasDoPeriodo(rs, '2026-01-31', '2026-12-30').at(1).titulo, 'Fevereiro de 2026');
});

test('failure reasons group the same text and fold the rare ones', () => {
  const f = (reason, n) => Array.from({ length: n }, () => reg('2026-12-01', { success: false, reason }));
  const m = R.motivosDasFalhas([...f('Portaria fechada', 2), ...f('portaria fechada.', 1), ...f('', 1), reg('2026-12-01')]);
  assert.equal(JSON.stringify(m), JSON.stringify([{ nome: 'Portaria fechada', total: 3 }, { nome: 'Motivo não informado', total: 1 }]));
  const muitos = R.motivosDasFalhas('abcdefgh'.split('').flatMap((l, i) => f(l, 8 - i)));
  assert.equal(muitos.length, 6); assert.equal(muitos.at(-1).nome, 'Outros motivos'); assert.equal(muitos.reduce((s, x) => s + x.total, 0), 36);
});

test('drivers, search and spreadsheet', () => {
  const rs = [reg('2026-12-01'), reg('2026-12-02', { driverId: 'b', driver: 'Beto', success: false, reason: '=1+1; "x"', minutes: 3 }), reg('2026-12-03', { driverId: 'b', driver: 'Beto', minutes: 21.5 })];
  assert.equal(R.porMotorista(rs).map(l => `${l.nome} ${l.total} ${l.completed} ${l.failed} ${R.minutos(l.average)}`).join('|'), 'Beto 2 1 1 22 min|Ana 1 1 0 10 min');
  assert.equal(R.minutos(null), 'Sem dados');
  assert.equal(R.buscarAtendimentos(rs, 'ATLANTICO', 'falha').length, 1);
  const linhas = R.atendimentosCsv(rs).split('\r\n');
  assert.equal(linhas.length, 4); assert.ok(linhas[2].endsWith(`Não realizado;3;"'=1+1; ""x"""`), linhas[2]); assert.ok(linhas[3].includes('21,5'));
});
