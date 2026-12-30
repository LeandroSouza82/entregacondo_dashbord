import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

/** O APK anunciado em latest.json precisa estar no pacote, inteiro. Se não estiver, a publicação para e o site atual continua no ar. */
export function conferirApkPublicado(pasta) {
  const manifesto = JSON.parse(readFileSync(path.join(pasta, 'downloads/android/latest.json'), 'utf8'));
  const nome = path.posix.basename(new URL(manifesto.apk_url).pathname);
  const arquivo = path.join(pasta, 'downloads', nome);
  if (!existsSync(arquivo)) throw new Error(`O aplicativo ${nome} não está em public/downloads. O site não pode ser publicado sem ele.`);
  const bytes = readFileSync(arquivo);
  if (bytes.length !== manifesto.size_bytes || createHash('sha256').update(bytes).digest('hex') !== manifesto.sha256) {
    throw new Error(`O aplicativo ${nome} está diferente do anunciado em latest.json.`);
  }
  return nome;
}
