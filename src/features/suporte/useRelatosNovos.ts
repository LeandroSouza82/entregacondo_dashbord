import { useEffect, useState } from 'react';
import { contarRelatosNovos, RELATOS_MUDARAM } from './relatos';

const INTERVALO_MS = 120_000;

/** Quantidade de relatos aguardando o suporte; null para quem é cliente. Clientes consultam uma única vez. */
export function useRelatosNovos(): number | null {
  const [novos, setNovos] = useState<number | null>(null);
  useEffect(() => {
    let ativo = true;
    let relogio: ReturnType<typeof setTimeout>;
    async function contar() {
      clearTimeout(relogio);
      const total = await contarRelatosNovos().catch(() => null);
      if (!ativo) return;
      setNovos(total);
      if (total !== null) relogio = setTimeout(contar, INTERVALO_MS);
    }
    void contar();
    window.addEventListener(RELATOS_MUDARAM, contar);
    return () => { ativo = false; clearTimeout(relogio); window.removeEventListener(RELATOS_MUDARAM, contar); };
  }, []);
  return novos;
}
