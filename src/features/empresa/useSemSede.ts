import { useEffect, useState } from 'react';
import { carregarSede } from './sede';

/** null enquanto não há resposta do servidor: falha de internet não gera lembrete nem marca o passo como feito. */
export function useSemSede(empresaId: string): boolean | null {
  const [resposta, setResposta] = useState<{ empresaId: string; semSede: boolean } | null>(null);
  useEffect(() => {
    if (!empresaId) return;
    let ativo = true;
    carregarSede(empresaId).then(sede => { if (ativo) setResposta({ empresaId, semSede: !sede }); }).catch(() => { /* tenta na próxima visita */ });
    return () => { ativo = false; };
  }, [empresaId]);
  return resposta?.empresaId === empresaId ? resposta.semSede : null;
}
