let pedido = false;

/** Quem abre as Configurações pelo lembrete chega direto ao campo do endereço. */
export const pedirFocoNaSede = () => { pedido = true; };

export function focarSedeSePedido(campo: HTMLInputElement | null | undefined): void {
  if (!pedido || !campo) return;
  pedido = false;
  campo.scrollIntoView({ block: 'center' });
  campo.focus({ preventScroll: true });
}
