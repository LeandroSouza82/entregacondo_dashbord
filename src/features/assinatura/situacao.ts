/** O que o aviso do plano diz e oferece em cada situação (sem React nem Supabase). */
import { dataHora, type Assinatura } from './assinatura';

export const PRECO_PLANO = 'R$ 149,90';
const POUCOS_DIAS = 5;

export type SituacaoPlano = {
  tom: 'neutro' | 'verde' | 'amarelo' | 'vermelho';
  titulo: string; texto: string; detalhes: string[];
  cartao: boolean; pix: boolean; conferir: boolean;
  /** Há um cartão cadastrado: dá para trocá-lo ou cancelar. `trocar` em destaque quando ele é o problema. */
  gerenciar: boolean; trocar: boolean;
  /** Tem tempo de sobra: cabe numa linha até a pessoa querer escolher. */
  discreto: boolean;
};

export function situacaoPlano(a: Assinatura): SituacaoPlano {
  const teste = a.estado === 'teste', ativa = a.estado === 'ativa', suspensa = a.estado === 'suspensa', tolerancia = a.estado === 'tolerancia';
  const autorizado = a.checkout_estado === 'authorized', pausado = a.checkout_estado === 'paused', porPix = a.forma === 'pix';
  const recusado = !ativa && a.pagamento_estado === 'rejected';
  const cancelada = a.checkout_estado === 'cancelled', gerenciar = !suspensa && (autorizado || pausado);
  const cartao = !suspensa && !autorizado && !pausado, pix = !suspensa && a.pix_liberado === true;
  const dias = a.dias_restantes ?? 0;
  const prazo = tolerancia ? `Você pode continuar trabalhando até ${dataHora(a.acesso_ate)}.` : 'Os envios estão pausados e seus dados continuam guardados.';

  let titulo: string, texto: string;
  if (suspensa) {
    titulo = 'Assinatura suspensa'; texto = 'Fale com o suporte para regularizar. Seus dados continuam guardados.';
  } else if (ativa) {
    titulo = cancelada && !porPix ? 'Assinatura cancelada' : 'Plano ativo';
    texto = cancelada && !porPix ? `Seu acesso continua liberado até ${dataHora(a.pago_ate)}, sem novas cobranças no cartão.`
      : porPix ? `Pago até ${dataHora(a.pago_ate)}. Avisamos 5 dias antes de vencer.`
      : `Pago até ${dataHora(a.pago_ate)}.${autorizado && a.proxima_cobranca ? ` Próxima cobrança no cartão em ${dataHora(a.proxima_cobranca)}.` : ''}`;
  } else if (teste) {
    titulo = `Teste grátis: ${dias} ${dias === 1 ? 'dia restante' : 'dias restantes'}`;
    texto = autorizado ? `Cartão cadastrado. A primeira cobrança será em ${dataHora(a.cobranca_inicio || a.teste_fim)}.`
      : 'Escolha como pagar quando quiser. Os dias restantes do teste são mantidos.';
  } else if (recusado) {
    titulo = 'O cartão foi recusado';
    texto = `${prazo} Cadastre outro cartão${pix ? ' ou pague este mês com Pix' : ''}.`;
  } else if (pausado) {
    titulo = 'A cobrança no cartão está pausada';
    texto = `${prazo} Para retomar, cadastre o cartão novamente${pix ? ' ou pague com Pix' : ''}.`;
  } else if (autorizado) {
    titulo = 'Aguardando o pagamento do cartão';
    texto = `${prazo} A confirmação do Mercado Pago é verificada automaticamente, de hora em hora.`;
  } else {
    titulo = a.pago_ate ? 'Seu plano venceu' : 'Seu teste grátis terminou';
    texto = tolerancia ? `${prazo} Escolha como pagar para renovar.` : 'Escolha como pagar para voltar a enviar rotas. Seus dados continuam guardados.';
  }

  return {
    titulo, texto, cartao, pix, gerenciar, trocar: gerenciar && (recusado || pausado),
    tom: !a.operacional || suspensa ? 'vermelho' : tolerancia ? 'amarelo' : ativa ? 'verde' : 'neutro',
    conferir: !suspensa && !ativa && (autorizado || pausado || a.checkout_pendente === true),
    discreto: teste && !recusado && dias > POUCOS_DIAS,
    detalhes: [
      `Plano de ${PRECO_PLANO} por mês: até 3 motoristas ativos e 1.000 atendimentos por mês.`,
      ...(cartao || pix ? ['Cartão: a cobrança mensal é automática, pelo Mercado Pago, e pode ser cancelada a qualquer momento. Pix: você paga um mês de cada vez, e avisamos 5 dias antes de vencer.'] : []),
      ...(ativa && cartao ? ['Se você assinar no cartão agora, a primeira cobrança será feita somente ao fim do período já pago.'] : []),
      ...(teste ? [`O teste vai até ${dataHora(a.teste_fim)}, horário de Brasília.${autorizado ? '' : ' Se você não escolher nada, nada é cobrado.'}`] : []),
      ...(!a.operacional && !suspensa ? ['Até o pagamento ser confirmado, as consultas continuam disponíveis, mas não é possível enviar rotas nem concluir atendimentos.'] : []),
      ...(cancelada && !ativa ? ['A assinatura no cartão foi cancelada. Você pode assinar novamente quando quiser.'] : []),
      `Uso neste mês: ${a.atendimentos_mes ?? 0} de ${a.limite_atendimentos ?? 1000} atendimentos.`,
    ],
  };
}
