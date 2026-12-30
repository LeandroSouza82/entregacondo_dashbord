process.env.TZ = 'America/Sao_Paulo';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const source = fs.readFileSync(new URL('../src/features/deliveries/deliveryList.ts', import.meta.url), 'utf8');
const exports = {};
vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: 1, target: 9 } }).outputText, { exports, Date, Intl, Map, Math, Number, String });
const L = exports;

const row = (over = {}) => ({
  id: 'id', codigo_rastreio: 'EC-1', destinatario_nome: 'Vogue Residence', unidade_apartamento: 'Apto 12',
  status: 'pendente', tipo_tarefa: 'entrega', motorista_id: 'm1', janela_inicio: null, janela_fim: null,
  data_hora_entrega: null, created_at: '2026-12-06T15:00:00Z',
  clientes_enderecos: { nome_identificador: 'Vogue', endereco_completo: 'Rua Bocaiúva, 2468' }, ...over,
});

test('statuses fall into the same groups as the overview', () => {
  assert.equal(L.statusGroup('entregue'), 'entregues');
  assert.equal(L.statusGroup('tentativa_falha'), 'com_problema');
  assert.equal(L.statusGroup('atribuida'), 'a_caminho');
  assert.equal(L.statusGroup('em_transito'), 'a_caminho');
  assert.equal(L.statusGroup('cancelada'), 'canceladas');
  assert.equal(L.statusGroup('pendente'), 'a_caminho');
  assert.equal(L.statusGroup(L.statusComResolucao('tentativa_falha', 'cancelada')), 'canceladas');
  assert.equal(L.statusGroup(L.statusComResolucao('tentativa_falha', 'nova_tentativa')), 'reenviadas');
  assert.equal(L.statusComResolucao('entregue', 'cancelada'), 'entregue');
  const counts = L.countByGroup([row(), row({ status: 'entregue' }), row({ status: 'entregue' }), row({ status: 'tentativa_falha' })]);
  assert.equal(counts.todas, 4); assert.equal(counts.entregues, 2); assert.equal(counts.com_problema, 1); assert.equal(counts.a_caminho, 1);
});

test('filters combine status and accent-insensitive search', () => {
  const rows = [row({ id: 'a' }), row({ id: 'b', motorista_id: 'm2', tipo_tarefa: 'coleta', status: 'entregue' }), row({ id: 'c', motorista_id: null, destinatario_nome: 'Atlântico', clientes_enderecos: { nome_identificador: 'Atlântico', endereco_completo: 'Rua Esteves Júnior, 605' } })];
  const ids = f => L.filterDeliveries(rows, f, { m2: 'Marcos Ribeiro' }).map(r => r.id).join(',');
  assert.equal(ids({ group: 'entregues' }), 'b');
  assert.equal(ids({ search: 'atlantico' }), 'c');
  assert.equal(ids({ search: 'BOCAIUVA' }), 'a,b');
  assert.equal(ids({ search: 'marcos' }), 'b');
  assert.equal(ids({ search: 'ec-1', group: 'a_caminho' }), 'a,c');
});

test('periods cover whole local days in Brasília', () => {
  const now = new Date('2026-12-06T02:30:00Z'); // 05/12 23:30 em Brasília
  const r = (p, dia) => { const { start, end } = L.periodRange(p, dia, now); return [start.slice(0, 13), end.slice(0, 13)].join(' '); };
  assert.equal(r('hoje'), '2026-12-05T03 2026-12-06T03');
  assert.equal(r('ontem'), '2026-12-04T03 2026-12-05T03');
  assert.equal(r('7d'), '2026-11-29T03 2026-12-06T03');
  assert.equal(r('dia', '2026-11-20'), '2026-11-20T03 2026-11-21T03');
});

test('window label prefers the agreed window, then the completion time', () => {
  assert.equal(L.windowLabel({ janela_inicio: '14:00:00', janela_fim: '15:30:00', data_hora_entrega: null }), '14:00–15:30');
  assert.equal(L.windowLabel({ janela_inicio: '09:00:00', janela_fim: null, data_hora_entrega: null }), 'a partir de 09:00');
  assert.equal(L.windowLabel({ janela_inicio: null, janela_fim: null, data_hora_entrega: '2026-10-30T21:17:45Z' }, 'America/Sao_Paulo'), 'concluída às 18:17');
  assert.equal(L.windowLabel({ janela_inicio: null, janela_fim: null, data_hora_entrega: null }), '—');
});

test('greeting follows the hour of day', () => {
  assert.equal(L.greeting(3), 'Boa noite'); assert.equal(L.greeting(8), 'Bom dia');
  assert.equal(L.greeting(13), 'Boa tarde'); assert.equal(L.greeting(20), 'Boa noite');
});

test('last seven days count deliveries per local day and skip cancelled ones', () => {
  const now = new Date('2026-12-06T15:00:00Z');
  const days = L.lastSevenDays([
    row({ created_at: '2026-12-06T02:00:00Z', status: 'entregue' }), // 05/12 23h em Brasília
    row({ created_at: '2026-12-06T12:00:00Z', status: 'entregue' }),
    row({ created_at: '2026-12-06T13:00:00Z' }),
    row({ created_at: '2026-12-06T14:00:00Z', status: 'cancelada' }),
    row({ created_at: '2026-11-29T12:00:00Z' }), // fora da janela
  ], now);
  assert.equal(days.length, 7);
  assert.equal(days[6].key, '2026-12-06'); assert.equal(days[6].isToday, true);
  assert.equal(days[6].total, 2); assert.equal(days[6].delivered, 1);
  assert.equal(days[5].key, '2026-12-05'); assert.equal(days[5].total, 1);
  assert.equal(days[0].key, '2026-11-30');
  assert.equal(days.reduce((s, d) => s + d.total, 0), 3);
  assert.match(days[6].label, /^Dom/);
});

test('CSV escapes quotes and separators and neutralizes spreadsheet formulas', () => {
  assert.equal(L.csvCell('=HYPERLINK("x")'), `"'=HYPERLINK(""x"")"`);
  assert.equal(L.csvCell('+55 48'), "'+55 48");
  assert.equal(L.csvCell('Rua A; 10'), '"Rua A; 10"');
  assert.equal(L.csvCell(null), '');
  const csv = L.deliveriesCsv([row({ status: 'entregue', destinatario_nome: '-cmd' })], { m1: 'Leandro' }, { id: 'Porteiro · João' }, 'America/Sao_Paulo');
  assert.ok(csv.startsWith('﻿Código;Tipo;Cliente'));
  const line = csv.split('\r\n')[1].split(';');
  assert.equal(line[2], "'-cmd");
  assert.equal(line[5], 'Leandro');
  assert.equal(line[6], '06/12/2026, 12:00');
  assert.equal(line[8], 'Entregue');
  assert.equal(line[9], 'Porteiro · João');
});
