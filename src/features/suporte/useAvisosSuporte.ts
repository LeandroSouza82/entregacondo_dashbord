import { useEffect, useState } from 'react';
import { contarAlertasTeste } from './alertasTeste';
import { contarRelatosNovos, RELATOS_MUDARAM, relatosNovos } from './relatos';

const INTERVALO_MS = 120_000;
export type AvisosSuporte = { relatos: number; alertas: number };

/** Selo do menu: soma dos avisos e a descrição para leitores de tela. null quando não há nada novo. */
export function seloSuporte(avisos: AvisosSuporte | null): { text: string; label: string } | null {
  if (!avisos || !(avisos.relatos + avisos.alertas)) return null;
  const partes = [avisos.relatos && relatosNovos(avisos.relatos), avisos.alertas && (avisos.alertas === 1 ? '1 alerta novo' : `${avisos.alertas} alertas novos`)];
  return { text: String(avisos.relatos + avisos.alertas), label: partes.filter(Boolean).join(' e ') };
}

/** O que aguarda o suporte; null para quem é cliente. Clientes consultam uma única vez. */
export function useAvisosSuporte(): AvisosSuporte | null {
  const [avisos, setAvisos] = useState<AvisosSuporte | null>(null);
  useEffect(() => {
    let ativo = true;
    let relogio: ReturnType<typeof setTimeout>;
    async function contar() {
      clearTimeout(relogio);
      const relatos = await contarRelatosNovos().catch(() => null);
      const alertas = relatos === null ? 0 : await contarAlertasTeste().catch(() => 0);
      if (!ativo) return;
      setAvisos(relatos === null ? null : { relatos, alertas });
      if (relatos !== null) relogio = setTimeout(contar, INTERVALO_MS);
    }
    void contar();
    window.addEventListener(RELATOS_MUDARAM, contar);
    return () => { ativo = false; clearTimeout(relogio); window.removeEventListener(RELATOS_MUDARAM, contar); };
  }, []);
  return avisos;
}
