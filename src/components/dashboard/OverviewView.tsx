import { useMemo, useState } from 'react';
import { greeting, movimentadaDesde, periodRange } from '../../features/deliveries/deliveryList';
import { andamentoDaEquipe, paradasEmOperacao, resumoDeHoje } from '../../features/inicio/resumoInicio';
import { pedirDestino } from '../../features/configuracoes/destino';
import { useSemSede } from '../../features/empresa/useSemSede';
import { useMensagemProblema } from '../../features/empresa/mensagemProblema';
import { useInicio } from '../../features/inicio/useInicio';
import { useCompanyIdentity } from '../../lib/companyIdentity';
import { dataPorExtenso } from '../../lib/dataPorExtenso';
import { useUserProfile } from '../../lib/userProfile';
import type { ActiveTab } from '../layout/navigation';
import { AttentionList } from './inicio/AttentionList';
import { DriversOnRoad } from './inicio/DriversOnRoad';
import { FirstSteps } from './inicio/FirstSteps';
import { LiveMap } from './inicio/LiveMap';
import { PickupAddressReminder } from './inicio/PickupAddressReminder';
import { TodaySummary } from './inicio/TodaySummary';

const SEM_MOTIVOS: Record<string, string> = {};

export function OverviewView({ onAbrir, onVerProblemas }: { onAbrir: (tela: ActiveTab) => void; onVerProblemas: () => void }) {
  const perfil = useUserProfile();
  const { id: empresaId, name: empresa } = useCompanyIdentity();
  const mensagemProblema = useMensagemProblema(empresaId);
  const semSede = useSemSede(empresaId);
  const cadastrarSede = () => { pedirDestino('endereco'); onAbrir('settings'); };
  const { entregas: dados, frota, equipe: pendencias, erro, atualizar } = useInicio();
  const [motoristaId, setMotoristaId] = useState('');
  const inicioDeHoje = periodRange('hoje').start;

  const lista = useMemo(() => dados?.entregas ?? [], [dados]);
  const deHoje = useMemo(() => lista.filter(e => movimentadaDesde(e, inicioDeHoje)), [lista, inicioDeHoje]);
  const problemas = useMemo(() => lista.filter(e => e.status === 'tentativa_falha'), [lista]);
  const equipe = useMemo(() => frota && dados ? andamentoDaEquipe(frota, lista) : null, [frota, dados, lista]);
  const paradas = useMemo(() => paradasEmOperacao(lista, inicioDeHoje, new Set(frota?.rotas.map(r => r.id))), [lista, inicioDeHoje, frota]);
  // Quem saiu da equipe sai do filtro: o mapa volta a mostrar todos.
  const noMapa = frota?.motoristas.some(m => m.id === motoristaId) ? motoristaId : '';

  return (
    <div className="flex flex-col gap-5 text-navy-800">
      <header>
        <h1 className="text-[28px] font-extrabold tracking-tight">{greeting(new Date().getHours())}, {perfil.primeiroNome}</h1>
        <p className="mt-1 text-[15px] text-[#55657C]">{dataPorExtenso()}. Veja como está a operação hoje.</p>
      </header>
      {erro && (
        <p role="alert" className="flex flex-wrap items-center gap-x-3 rounded-xl bg-red-50 px-4 py-2 text-[14.5px] font-semibold text-red-800">
          Não foi possível atualizar agora. Uma nova tentativa será feita automaticamente.
          <button type="button" onClick={() => void atualizar()} className="min-h-11 font-bold underline underline-offset-4">Tentar agora</button>
        </p>
      )}
      {dados && frota && !lista.length && !erro && <FirstSteps temMotorista={frota.motoristas.length > 0} semSede={semSede} onAbrir={onAbrir} onCadastrarSede={cadastrarSede} />}
      {semSede && lista.length > 0 && <PickupAddressReminder onCadastrar={cadastrarSede} />}
      <TodaySummary resumo={dados ? resumoDeHoje(deHoje) : null} />
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[1fr_1.4fr]">
        <div className="flex min-w-0 flex-col gap-5">
          {dados && <AttentionList dados={dados} problemas={problemas} equipe={pendencias} empresa={empresa} mensagemProblema={mensagemProblema} inicioDeHoje={inicioDeHoje} onMudou={atualizar}
            onVerProblemas={onVerProblemas} onAbrirNovaRota={() => onAbrir('new_route')} onAnalisar={() => onAbrir('drivers')} />}
          {equipe && <DriversOnRoad equipe={equipe} noMapa={noMapa} onMapa={setMotoristaId} onConvidar={() => onAbrir('drivers')} />}
          {(!dados || !frota) && !erro && <p role="status" className="py-4 text-[15px] text-[#55657C]">Carregando a operação...</p>}
        </div>
        {frota && <LiveMap frota={frota} paradas={paradas} motivos={dados?.motivos ?? SEM_MOTIVOS} motoristaId={noMapa} onMotorista={setMotoristaId} />}
      </div>
    </div>
  );
}
