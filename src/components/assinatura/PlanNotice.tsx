import { useState } from 'react';
import { X } from 'lucide-react';
import { PRECO_PLANO, type SituacaoPlano } from '../../features/assinatura/situacao';
import { abrirRelato } from '../../features/suporte/relatos';
import type { AcaoCartao, Recado } from '../../features/assinatura/useAssinatura';

const TOM = {
  neutro: 'border-[#E5E9F0] bg-white', verde: 'border-[#E5E9F0] bg-white', amarelo: 'border-amber-200 bg-amber-50', vermelho: 'border-red-200 bg-red-50',
} as const;
const TITULO = { neutro: 'text-navy-800', verde: 'text-emerald-800', amarelo: 'text-amber-900', vermelho: 'text-red-800' } as const;
const RECADO = { ok: 'text-emerald-800', info: 'text-navy-800', erro: 'text-red-800' } as const;
const BOTAO = 'min-h-12 w-full rounded-xl border-2 border-terracotta-600 px-4 py-2 text-left text-sm font-bold disabled:opacity-50 sm:w-60 ';
const LINK = 'min-h-11 text-[13px] font-bold text-terracotta-700 underline-offset-4 hover:underline disabled:opacity-50';
const LINK_SECUNDARIO = LINK.replace('text-terracotta-700', 'text-slate-600');

function BotaoPagar({ nome, preco, destaque, onClick, disabled }: { nome: string; preco: string; destaque?: boolean; onClick: () => void; disabled: boolean }) {
  return <button type="button" onClick={onClick} disabled={disabled} className={BOTAO + (destaque ? 'bg-terracotta-600 text-white hover:bg-terracotta-700' : 'bg-white text-terracotta-700 hover:bg-terracotta-50')}>
    <span className="block">{nome}</span><span className="block text-[13px] font-medium">{preco}</span>
  </button>;
}

/** Aviso do plano: uma situação, até dois jeitos de pagar e o resto em links discretos. */
export function PlanNotice({ situacao, emCartao, ocupado, recado, onPix, onCartao, onConferir, onTrocar, onCancelar }: {
  situacao: SituacaoPlano; emCartao: boolean; ocupado: AcaoCartao | null; recado: Recado | null;
  onPix: () => void; onCartao: () => void; onConferir: () => void; onTrocar: () => void; onCancelar: () => void;
}) {
  const [detalhes, setDetalhes] = useState(false);
  const [escolhendo, setEscolhendo] = useState(false);
  const aberto = emCartao || detalhes;
  const discreto = situacao.discreto && !emCartao && !escolhendo && !recado;
  // Com dias de sobra, quem abriu as opções pode recolhê-las. Perto do fim ou vencido, o aviso fica aberto.
  const recolhivel = situacao.discreto && !emCartao && escolhendo && !recado;
  const recolher = () => { setEscolhendo(false); setDetalhes(false); };
  const caixa = `text-slate-700 outline-none ${emCartao ? 'rounded-2xl border p-5 sm:px-[22px]' : `border-b px-4 sm:px-8 ${discreto ? 'py-1' : 'py-4'}`} ${TOM[situacao.tom]}`;

  if (discreto) return (
    <section id="assinatura" aria-label="Assinatura da empresa" className={caixa}>
      <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-x-4">
        <p className="text-sm font-semibold text-navy-800">{situacao.titulo}</p>
        <button type="button" onClick={() => setEscolhendo(true)} className={LINK}>{situacao.cartao || situacao.pix ? 'Escolher plano' : 'Ver plano'}</button>
      </div>
    </section>
  );

  return (
    <section id="assinatura" tabIndex={-1} aria-label="Assinatura da empresa" className={caixa}>
      {recolhivel && <button type="button" onClick={recolher} disabled={ocupado !== null} className="float-right -mr-2 -mt-2 ml-2 flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-[13px] font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-50"><X aria-hidden="true" className="h-4 w-4" />Fechar</button>}
      {emCartao && <h2 className="mb-3 text-[17px] font-extrabold text-navy-800">Plano</h2>}
      <div className={`mx-auto flex max-w-[1400px] flex-col gap-3 ${emCartao ? '' : 'lg:flex-row lg:items-center lg:justify-between lg:gap-8'}`}>
        <div className="min-w-0">
          <p className={`text-base font-extrabold ${TITULO[situacao.tom]}`}>{situacao.titulo}</p>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed">{situacao.texto}</p>
        </div>
        {(situacao.pix || situacao.cartao || situacao.trocar) && <div className="flex flex-shrink-0 flex-col gap-2.5 sm:flex-row sm:flex-wrap">
          {situacao.pix && <BotaoPagar destaque nome="Pagar com Pix" preco={`${PRECO_PLANO} por 1 mês`} onClick={onPix} disabled={ocupado !== null} />}
          {situacao.cartao && <BotaoPagar nome={ocupado === 'cartao' ? 'Abrindo…' : 'Assinar no cartão'} preco={`${PRECO_PLANO} todo mês`} onClick={onCartao} disabled={ocupado !== null} />}
          {situacao.trocar && <BotaoPagar destaque={!situacao.pix} nome="Cadastrar outro cartão" preco={`${PRECO_PLANO} todo mês`} onClick={onTrocar} disabled={ocupado !== null} />}
        </div>}
      </div>
      <div className="mx-auto max-w-[1400px]">
        {recado && <p role={recado.tipo === 'erro' ? 'alert' : 'status'} className={`mt-3 text-sm font-semibold ${RECADO[recado.tipo]}`}>{recado.texto}</p>}
        <div className="-mb-2 mt-1 flex flex-wrap gap-x-6">
          {situacao.conferir && <button type="button" onClick={onConferir} disabled={ocupado !== null} className={LINK}>{ocupado === 'conferir' ? 'Conferindo…' : 'Já paguei'}</button>}
          {emCartao && situacao.gerenciar && !situacao.trocar && <button type="button" onClick={onTrocar} disabled={ocupado !== null} className={LINK}>Trocar cartão</button>}
          {emCartao && situacao.gerenciar && <button type="button" onClick={onCancelar} disabled={ocupado !== null} className={LINK_SECUNDARIO}>Cancelar assinatura</button>}
          {(situacao.cartao || situacao.pix || situacao.trocar) && <button type="button" onClick={() => abrirRelato('pagamento')} className={LINK_SECUNDARIO}>Relatar problema no pagamento</button>}
          {!emCartao && <button type="button" aria-expanded={detalhes} onClick={() => setDetalhes(valor => !valor)} className={LINK}>{detalhes ? 'Ocultar detalhes' : 'Ver detalhes do plano'}</button>}
        </div>
        {aberto && <ul className="mt-3 max-w-3xl space-y-1.5 text-[13px] leading-relaxed text-slate-600">{situacao.detalhes.map(linha => <li key={linha}>{linha}</li>)}</ul>}
      </div>
    </section>
  );
}
