import { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { obterChipsCustomizados, removerChipCustomizado, salvarChipCustomizado } from '../../../features/routes/services/chipsCustomizadosStorage';
import { BALANCETE, GRUPOS_OBSERVACOES, alternarObservacao, mesDoBalancete, mesesBalancete, semAcento, temObservacao, trocarMesBalancete } from '../../../features/routes/services/observacoes';
import { BOTAO_ESCURO, CAMPO } from './estilos';

/** Lista de observações: abre abaixo do campo no computador e sobe da base da tela no celular. */
export function ObservationSheet({ valor, onChange, onClose }: { valor: string; onChange: (valor: string) => void; onClose: () => void }) {
  const [busca, setBusca] = useState('');
  const [proprias, setProprias] = useState(obterChipsCustomizados);
  const meses = useMemo(() => mesesBalancete(), []);
  const mes = mesDoBalancete(valor) ?? meses[0].valor;

  useEffect(() => {
    const fechar = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', fechar);
    return () => document.removeEventListener('keydown', fechar);
  }, [onClose]);

  const todos = [{ nome: 'Criadas por você', itens: proprias }, ...GRUPOS_OBSERVACOES];
  const termo = semAcento(busca);
  const grupos = todos.map(g => ({ ...g, itens: g.itens.filter(i => semAcento(i).includes(termo)) })).filter(g => g.itens.length);
  const existe = todos.some(g => g.itens.some(i => semAcento(i) === termo));
  const escolhidas = todos.reduce((n, g) => n + g.itens.filter(i => temObservacao(valor, i)).length, 0);

  const criar = () => {
    // A vírgula separa os itens no texto, então não pode fazer parte do nome.
    const nova = busca.replaceAll(',', ' ').replace(/\s+/g, ' ').trim();
    setProprias(salvarChipCustomizado(nova));
    if (!temObservacao(valor, nova)) onChange(alternarObservacao(valor, nova, mes));
    setBusca('');
  };

  return (
    <>
      <div aria-hidden="true" onClick={onClose} className="fixed inset-0 z-[45] bg-navy-800/55 lg:bg-transparent" />
      <div role="dialog" aria-label="Observações para o motorista"
        className="fixed inset-x-0 bottom-0 top-[12%] z-50 flex flex-col overflow-hidden rounded-t-[20px] bg-white shadow-2xl lg:absolute lg:bottom-auto lg:top-[calc(100%+8px)] lg:max-h-[460px] lg:rounded-2xl lg:border lg:border-[#D3DBE6]">
        <div className="space-y-2.5 border-b border-[#E5E9F0] px-[18px] pb-3 pt-4">
          <p className="text-base font-bold text-navy-800">O que o motorista precisa saber?</p>
          <input aria-label="Buscar observação" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar ou criar uma nova" autoComplete="off" className={CAMPO} />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-[18px] pb-3.5">
          {grupos.map(grupo => (
            <div key={grupo.nome}>
              <h3 className="mb-1 mt-3.5 text-[13.5px] font-bold text-[#55657C]">{grupo.nome}</h3>
              {grupo.nome === 'Documentos' && temObservacao(valor, BALANCETE) && (
                <label className="my-1.5 flex flex-wrap items-center gap-2.5 rounded-[10px] bg-surface px-3.5 py-2.5 text-sm font-bold text-navy-800">
                  Balancete de qual mês?
                  <select value={mes} onChange={e => onChange(trocarMesBalancete(valor, e.target.value))} className="h-11 rounded-[10px] border border-[#B9C4D3] bg-white px-2.5 text-[15px] font-medium">
                    {!meses.some(m => m.valor === mes) && <option value={mes}>{mes}</option>}
                    {meses.map(m => <option key={m.valor} value={m.valor}>{m.rotulo}</option>)}
                  </select>
                </label>
              )}
              <div className="grid grid-cols-[repeat(auto-fill,minmax(190px,1fr))] gap-x-4">
                {grupo.itens.map(item => (
                  <div key={item} className="flex items-center">
                    <label className="flex min-h-[46px] flex-1 cursor-pointer items-center gap-3 text-[15px] font-semibold text-navy-800">
                      <input type="checkbox" checked={temObservacao(valor, item)} onChange={() => onChange(alternarObservacao(valor, item, mes))} className="h-[21px] w-[21px] shrink-0 accent-navy-800" />
                      {item}
                    </label>
                    {grupo.nome === 'Criadas por você' && (
                      <button type="button" onClick={() => setProprias(removerChipCustomizado(item))} aria-label={`Tirar ${item} da lista`} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] text-[#55657C] hover:bg-slate-100">
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
          {termo.length > 1 && !existe && (
            <button type="button" onClick={criar} className="mt-3.5 min-h-12 w-full rounded-[10px] border border-[#B9C4D3] px-4 text-[14.5px] font-bold text-navy-800 hover:bg-slate-50">
              Criar "{busca.trim()}" e guardar na lista
            </button>
          )}
        </div>
        <div className="border-t border-[#E5E9F0] px-[18px] pb-[max(12px,env(safe-area-inset-bottom))] pt-3">
          <button type="button" onClick={onClose} className={`${BOTAO_ESCURO} w-full`}>
            {escolhidas ? `Pronto (${escolhidas} ${escolhidas === 1 ? 'escolhida' : 'escolhidas'})` : 'Fechar'}
          </button>
        </div>
      </div>
    </>
  );
}
