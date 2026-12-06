export const ANDROID_DOWNLOAD_PATH = '/downloads/android/latest.apk';

export function normalizeInviteCode(raw: string) {
  const code = raw.trim().toUpperCase();
  if (!code || code.length > 50 || [...code].some((char)=>char.charCodeAt(0)<32 || char.charCodeAt(0)===127)) throw new Error('Código de convite inválido.');
  return code;
}

export function companyInviteUrl(raw: string) {
  return `https://entregacondo.com.br/convite/${encodeURIComponent(normalizeInviteCode(raw))}`;
}

export function mobileInviteUrl(raw: string) {
  return `br.com.entregacondo://convite?codigo=${encodeURIComponent(normalizeInviteCode(raw))}`;
}

export function decodeInviteCode(raw: string) {
  try { return normalizeInviteCode(decodeURIComponent(raw)); } catch { return ''; }
}
