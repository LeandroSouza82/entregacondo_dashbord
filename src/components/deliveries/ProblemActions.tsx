import { nomeCurto } from '../../lib/nomeCurto';
import { useState } from 'react';
import type { MotoristaDaLista } from '../../features/deliveries/carregarEntregas';
import { BOTAO_CLARO, CAMPO } from '../routing/nova-rota/estilos';

const VOLTAR = 'min-h-12 px-3 text-[14.5px] font-bold text-[#55657C] hover:text-navy-800';
const LINHA = 'flex flex-col gap-2.5 sm:flex-row sm:flex-wrap';

interface Props {
  nome: string;
  motoristas: MotoristaDaLista[]; // o da entrega vem primeiro
  onTentar: (motorista: MotoristaDaLista) => Promise<void>;
  onOutraRota: () => void;
  onCancelar: () => Promise<void>;
}

export function ProblemActions({ nome, motoristas, onTentar, onOutraRota, onCancelar }: Props) {
  const [passo, setPasso] = useState<'inicio' | 'tentar' | 'cancelar'>('inicio');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  async function executar(acao: () => void | Promise<void>) {
    setErro(''); setOcupado(true);
    try { await acao(); } catch (e) { setErro((e as Error).message); setOcupado(false); }
  }
  const mudar = (p: typeof passo) => { setErro(''); setPasso(p); };
  const nomes = motoristas.map(m => m.nome);

  return (
    <div className="flex flex-col gap-2.5">
      {passo === 'inicio' && (
        <div className={LINHA}>
          <button type="button" onClick={() => mudar('tentar')} className={BOTAO_CLARO}>Tentar novamente</button>
          <button type="button" onClick={() => mudar('cancelar')} className={`${BOTAO_CLARO} !text-red-800`}>Cancelar entrega</button>
        </div>
      )}
      {passo === 'tentar' && (
        <>
          <strong className="text-[15px]">Quando tentar novamente?</strong>
          <div className={LINHA}>
            {motoristas.slice(0, 3).map(m => <button key={m.id} type="button" disabled={ocupado} onClick={() => void executar(() => onTentar(m))} className={BOTAO_CLARO}>Agora, com {nomeCurto(m.nome, nomes)}</button>)}
            {motoristas.length > 3 && (
              <select aria-label="Enviar agora com outro motorista" value="" disabled={ocupado} className={`${CAMPO} sm:!w-56`}
                onChange={e => { const m = motoristas.find(x => x.id === e.target.value); if (m) void executar(() => onTentar(m)); }}>
                <option value="">Outro motorista</option>
                {motoristas.slice(3).map(m => <option key={m.id} value={m.id}>{m.nome}</option>)}
              </select>
            )}
            <button type="button" disabled={ocupado} onClick={() => void executar(onOutraRota)} className={BOTAO_CLARO}>Outro dia: incluir na Nova rota</button>
            <button type="button" disabled={ocupado} onClick={() => mudar('inicio')} className={VOLTAR}>Voltar</button>
          </div>
        </>
      )}
      {passo === 'cancelar' && (
        <>
          <strong className="text-[15px]">Cancelar a entrega de {nome}?</strong>
          <div className={LINHA}>
            <button type="button" disabled={ocupado} onClick={() => void executar(onCancelar)} className="min-h-12 rounded-[10px] bg-red-800 px-5 text-[14.5px] font-bold text-white hover:bg-red-900 disabled:opacity-50">Sim, cancelar</button>
            <button type="button" disabled={ocupado} onClick={() => mudar('inicio')} className={BOTAO_CLARO}>Não, voltar</button>
          </div>
        </>
      )}
      {erro && <p role="alert" className="font-semibold text-red-800">{erro}</p>}
    </div>
  );
}
