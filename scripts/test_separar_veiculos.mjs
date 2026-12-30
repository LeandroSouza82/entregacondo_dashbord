import test from 'node:test';
import assert from 'node:assert/strict';
import { separarVeiculos } from '../src/features/routes/utils/separarVeiculos.ts';

const v = (id, lat, lng) => ({ id, coordenadas: { lat, lng } });
test('no mesmo lugar ficam lado a lado, com um nome por linha', () => {
  const r = separarVeiculos([v('b', -27.66, -48.7), v('a', -27.66, -48.7), v('c', -27.6, -48.5)], 13);
  assert.deepEqual([r.a, r.b, r.c], [{ lado: -23, etiqueta: 0 }, { lado: 23, etiqueta: 24 }, { lado: 0, etiqueta: 0 }]);
});
test('a mesma distância junta de longe e separa de perto', () => {
  const dois = [v('a', -27.66, -48.7), v('b', -27.661, -48.7)]; // 111 m
  assert.notEqual(separarVeiculos(dois, 12).a.lado, 0);
  assert.equal(separarVeiculos(dois, 17).a.lado, 0);
});
