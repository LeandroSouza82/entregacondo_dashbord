import { useCallback, useEffect, useState } from 'react';
import { carregarAlertasTeste, MOTIVOS, verificarAlertaTeste, type AlertaTeste } from '../../features/suporte/alertasTeste';
import { quando } from '../../features/suporte/relatos';
import { formatarTelefone } from '../routing/SavedContactsPicker';
import { BOTAO_CLARO, BOTAO_ESCURO, CARTAO } from '../routing/nova-rota/estilos';

const dia = (data: string) => new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone: 'America/Sao_Paulo' }).format(new Date(data));

function Alerta({ alerta: a, onAtualizado }: { alerta: AlertaTeste; onAtualizado: () => void }) {
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const motivo = MOTIVOS[a.motivo];
  async function verificar() {
    setOcupado(true); setErro('');
    try { await verificarAlertaTeste(a.id, !a.verificado); onAtualizado(); } catch (e) { setErro((e as Error).message); setOcupado(false); }
  }
  return (
    <li data-alerta={a.id} className={`${CARTAO} flex flex-col gap-3 p-5 text-[15px] text-navy-800 sm:px-[22px]`}>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1"><strong>{motivo.nome}</strong><span className="text-sm text-[#55657C]">{quando(a.criado_em)}</span></p>
      <p>{motivo.texto}{a.detalhe && <> <strong className="break-words">{a.detalhe}</strong></>}</p>
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div className="min-w-0"><dt className="text-[#55657C]">Empresa nova</dt><dd className="break-words"><strong>{a.empresa}</strong>{a.email && <span className="block">{a.email}</span>}{a.celular && <span className="block">{formatarTelefone(`55${a.celular}`)}</span>}{a.teste_fim && <span className="block">Teste até {dia(a.teste_fim)}</span>}</dd></div>
        {(a.anterior || a.motivo === 'cnpj_raiz') && <div className="min-w-0"><dt className="text-[#55657C]">Empresa anterior</dt><dd className="break-words"><strong>{a.anterior || 'Conta excluída'}</strong>{a.anterior_email && <span className="block">{a.anterior_email}</span>}{a.anterior_teste_fim && <span className="block">Teste até {dia(a.anterior_teste_fim)}</span>}</dd></div>}
      </dl>
      {erro && <p role="alert" className="font-semibold text-red-700">{erro}</p>}
      <button type="button" disabled={ocupado} onClick={() => void verificar()} className={`${a.verificado ? BOTAO_CLARO : BOTAO_ESCURO} self-start`}>{a.verificado ? 'Reabrir' : 'Marcar como verificado'}</button>
    </li>
  );
}

/** Possíveis repetições do teste grátis. Apenas informa: nenhuma empresa é bloqueada por um alerta. */
export function TrialAlerts() {
  const [verificados, setVerificados] = useState(false);
  const [dados, setDados] = useState<{ verificados: boolean; lista: AlertaTeste[] } | null>(null);
  const [erro, setErro] = useState('');
  const [revisao, setRevisao] = useState(0);
  const recarregar = useCallback(() => setRevisao(n => n + 1), []);
  useEffect(() => {
    let ativo = true;
    carregarAlertasTeste(verificados).then(lista => { if (ativo) { setDados({ verificados, lista }); setErro(''); } }).catch((e: Error) => { if (ativo) setErro(e.message); });
    return () => { ativo = false; };
  }, [verificados, revisao]);
  const lista = dados?.verificados === verificados ? dados.lista : null;
  return (
    <section aria-label="Alertas do teste grátis" className="flex flex-col gap-4">
      <p className="text-[15px] text-[#55657C]">Um alerta não comprova fraude e não bloqueia a empresa: um motorista pode trabalhar para mais de uma.</p>
      <div role="group" aria-label="Situação" className="flex flex-wrap gap-2.5">
        {[false, true].map(v => <button key={String(v)} type="button" aria-pressed={verificados === v} onClick={() => setVerificados(v)} className={verificados === v ? BOTAO_ESCURO : BOTAO_CLARO}>{v ? 'Verificados' : 'Pendentes'}</button>)}
        <button type="button" onClick={recarregar} className={BOTAO_CLARO}>Atualizar</button>
      </div>
      {erro ? <p role="alert" className="font-semibold text-red-700">{erro}</p>
        : !lista ? <p role="status" className="text-[#55657C]">Carregando…</p>
        : !lista.length ? <p className={`${CARTAO} p-5 text-[#55657C]`}>{verificados ? 'Nenhum alerta verificado.' : 'Nenhum alerta pendente.'}</p>
        : <ul className="flex flex-col gap-4">{lista.map(a => <Alerta key={`${a.id}-${a.verificado}`} alerta={a} onAtualizado={recarregar} />)}</ul>}
    </section>
  );
}
