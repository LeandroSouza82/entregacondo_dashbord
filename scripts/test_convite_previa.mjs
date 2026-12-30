import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DESCRICAO, paginaDoConvite, TITULO } from './convite_previa.mjs';

const original = fs.readFileSync('index.html', 'utf8');
const convite = paginaDoConvite(original);
assert.ok(convite.includes(`<title>${TITULO}</title>`));
assert.ok(convite.includes(`property="og:title" content="${TITULO}"`));
assert.ok(convite.includes(DESCRICAO));
assert.doesNotMatch(convite, /Painel de Controle|Gestão Logística/);
assert.ok(convite.includes('src="/src/main.tsx"') && convite.includes('id="root"'));
assert.throws(() => paginaDoConvite('<html></html>'));

const { rewrites } = JSON.parse(fs.readFileSync('vercel.json', 'utf8'));
const convitePos = rewrites.findIndex(r => r.source === '/convite/(.*)');
assert.equal(rewrites[convitePos].destination, '/convite.html');
assert.ok(convitePos < rewrites.findIndex(r => r.source === '/(.*)'));
console.log('PASS: link de convite tem prévia de motorista e abre a mesma página do sistema');
