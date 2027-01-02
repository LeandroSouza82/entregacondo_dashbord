import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { PontoParada } from '../../../types/logistics';
import { moverItem, posicaoArrastada } from '../../../features/routes/utils/ordemParadas';
import { CARTAO } from './estilos';
import { StopEditForm, type CartoriosDaRota, type DadosParada } from './StopEditForm';
import { StopRow } from './StopRow';

export function StopList({ paradas, empresaId, cartoriosDaRota, onOrdem, onSalvar, onRemover, onCondicoes }: {
  paradas: PontoParada[];
  empresaId: string;
  cartoriosDaRota: CartoriosDaRota;
  /** Nova ordem escolhida à mão, pelos ids. */
  onOrdem: (ids: string[]) => void;
  onSalvar: (id: string, dados: DadosParada) => Promise<string | null>;
  onRemover: (id: string) => void;
  onCondicoes: (id: string) => void;
}) {
  const lista = useRef<HTMLOListElement>(null);
  const segurando = useRef<string | null>(null);
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [edicao, setEdicao] = useState<{ id: string; celular: boolean } | null>(null);

  const mover = (id: string, para: number) => {
    const ids = paradas.map(p => p.id);
    const nova = moverItem(ids, ids.indexOf(id), para);
    if (nova !== ids) onOrdem(nova);
  };
  const soltar = () => { segurando.current = null; setArrastando(null); };

  const alcaDe = (id: string, indice: number) => ({
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
      if (e.button !== 0) return;
      segurando.current = id;
      e.currentTarget.setPointerCapture(e.pointerId);
      setEdicao(null);
      setArrastando(id);
    },
    onPointerMove: (e: PointerEvent<HTMLButtonElement>) => {
      const ativo = segurando.current;
      if (!ativo || !lista.current) return;
      const de = paradas.findIndex(p => p.id === ativo);
      const linhas = [...lista.current.querySelectorAll('[data-parada]')].map(el => el.getBoundingClientRect());
      const para = posicaoArrastada(de, e.clientY, linhas);
      if (para !== de) mover(ativo, para);
    },
    onPointerUp: soltar,
    onPointerCancel: soltar,
    onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault();
      const para = indice + (e.key === 'ArrowUp' ? -1 : 1);
      mover(id, para);
      // O foco acompanha a parada, para dar para apertar a seta várias vezes.
      requestAnimationFrame(() => lista.current?.querySelectorAll<HTMLButtonElement>('[data-alca]')[para]?.focus());
    },
  });

  return (
    <section className={`${CARTAO} px-5 pb-2 pt-5`}>
      <h2 className="text-lg font-extrabold text-navy-800">Paradas da rota ({paradas.length})</h2>
      {paradas.length === 0 && <p className="pb-4 pt-2 text-sm text-[#55657C]">Nenhuma parada ainda. Adicione a primeira acima.</p>}
      {paradas.length > 1 && <p className="mt-1 text-[13.5px] text-[#55657C]">Segure nos pontinhos e arraste para mudar a ordem.</p>}
      <ol ref={lista} className="mt-3">
        {paradas.map((p, i) => {
          const editando = edicao?.id === p.id;
          return (
            // Chave pela posição: o botão que o dedo segura não pode sair do lugar durante o arraste.
            <StopRow key={i} parada={p} numero={i + 1} arrastando={arrastando === p.id} editando={editando}
              coletaOrigem={paradas.find(c => c.id === p.coletaOrigemId)?.nomeLocal}
              onEditar={(celular = false) => setEdicao(editando ? null : { id: p.id, celular })}
              onRemover={() => onRemover(p.id)} alca={alcaDe(p.id, i)}>
              {editando && (
                <StopEditForm key={p.id} parada={p} empresaId={empresaId} cartoriosDaRota={cartoriosDaRota} focarCelular={edicao.celular}
                  onSalvar={async dados => {
                    const erro = await onSalvar(p.id, dados);
                    if (!erro) setEdicao(null);
                    return erro;
                  }}
                  onFechar={() => setEdicao(null)} onCondicoes={() => { setEdicao(null); onCondicoes(p.id); }} />
              )}
            </StopRow>
          );
        })}
      </ol>
    </section>
  );
}
