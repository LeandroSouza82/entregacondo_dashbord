const labels: Record<string, string> = {
  sindico: "Síndico",
  zelador: "Zelador",
  faxineiro: "Faxineiro(a)",
  porteiro: "Porteiro",
  vizinho: "Vizinho",
  proprio_cliente: "O próprio cliente",
  familiar: "Familiar",
  funcionario: "Funcionário",
  recepcao: "Recepção",
  seguranca: "Segurança",
  responsavel_coleta: "Responsável pela coleta",
  outro: "Outra pessoa",
  locker: "Locker",
  correio: "Correio",
  tentativa_falha: "Ocorrência",
};

/** Serviços sem pacote: o comprovante guarda o resultado, não quem recebeu. */
const resultados: Record<string, string> = {
  ata_registrada: "Ata registrada",
  leitura_concluida: "Leitura concluída",
};
export const resultadoDoServico = (value?: string): string | undefined =>
  value ? resultados[value] : undefined;

/** Nome do campo que acompanha `receiptLabel` nos comprovantes. */
export const receiptField = (value: string, tipoTarefa?: string | null) =>
  resultados[value] ? "Resultado" : tipoTarefa === "coleta" ? "Entregue por" : "Recebedor";

export const receiptLabel = (value: string) =>
  labels[value] || resultados[value] || value.replaceAll("_", " ");
