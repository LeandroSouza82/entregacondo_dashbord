import { useCallback, useEffect, useState } from 'react';
import { BOTAO_CLARO } from '../../../components/routing/nova-rota/estilos';
import { consultarEstatisticasFilaLimpeza, processarFilaLimpezaStorage, retomarLimpezaFalha, type EstatisticasFilaLimpeza, type ResultadoProcessamentoFila } from '../services/processarFilaLimpezaStorage';

/** Apaga de vez as fotos e documentos que já foram trocados ou descartados. */
export function FileCleanupPanel() {
  const [fila, setFila] = useState<EstatisticasFilaLimpeza | null>(null);
  const [resultado, setResultado] = useState<ResultadoProcessamentoFila | null>(null);
  const [mensagem, setMensagem] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const conferir = useCallback(() => consultarEstatisticasFilaLimpeza().then(setFila).catch(() => setFila(null)), []);
  useEffect(() => { void conferir(); }, [conferir]);

  async function executar(acao: () => Promise<string>) {
    setOcupado(true); setMensagem('');
    try { setMensagem(await acao()); } catch (e) { setMensagem(e instanceof Error ? e.message : 'Não foi possível limpar agora.'); }
    await conferir();
    setOcupado(false);
  }
  const limpar = () => executar(async () => {
    const r = await processarFilaLimpezaStorage(15);
    setResultado(r);
    return `${r.sucessosCompletos} ${r.sucessosCompletos === 1 ? 'arquivo apagado' : 'arquivos apagados'}.${r.removidosFisicoPendenteConfirmacao ? ` ${r.removidosFisicoPendenteConfirmacao} aguardando confirmação.` : ''}`;
  });
  const falhas = resultado?.itens.filter(i => i.statusFinal === 'falhou') ?? [];

  return (
    <details className="max-w-xl rounded-2xl border border-[#E5E9F0] bg-white px-5 text-[15px] text-navy-800">
      <summary className="min-h-12 cursor-pointer py-3.5 font-bold">Limpeza de arquivos antigos</summary>
      <div className="flex flex-col gap-3 pb-5">
        <p className="text-[#55657C]">Fotos e documentos de veículos que já foram trocados.</p>
        {fila && <p>Esperando limpeza: <strong>{fila.pendentes + fila.emProcessamento}</strong>. Com falha: <strong>{fila.falhas}</strong>.</p>}
        <button type="button" disabled={ocupado} onClick={() => void limpar()} className={`${BOTAO_CLARO} self-start`}>{ocupado ? 'Aguarde...' : 'Limpar agora'}</button>
        {mensagem && <p role="status" className="font-semibold">{mensagem}</p>}
        {falhas.map(f => <p key={f.filaId} className="flex flex-wrap items-center gap-2 text-sm"><span className="break-all">{f.storagePath}</span><button type="button" disabled={ocupado} onClick={() => void executar(async () => { await retomarLimpezaFalha(f.filaId); return 'Arquivo voltou para a fila.'; })} className="min-h-11 font-bold underline">Tentar de novo</button></p>)}
      </div>
    </details>
  );
}
