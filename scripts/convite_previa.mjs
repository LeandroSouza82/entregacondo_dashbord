export const TITULO = 'Convite para motorista · EntregaCondo';
export const DESCRICAO = 'Você foi convidado para ser motorista. Baixe o app, digite o código da empresa e cadastre o seu veículo.';
const IMAGEM = 'https://entregacondo.com.br/app-logo.png';

/** Mesma página do sistema, com o título e a prévia do convite de motorista. */
export function paginaDoConvite(html) {
  const trocar = (texto, alvo, novo) => {
    if (!alvo.test(texto)) throw new Error(`index.html mudou: não encontrei ${alvo}`);
    return texto.replace(alvo, novo);
  };
  const comTitulo = trocar(html, /<title>[^<]*<\/title>/, `<title>${TITULO}</title>`);
  return trocar(comTitulo, /<meta name="description"[^>]*>/, [
    `<meta name="description" content="${DESCRICAO}" />`,
    '<meta property="og:type" content="website" />',
    '<meta property="og:locale" content="pt_BR" />',
    '<meta property="og:site_name" content="EntregaCondo" />',
    `<meta property="og:title" content="${TITULO}" />`,
    `<meta property="og:description" content="${DESCRICAO}" />`,
    `<meta property="og:image" content="${IMAGEM}" />`,
    '<meta name="twitter:card" content="summary" />',
  ].join('\n    '));
}
