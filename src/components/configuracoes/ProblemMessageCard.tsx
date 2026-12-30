import { useEffect, useState } from 'react';
import { carregarMensagemProblema, mensagemProblemaPadrao, salvarMensagemProblema } from '../../features/empresa/mensagemProblema';
import { BOTAO_CLARO, CAMPO, ROTULO } from '../routing/nova-rota/estilos';
import { SettingsCard } from './SettingsCard';

export function ProblemMessageCard({ empresaId, empresa }: { empresaId: string; empresa: string }) {
  const padrao = mensagemProblemaPadrao(empresa);
  const [propria, setPropria] = useState<string | null>(null); // null: segue o padrão, inclusive se o nome da empresa mudar
  const [estado, setEstado] = useState<'carregando' | 'pronto' | 'falhou'>('carregando');
  useEffect(() => {
    let ativo = true;
    if (!empresaId) return;
    carregarMensagemProblema(empresaId)
      .then(m => { if (ativo) { setPropria(m || null); setEstado('pronto'); } })
      .catch(() => { if (ativo) setEstado('falhou'); });
    return () => { ativo = false; };
  }, [empresaId]);
  const texto = propria ?? padrao;

  return (
    <SettingsCard titulo="Mensagem quando ninguém recebe" texto="É o texto que já vai escrito quando você abre o WhatsApp do cliente." alterado={texto} pronto={estado === 'pronto'}
      onSalvar={() => salvarMensagemProblema(empresaId, texto.trim() === padrao ? '' : texto)}
      extra={propria !== null && propria !== padrao && <button type="button" onClick={() => setPropria(null)} className={BOTAO_CLARO}>Usar o texto padrão</button>}>
      <label className={ROTULO}>Texto da mensagem<textarea rows={5} maxLength={600} value={texto} disabled={estado !== 'pronto'} onChange={e => setPropria(e.target.value)} className={`${CAMPO} !h-auto py-3 leading-relaxed`} /></label>
      {estado === 'falhou' && <p role="alert" className="font-semibold text-red-700">Não foi possível carregar a mensagem. Atualize a página.</p>}
    </SettingsCard>
  );
}
