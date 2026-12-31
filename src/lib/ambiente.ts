/** O servidor só aceita pagamentos vindos do endereço oficial. No site de teste, avisamos antes de tentar. */
export const PAGAMENTO_SO_NO_OFICIAL = 'Este é o site de teste, que não faz pagamentos. Para pagar, acesse dashboard.entregacondo.com.br.';
export const ehSiteDeTeste = (host = window.location.hostname): boolean => host.endsWith('.vercel.app');
