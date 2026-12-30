export const ANDROID_DOWNLOAD_PATH = '/downloads/android/latest.apk';

export function normalizeInviteCode(raw: string) {
  const code = raw.trim().toUpperCase();
  if (!code || code.length > 50 || [...code].some((char)=>char.charCodeAt(0)<32 || char.charCodeAt(0)===127)) throw new Error('Código de convite inválido.');
  return code;
}

export function companyInviteUrl(raw: string) {
  return `https://entregacondo.com.br/convite/${encodeURIComponent(normalizeInviteCode(raw))}`;
}

/** Mensagem do WhatsApp: leva o código escrito, porque o app pede para digitá-lo. */
export function driverInviteMessage(empresa: string, codigo: string, url: string) {
  return [
    `Olá! Este é o seu convite para ser motorista da ${empresa}.`,
    '',
    `1. Baixe o app: ${url}`,
    '2. Entre com a sua conta.',
    `3. Digite o código da empresa: *${codigo}*`,
    '4. Cadastre o seu veículo e os documentos.',
    '',
    'Depois é só esperar a nossa aprovação.',
  ].join('\n');
}

export function mobileInviteUrl(raw: string) {
  return `br.com.entregacondo://convite?codigo=${encodeURIComponent(normalizeInviteCode(raw))}`;
}

export function decodeInviteCode(raw: string) {
  try { return normalizeInviteCode(decodeURIComponent(raw)); } catch { return ''; }
}
