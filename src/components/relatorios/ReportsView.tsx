import { useEffect, useMemo, useState } from 'react';
import { loadAttendanceHistory, localHistoryDate, summarizeAttendance, type AttendanceRecord } from '../../features/history/attendanceHistory';
import { carregarQuilometros, type RotaMedida } from '../../features/history/quilometros';
import { atendimentosCsv, barrasDoPeriodo, minutos, motivosDasFalhas, porMotorista } from '../../features/history/relatorio';
import { Numeros } from '../common/Numeros';
import { BOTAO_CLARO, CARTAO } from '../routing/nova-rota/estilos';
import { AttendanceList } from './AttendanceList';
import { DayChart } from './DayChart';
import { DriverTable } from './DriverTable';
import { ReportFilters, type PeriodoRelatorio } from './ReportFilters';

const diasAtras = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return localHistoryDate(d); };
const br = (dia: string) => dia.split('-').reverse().join('/');
const km = (n: number) => `${n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km`;

interface Resultado { consulta: string; registros: AttendanceRecord[]; rotas: RotaMedida[]; erro: string }

export function ReportsView() {
  const hoje = diasAtras(0);
  const [periodo, setPeriodo] = useState<PeriodoRelatorio>('sete');
  const [datas, setDatas] = useState(() => ({ de: `${hoje.slice(0, 8)}01`, ate: hoje }));
  const [motorista, setMotorista] = useState('');
  const [tipo, setTipo] = useState('');
  const [verLista, setVerLista] = useState(false);
  const [revisao, setRevisao] = useState(0);
  const [resultado, setResultado] = useState<Resultado>({ consulta: '', registros: [], rotas: [], erro: '' });

  const de = periodo === 'datas' ? datas.de : diasAtras(periodo === 'sete' ? 6 : 29), ate = periodo === 'datas' ? datas.ate : hoje;
  const consulta = `${de}|${ate}|${revisao}`, carregando = resultado.consulta !== consulta;
  useEffect(() => {
    const controle = new AbortController();
    const [inicio, fim] = consulta.split('|');
    // Trocar as datas no calendário dispara várias mudanças seguidas: espera a última.
    const relogio = setTimeout(() => {
      const quilometros = carregarQuilometros(inicio, fim, controle.signal).catch(e => { if (!controle.signal.aborted) console.warn('[ReportsView] Sem os km das rotas:', e); return []; });
      Promise.all([loadAttendanceHistory(inicio, fim, controle.signal), quilometros])
        .then(([registros, rotas]) => { if (!controle.signal.aborted) setResultado({ consulta, registros, rotas, erro: '' }); })
        .catch(e => { if (!controle.signal.aborted) setResultado({ consulta, registros: [], rotas: [], erro: e instanceof Error ? e.message : 'Não foi possível carregar o relatório.' }); });
    }, 150);
    return () => { clearTimeout(relogio); controle.abort(); };
  }, [consulta]);

  const { registros, rotas, erro } = resultado;
  const motoristas = useMemo(() => [...new Map(registros.map(r => [r.driverId, r.driver] as [string, string]))].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR')), [registros]);
  // Motorista sem atendimento no novo período: volta para todos.
  const filtroMotorista = motoristas.some(([id]) => id === motorista) ? motorista : '';
  const filtrados = useMemo(() => registros.filter(r => (!filtroMotorista || r.driverId === filtroMotorista) && (!tipo || r.type === tipo)), [registros, filtroMotorista, tipo]);
  const resumo = useMemo(() => summarizeAttendance(filtrados), [filtrados]);
  const barras = useMemo(() => barrasDoPeriodo(filtrados, de, ate), [filtrados, de, ate]);
  const motivos = useMemo(() => motivosDasFalhas(filtrados), [filtrados]);
  const economia = rotas.filter(r => !filtroMotorista || r.motoristaId === filtroMotorista).reduce((s, r) => ({ planejado: s.planejado + r.planejado, economizado: s.economizado + r.economizado }), { planejado: 0, economizado: 0 });
  const pronto = !carregando && !erro;
  const nome = motoristas.find(([id]) => id === filtroMotorista)?.[1];

  function baixar() {
    const url = URL.createObjectURL(new Blob([atendimentosCsv(filtrados)], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `relatorio-${de}-a-${ate}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="flex flex-col gap-5 text-navy-800">
      <header>
        <h1 className="text-[28px] font-extrabold tracking-tight">Relatórios</h1>
        <p className="mt-1 text-[15px] text-[#55657C]">Quanto foi entregue, por quem e o que deu errado.</p>
      </header>
      <ReportFilters periodo={periodo} onPeriodo={setPeriodo} de={datas.de} ate={datas.ate} hoje={hoje} onDatas={(a, b) => setDatas({ de: a, ate: b })}
        motorista={filtroMotorista} motoristas={motoristas} onMotorista={setMotorista} tipo={tipo} onTipo={setTipo} />
      {!carregando && erro && (
        <p role="alert" className="flex flex-wrap items-center gap-x-3 rounded-xl bg-red-50 px-4 py-2 text-[14.5px] font-semibold text-red-800">{erro}
          <button type="button" onClick={() => setRevisao(r => r + 1)} className="min-h-11 font-bold underline underline-offset-4">Tentar novamente</button></p>
      )}
      <section aria-label="Resumo do período" aria-busy={carregando} className={`${CARTAO} px-[22px] py-[18px]`}>
        <h2 className="mb-2 text-[17px] font-extrabold">{de === ate ? br(de) : `De ${br(de)} a ${br(ate)}`}{nome && `, ${nome}`}</h2>
        <Numeros itens={[
          { nome: 'atendimentos', valor: pronto ? resumo.total : undefined },
          { nome: 'concluídos', valor: pronto ? resumo.completed : undefined, cor: 'text-[#166534]' },
          { nome: 'não realizados', valor: pronto ? resumo.failed : undefined, cor: pronto && resumo.failed ? 'text-red-700' : '' },
          { nome: 'tempo médio por parada', valor: pronto ? minutos(resumo.average) : undefined },
        ]} />
        {pronto && resumo.forgotten > 0 && <p className="mt-3 border-t border-[#EEF1F5] pt-3 text-[15px] text-[#55657C]">{resumo.forgotten === 1 ? '1 atendimento ficou aberto' : `${resumo.forgotten} atendimentos ficaram abertos`} por mais de 3 horas e não {resumo.forgotten === 1 ? 'entra' : 'entram'} no tempo médio.</p>}
        {pronto && !tipo && economia.planejado > 0 && (
          <p className="mt-3 border-t border-[#EEF1F5] pt-3 text-[15px]">{economia.economizado > 0
            ? <>A rota inteligente economizou <strong className="text-[#166534]">{km(economia.economizado)}</strong> em {km(economia.planejado)} de rotas planejadas.</>
            : <>{km(economia.planejado)} de rotas planejadas.</>}</p>
        )}
      </section>
      {carregando && <p role="status" className="py-4 text-[15px] text-[#55657C]">Carregando o relatório...</p>}
      {pronto && !filtrados.length && <p className={`${CARTAO} px-[22px] py-5 text-[15px] text-[#55657C]`}>Nenhum atendimento neste período{filtroMotorista || tipo ? ' com esses filtros' : ''}.</p>}
      {pronto && filtrados.length > 0 && <>
        <DayChart barras={barras} />
        <div className="grid items-start gap-5 lg:grid-cols-[1.6fr_1fr]">
          <DriverTable linhas={porMotorista(filtrados)} />
          <section aria-label="Motivos das ocorrências" className={`${CARTAO} px-[22px] pb-2.5 pt-5`}>
            <h2 className="mb-2 text-[17px] font-extrabold">Motivos das ocorrências</h2>
            {!motivos.length && <p className="pb-3 text-[15px] text-[#55657C]">Nenhum problema no período.</p>}
            <ul>{motivos.map(m => <li key={m.nome} className="flex justify-between gap-3 border-t border-[#EEF1F5] py-3 text-[15px]"><span className="min-w-0 break-words">{m.nome}</span><strong>{m.total}</strong></li>)}</ul>
          </section>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button type="button" aria-expanded={verLista} onClick={() => setVerLista(v => !v)} className={BOTAO_CLARO}>{verLista ? 'Esconder atendimentos' : 'Ver cada atendimento'}</button>
          <button type="button" onClick={baixar} className={BOTAO_CLARO}>Baixar planilha</button>
        </div>
        {verLista && <AttendanceList registros={filtrados} />}
      </>}
    </div>
  );
}
