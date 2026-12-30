import { semSinalHa, type Andamento, type Equipe } from '../../../features/inicio/resumoInicio';
import { CARTAO } from '../../routing/nova-rota/estilos';

const COR = { entregues: 'bg-[#15803D]', com_problema: 'bg-red-700', a_caminho: 'bg-[#D3DBE6]', canceladas: 'bg-slate-400', reenviadas: 'bg-slate-400' };
const iniciais = (nome: string) => { const p = nome.split(/\s+/).filter(Boolean); return (p.length > 1 ? p[0][0] + p[p.length - 1][0] : nome.slice(0, 2)).toUpperCase(); };
const nomes = (lista: string[]) => new Intl.ListFormat('pt-BR').format(lista);
const paradas = (n: number) => `${n} ${n === 1 ? 'parada' : 'paradas'}`;

function Cartao({ andamento: { motorista, paradas: lista, visitadas, proxima }, noMapa, onMapa }: { andamento: Andamento; noMapa: boolean; onMapa?: () => void }) {
  const sumido = semSinalHa(motorista.localizacao_atualizada_em);
  return (
    <article data-motorista={motorista.id} className={`${CARTAO} flex flex-col gap-3.5 p-5`}>
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-navy-100 text-sm font-extrabold text-navy-700">{iniciais(motorista.nome)}</span>
        <span className="flex min-w-0 flex-1 flex-col"><strong className="truncate text-base">{motorista.nome}</strong><span className="truncate text-sm text-[#55657C]">{motorista.veiculo_modelo || 'Veículo não informado'}</span></span>
        <strong className="shrink-0 text-[15px]">{visitadas} de {lista.length} {lista.length === 1 ? 'visitada' : 'visitadas'}</strong>
      </div>
      <div aria-hidden="true" className={`flex ${lista.length > 15 ? 'gap-px' : 'gap-1.5'}`}>{lista.map((p, i) => <span key={i} className={`h-2 flex-1 rounded-full ${COR[p]}`} />)}</div>
      {sumido !== '' && <p className="text-sm font-semibold text-[#7A4A06]">{sumido ? `Sem sinal há ${sumido}` : 'Ainda não enviou a posição'}</p>}
      <div className="flex items-end justify-between gap-3">
        <span className="flex min-w-0 flex-col gap-0.5"><span className="text-[13px] text-[#55657C]">Próxima parada</span><strong className="text-[15px]">{proxima || 'Todas visitadas'}</strong></span>
        {onMapa && <button type="button" aria-pressed={noMapa} onClick={onMapa} className="min-h-11 shrink-0 text-sm font-bold text-terracotta-700 underline-offset-4 hover:underline">{noMapa ? 'Ver todas as rotas' : 'Ver só esta rota'}</button>}
      </div>
    </article>
  );
}

export function DriversOnRoad({ equipe, noMapa, onMapa, onConvidar }: { equipe: Equipe; noMapa: string; onMapa: (id: string) => void; onConvidar: () => void }) {
  const { naRua, esperandoSair, semRota } = equipe;
  const ninguem = !naRua.length && !esperandoSair.length && !semRota.length;
  return (
    <section aria-label="Motoristas na rua agora" className="flex flex-col gap-3.5">
      <h2 className="mt-1 text-[17px] font-extrabold">Motoristas na rua agora</h2>
      {naRua.map(a => <Cartao key={a.motorista.id} andamento={a} noMapa={noMapa === a.motorista.id} onMapa={naRua.length > 1 ? () => onMapa(noMapa === a.motorista.id ? '' : a.motorista.id) : undefined} />)}
      {(!naRua.length || esperandoSair.length > 0 || semRota.length > 0) && (
        <div className={`${CARTAO} flex flex-col gap-1.5 px-5 py-4 text-[14.5px]`}>
          {!naRua.length && !ninguem && <p className="font-bold">Ninguém está em rota agora.</p>}
          {ninguem && <><p className="font-bold">Você ainda não tem motoristas.</p><button type="button" onClick={onConvidar} className="min-h-11 self-start font-bold text-terracotta-700 underline-offset-4 hover:underline">Convidar motorista</button></>}
          {esperandoSair.length > 0 && <p><span className="text-[#55657C]">Ainda não saiu:</span> {nomes(esperandoSair.map(a => `${a.motorista.nome} (${paradas(a.paradas.length)})`))}</p>}
          {semRota.length > 0 && <p><span className="text-[#55657C]">Sem rota:</span> {nomes(semRota.map(m => m.nome))}</p>}
        </div>
      )}
    </section>
  );
}
