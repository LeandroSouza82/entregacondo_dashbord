export function deliveryStatus(status: string) {
  return status === "entregue"
    ? "Entregue"
    : status === "tentativa_falha" || status === "falha" || status === "falhou"
      ? "Ocorrência"
      : status === "em_transito" || status === "atribuida"
        ? "Em rota"
        : status === "cancelada"
          ? "Cancelada"
          : status === "nova_tentativa"
            ? "Reenviada"
            : status === "aguardando_aceite"
              ? "Aguardando aceite"
              : status === "passada_adiante"
                ? "Passada adiante"
                : "Pendente";
}
