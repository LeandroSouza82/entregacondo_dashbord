import assert from 'node:assert/strict';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import ts from 'typescript';

// Uma rota falha e a outra não: a boa aparece, o aviso explica e a outra volta sozinha.
const id = '\0virtual:linhas-harness';
const harness = `import React from 'react';import {createRoot} from 'react-dom/client';
import {setRoadTransport} from '/src/features/routes/services/roadGeometry.ts';import {useRoadLines} from '/src/features/routes/services/useRoadLines.ts';
window.falhar=true;window.pedidos=0;
setRoadTransport(async b=>{window.pedidos++;return b.pontos[0][0]===-48&&window.falhar?{disponivel:false,motivo:'servico'}:{disponivel:true,linha:b.pontos,distancia_m:1,duracao_s:1};});
const chave=JSON.stringify([[[-48,-27],[-48.1,-27.1]],[[-49,-27],[-49.1,-27.1]]]);
function App(){const {linhas,erro,tentarAgora}=useRoadLines(chave,true);return <div><p id="n">{linhas?linhas.geometry.coordinates.length:'-'}</p><p id="e">{erro}</p><button onClick={tentarAgora}>Tentar agora</button></div>;}
createRoot(document.getElementById('root')).render(<App/>);`;
const server = await createServer({ server: { host: '127.0.0.1', port: 0 }, plugins: [{
  name: 'linhas-harness', enforce: 'pre',
  resolveId(x) { if (x === 'virtual:linhas-harness') return id; },
  load(x) { if (x === id) return ts.transpileModule(harness, { compilerOptions: { jsx: 4, module: 99, target: 9 } }).outputText; },
  configureServer(s) { s.middlewares.use('/__linhas', async (_q, res) => { res.setHeader('Content-Type', 'text/html'); res.end(await s.transformIndexHtml('/__linhas', '<html><body><div id="root"></div><script type="module" src="/@id/__x00__virtual:linhas-harness"></script></body></html>')); }); },
}] });
let browser;
try {
  await server.listen();
  browser = await puppeteer.launch({executablePath:process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',headless:true});
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/__linhas`);
  const tela = () => page.evaluate(() => [document.querySelector('#n').textContent, document.querySelector('#e').textContent, window.pedidos]);
  await page.waitForFunction(() => document.querySelector('#e')?.textContent.includes('Uma nova tentativa será feita automaticamente'), { timeout: 15000 });
  assert.deepEqual((await tela()).filter((_, i) => i !== 1), ['1', 2]);
  await page.evaluate(() => { window.falhar = false; });
  await page.waitForFunction(() => document.querySelector('#n').textContent === '2', { timeout: 15000 });
  assert.deepEqual(await tela(), ['2', '', 3], 'só a rota que falhou é pedida de novo');
  console.log('PASS: linha volta sozinha depois de uma falha');
} finally { await browser?.close(); await server.close(); }
