import { useEffect, useState } from 'react';
import { carregarSede } from './sede';

/** true só quando o servidor confirma que a empresa não tem endereço. Falha de internet não gera lembrete. */
export function useSemSede(empresaId: string): boolean {
  const [semSede, setSemSede] = useState('');
  useEffect(() => {
    if (!empresaId) return;
    let ativo = true;
    carregarSede(empresaId).then(sede => { if (ativo) setSemSede(sede ? '' : empresaId); }).catch(() => { /* tenta na próxima visita */ });
    return () => { ativo = false; };
  }, [empresaId]);
  return Boolean(empresaId) && semSede === empresaId;
}
