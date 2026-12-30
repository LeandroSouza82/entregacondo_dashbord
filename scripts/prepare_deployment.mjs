import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { paginaDoConvite } from './convite_previa.mjs';

// Vercel serves physical index.html before rewrites. Keep the SPA entry named
// explicitly so '/' can select the public site or dashboard by hostname.
renameSync('dist/index.html', 'dist/dashboard.html');

// O WhatsApp lê só o HTML do link. O convite precisa do próprio título, senão parece o painel do gestor.
writeFileSync('dist/convite.html', paginaDoConvite(readFileSync('dist/dashboard.html', 'utf8')));
