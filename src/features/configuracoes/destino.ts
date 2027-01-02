import { useEffect, useRef } from 'react';

/** Partes das Configurações que outros botões do painel abrem diretamente. */
export type Destino = 'endereco' | 'plano';
const PEDIDO = 'destino-configuracoes';
let pedido: Destino | null = null;

/** Chame antes de abrir as Configurações. Também funciona com elas já abertas. */
export function pedirDestino(destino: Destino): void {
  pedido = destino;
  window.dispatchEvent(new Event(PEDIDO));
}

/** Leva a tela até `alvo()` quando este destino foi pedido e o conteúdo já carregou. */
export function useDestino(destino: Destino, pronto: boolean, alvo: () => HTMLElement | null | undefined): void {
  const buscar = useRef(alvo);
  useEffect(() => { buscar.current = alvo; });
  useEffect(() => {
    if (!pronto) return;
    const chegar = () => {
      const elemento = pedido === destino ? buscar.current() : null;
      if (!elemento) return;
      pedido = null;
      elemento.scrollIntoView({ block: 'center' });
      elemento.focus({ preventScroll: true });
      // Destaque breve, para a pessoa localizar o cartão.
      elemento.animate?.([{ boxShadow: '0 0 0 4px rgb(234 88 12 / .55)' }, { boxShadow: '0 0 0 4px rgb(234 88 12 / 0)' }], { duration: 1800, easing: 'ease-in' });
    };
    chegar();
    window.addEventListener(PEDIDO, chegar);
    return () => window.removeEventListener(PEDIDO, chegar);
  }, [destino, pronto]);
}
