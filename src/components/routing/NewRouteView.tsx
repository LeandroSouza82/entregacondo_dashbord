import {RouteRuleFields, RouteRuleEditor} from './RouteRuleFields';
import {emptyDraftRule, validateDraftRule, hasRouteRules, draftToRule, planningNow, ruleDateTime, type DraftRule} from '../../features/routes/services/routeRules';
import {optimizeSchedule, evaluateSchedule, type SchedulePlan} from '../../features/routes/services/routeSchedule';
import {collectionRoadCosts} from '../../features/routes/services/collectionRoadCosts';
import { coordenadasValidas, erroLocalizacaoEndereco } from '../../features/routes/services/addressCoordinates';
import { normalizeCustomerWhatsApp, legacyAddressNotes } from '../../features/routes/services/customerContact';
import { dispatchDriverOrders } from '../../features/routes/services/dispatchDriverServices';
import { estimateServiceTimes, type ServiceSample } from '../../features/routes/services/serviceTimeEstimates';
import { fetchRoadPlan, fetchRoadMatrix, type RoadCoordinate } from '../../features/routes/services/roadGeometry';
import { requireCompanyId, hasActiveSupabaseSession, isDemoModeActive } from '../../lib/company';
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { RouteMap } from './RouteMap';
import { PlacesAutocompleteInput } from './PlacesAutocompleteInput';
import { ClienteCondominioSearchInput } from './ClienteCondominioSearchInput';
import { SavedContactsPicker, formatarTelefone } from './SavedContactsPicker';
import type { ClienteEnderecoItem } from '../../features/routes/types/clienteEndereco';
import { salvarClienteEndereco } from '../../features/routes/services/salvarClienteEndereco';
import { normalizarTipoVeiculo } from '../../features/routes/utils/vehicleMovement';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { sendRouteToWhatsApp, copyRouteToClipboard } from '../../utils/whatsappRouteFormatter';

import { limparRascunhoRota, obterRascunhoRota, salvarRascunhoRota } from '../../features/routes/services/rascunhoRota';
import { salvarSede } from '../../features/empresa/sede';
import { vincularNovasTentativas } from '../../features/deliveries/resolverOcorrencia';
import { ehRegistroDeAta, ehServicoDeCartorio, type Cartorio } from '../../features/routes/services/cartorios';
import { salvarChipCustomizado } from '../../features/routes/services/chipsCustomizadosStorage';
import { formatarTelefoneDigitado } from '../../features/routes/utils/telefone';
import { BOTAO_ESCURO, CAMPO, CARTAO, ROTULO } from './nova-rota/estilos';
import { DriverPicker } from './nova-rota/DriverPicker';
import { FrequentClients } from './nova-rota/FrequentClients';
import { ObservationField } from './nova-rota/ObservationField';
import { PlanningConditions } from './nova-rota/PlanningConditions';
import { RouteActions } from './nova-rota/RouteActions';
import { RouteSummary } from './nova-rota/RouteSummary';
import { SendBar } from './nova-rota/SendBar';
import { RegistryPicker } from './nova-rota/RegistryPicker';
import { OtherServiceField, ServiceTypePicker } from './nova-rota/ServiceTypePicker';
import { StartPoint } from './nova-rota/StartPoint';
import type { DadosParada } from './nova-rota/StopEditForm';
import { StepTitle } from './nova-rota/StepTitle';
import { StopList } from './nova-rota/StopList';
import type { PontoParada, PontoCoordenada } from '../../types/logistics';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';
import { nomeCurto } from '../../lib/nomeCurto';
import { useSinalDosMotoristas } from '../../features/routes/services/useSinalDosMotoristas';
import {
  obterPontoPartidaPadrao,
  salvarPontoPartidaPadrao,
  geocodificarEndereco,
  otimizarSequenciaERota,
  distanciaPorMatriz,
  DEFAULT_START_POINT,
  formatarTempoMinutos,
  type PontoPartidaItem,
  type MetricasRota,
} from '../../features/routes/services/routeOptimization';

interface MotoristaItem {
  id: string;
  nome: string;
  iniciais: string;
  veiculo: string;
  veiculoTipo?: string | null;
  latitude_atual?: number | null;
  longitude_atual?: number | null;
  status: string;
  corAvatar: string;
  empresa_id?: string;
}

export const NewRouteView: React.FC = () => {
  // Carrega rascunho persistido para evitar perda de dados ao alternar de aba
  const rascunhoInicial = useMemo(() => obterRascunhoRota(), []);

  const [motoristaAtivo, setMotoristaAtivo] = useState<string>(() => rascunhoInicial?.motoristaAtivo || '');
  const [otimizarAutomatico, setOtimizarAutomatico] = useState<boolean>(() => 
    typeof rascunhoInicial?.otimizarAutomatico === 'boolean' ? rascunhoInicial.otimizarAutomatico : true
  );
  const [empresaId, setEmpresaId] = useState<string>('');
  
  // Ponto de partida inicializado com a preferência persistida da empresa ou rascunho
  const [pontoPartida, setPontoPartida] = useState<PontoPartidaItem>(() => {
    if (rascunhoInicial?.pontoPartida?.coordenadas) {
      return rascunhoInicial.pontoPartida;
    }
    return obterPontoPartidaPadrao();
  });
  const [pontoPartidaTexto, setPontoPartidaTexto] = useState<string>(() => {
    if (rascunhoInicial?.pontoPartidaTexto) {
      return rascunhoInicial.pontoPartidaTexto;
    }
    const padrao = obterPontoPartidaPadrao();
    return padrao.endereco || padrao.nome;
  });
  const [isPadraoFixado, setIsPadraoFixado] = useState<boolean>(true);

  // Carregamento inicial inteligente: garante que o padrão fixado seja imediatamente recuperado
  useEffect(() => {
    if (!rascunhoInicial?.pontoPartida) {
      const salvo = obterPontoPartidaPadrao();
      if (salvo && salvo.coordenadas && salvo.endereco) {
        setPontoPartida(salvo);
        setPontoPartidaTexto(salvo.endereco || salvo.nome);
        setIsPadraoFixado(true);
      }
    }
  }, [rascunhoInicial]);
  
  // Referência para focar naturalmente no campo "Nome do cliente / Condomínio"
  const clienteInputRef = useRef<HTMLInputElement | null>(null);

  // Form Nova Entrega
  const [tipoTarefa, setTipoTarefa] = useState<'entrega' | 'coleta' | 'outros'>('entrega');
  const [especificacaoOutro, setEspecificacaoOutro] = useState<string>('');
  const [cartorio, setCartorio] = useState<Cartorio | null>(null);
  const [versaoCartorios, setVersaoCartorios] = useState(0);
  /** O serviço é do condomínio, mas o motorista vai ao cartório. */
  const noCartorio = tipoTarefa === 'outros' && ehServicoDeCartorio(especificacaoOutro);
  const [erroValidacao, setErroValidacao] = useState<string | null>(null);
  const [nomeCliente, setNomeCliente] = useState<string>('');
  const [whatsappCliente, setWhatsappCliente] = useState<string>('');
  const [clienteSelecionadoId, setClienteSelecionadoId] = useState<string | null>(null);
  const [funcaoContato, setFuncaoContato] = useState<string>('');
  const [enderecoTexto, setEnderecoTexto] = useState<string>('');
  const [coordenadasSelecionadas, setCoordenadasSelecionadas] = useState<PontoCoordenada | null>(null);
  const [pontoPreview, setPontoPreview] = useState<{ nome: string; coordenadas: PontoCoordenada } | null>(null);
  const [observacaoTexto, setObservacaoTexto] = useState<string>(() => rascunhoInicial?.observacaoTexto || '');
  const [draftRule,setDraftRule]=useState<DraftRule>(()=>rascunhoInicial?.condicoesNovoPedido ?? emptyDraftRule());
  const [saidaPrevista,setSaidaPrevista]=useState(()=>rascunhoInicial?.saidaPrevista ?? planningNow());
  const [editingRule,setEditingRule]=useState<string|null>(null);
  const [scheduleRevision,setScheduleRevision]=useState(0);

  // Alertas de feedback
  const [mensagemSucesso, setMensagemSucesso] = useState<string | null>(null);
  const [despachoEnviado, setDespachoEnviado] = useState<string | null>(null);
  const [mensagemErro, setMensagemErro] = useState<string | null>(null);

  // Lista de Entregas da Rota com restauração instantânea do rascunho
  const [entregasDaRota, setEntregasDaRota] = useState<PontoParada[]>(() => rascunhoInicial?.entregasDaRota || []);

  const [ultimaRotaDespachada, setUltimaRotaDespachada] = useState<{
    paradas: PontoParada[];
    motoristaNome?: string;
    timestamp?: number;
  } | null>(() => {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    try {
      const salvo = window.localStorage.getItem('ec_last_dispatched_route');
      if (!salvo) return null;
      const parsed = JSON.parse(salvo);
      if (Array.isArray(parsed?.paradas) && parsed.paradas.length > 0) {
        return {
          paradas: parsed.paradas,
          motoristaNome: parsed.motoristaNome,
          timestamp: parsed.timestamp,
        };
      }
    } catch {
      return null;
    }
    return null;
  });

  const handleCopiarRota = useCallback(async (paradas: PontoParada[]) => {
    const copiado = await copyRouteToClipboard(paradas, (msg) => {
      setMensagemSucesso(msg);
      setTimeout(() => setMensagemSucesso(null), 3500);
    });
    if (!copiado) {
      setMensagemErro('Não foi possível copiar o texto automaticamente.');
      setTimeout(() => setMensagemErro(null), 3500);
    }
  }, []);

  const handleEnviarWhatsApp = useCallback((paradas: PontoParada[]) => {
    const enviado = sendRouteToWhatsApp(paradas);
    if (!enviado) {
      setMensagemErro('Nenhuma parada para enviar ao WhatsApp.');
      setTimeout(() => setMensagemErro(null), 3500);
    }
  }, []);

  // Auto-Save do Rascunho da Rota em localStorage a cada alteração
  useEffect(() => {
    if (entregasDaRota.length > 0 || observacaoTexto.trim()) {
      salvarRascunhoRota({
        motoristaAtivo,
        entregasDaRota,
        observacaoTexto,
        otimizarAutomatico,
        condicoesNovoPedido:draftRule, saidaPrevista,
        pontoPartida,
        pontoPartidaTexto,
        timestamp: Date.now(),
      });
    }
  }, [entregasDaRota, motoristaAtivo, observacaoTexto, otimizarAutomatico, pontoPartida, pontoPartidaTexto, draftRule, saidaPrevista]);

  const limparFormulario = useCallback(() => {
    setNomeCliente('');
    setWhatsappCliente('');
    setClienteSelecionadoId(null);
    setFuncaoContato('');
    setEnderecoTexto('');
    setObservacaoTexto('');
    setTipoTarefa('entrega');
    setDraftRule(emptyDraftRule());
    setEspecificacaoOutro('');
    setCartorio(null);
    setErroValidacao(null);
    setCoordenadasSelecionadas(null);
    setPontoPreview(null);
  }, []);

  const handleLimparRascunho = useCallback(() => {
    limparRascunhoRota();
    setEntregasDaRota([]);
    limparFormulario();
    setSaidaPrevista(planningNow());
    setMensagemSucesso('Rascunho da rota limpo com sucesso.');
    setTimeout(() => setMensagemSucesso(null), 3000);
  }, [limparFormulario]);

  const handleRemoverParada = useCallback((id: string) => {
    if (entregasDaRota.some(p=>p.coletaOrigemId===id)) {
      setMensagemErro('Remova o vínculo na entrega (lápis, depois Horário e coleta vinculada) antes de excluir esta coleta.');
      return;
    }
    setEntregasDaRota(prev => {
      const novaLista = prev.filter(p => p.id !== id);
      if (novaLista.length === 0) {
        limparRascunhoRota();
      }
      return novaLista;
    });
  }, [entregasDaRota]);

  // Distâncias reais pelas ruas (matriz gratuita) para ordenar as paradas.
  // Sem matriz (cota diária, falha ou carregando) a ordem usa a linha reta.
  const matrixKey = JSON.stringify(otimizarAutomatico && entregasDaRota.length >= 2 && entregasDaRota.length < 100
    ? [pontoPartida.coordenadas, ...entregasDaRota.map(p => p.coordenadas)] : []);
  const [roadMatrix, setRoadMatrix] = useState<{key: string; meters: (number | null)[][]} | null>(null);
  useEffect(() => {
    const pontos = JSON.parse(matrixKey) as PontoCoordenada[];
    if (pontos.length < 3) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetchRoadMatrix(pontos.map(p => [p.lng, p.lat] as RoadCoordinate), controller.signal)
        .then(m => { if (!controller.signal.aborted) setRoadMatrix({key: matrixKey, meters: m.meters}); })
        .catch(() => { /* linha reta continua valendo */ });
    }, 1200); // espera o gestor parar de adicionar paradas: economiza cota
    return () => { clearTimeout(timer); controller.abort(); };
  }, [matrixKey]);

  // Cálculo inteligente de trajeto e métricas (Ordem de cadastro vs Rota Otimizada)
  const heuristicMetrics = useMemo<MetricasRota>(() => {
    if (roadMatrix?.key === matrixKey) {
      const pontos = JSON.parse(matrixKey) as PontoCoordenada[];
      return otimizarSequenciaERota(pontoPartida, entregasDaRota, distanciaPorMatriz(pontos, roadMatrix.meters));
    }
    return otimizarSequenciaERota(pontoPartida, entregasDaRota);
  }, [pontoPartida, entregasDaRota, roadMatrix, matrixKey]);

  const constrained=hasRouteRules(entregasDaRota);
  const scheduleKey=JSON.stringify({stops:entregasDaRota,departure:saidaPrevista,optimize:otimizarAutomatico,point:pontoPartida.coordenadas,revision:scheduleRevision});
  const [scheduled,setScheduled]=useState<{key:string;plan?:SchedulePlan;error?:string}|null>(null);
  useEffect(()=>{
    const request=JSON.parse(scheduleKey) as {stops:PontoParada[];departure:string;optimize:boolean;point:PontoCoordenada};
    if (!hasRouteRules(request.stops)) return;
    const controller=new AbortController();
    let active=true;
    const timeout=setTimeout(()=>{
      if (active) setScheduled({key:scheduleKey,error:'O cálculo de horários demorou demais. Recalcule antes de enviar.'});
      controller.abort();
    },45000);
    const points:RoadCoordinate[]=[[request.point.lng,request.point.lat],...request.stops.map(p=>[p.coordenadas.lng,p.coordenadas.lat] as RoadCoordinate)];
    Promise.resolve().then(()=>{
      if (request.stops.length>100) throw new Error('Organize grupos de até 100 paradas com condições.');
      return collectionRoadCosts(points,[],request.stops.map((_,i)=>i+1),undefined,import.meta.env.VITE_MAPBOX_TOKEN || '',controller.signal);
    })
      .then(costs=>{
        const [date,time]=request.departure.split('T'); const departure=ruleDateTime(date,time);
        const rules=request.stops.map(draftToRule);
        const plan=request.optimize ? optimizeSchedule(rules,costs,departure) : evaluateSchedule(rules,costs,departure,request.stops.map((_,i)=>i+1));
        if (!controller.signal.aborted) setScheduled({key:scheduleKey,plan});
      }).catch(error=>{if (!controller.signal.aborted) setScheduled({key:scheduleKey,error:(error as Error).message});})
      .finally(()=>clearTimeout(timeout));
    return ()=>{active=false;clearTimeout(timeout);controller.abort();};
  },[scheduleKey]);
  const verifiedSchedule=scheduled?.key===scheduleKey ? scheduled : null;
  const schedulePlan=verifiedSchedule?.plan;

  // O mapa das ruas confirmou que a ordem digitada é mais curta que a sugerida (guarda o conjunto de paradas).
  const [digitadaVence, setDigitadaVence] = useState('');
  const usarDigitada = matrixKey !== '[]' && digitadaVence === matrixKey;

  // Lista de paradas a renderizar no mapa: ordenada pela melhor sequência se otimização estiver ativa
  const paradasParaOMapa = useMemo(() => {
    if (constrained) return schedulePlan ? schedulePlan.order.map(i=>({...entregasDaRota[i-1],sequencia:0})).map((p,i)=>({...p,sequencia:i+1})) : entregasDaRota;
    if (otimizarAutomatico && !usarDigitada && heuristicMetrics.paradasOtimizadas.length > 0) {
      return heuristicMetrics.paradasOtimizadas;
    }
    return entregasDaRota;
  }, [otimizarAutomatico, heuristicMetrics.paradasOtimizadas, entregasDaRota, constrained, schedulePlan, usarDigitada]);

  const roadKey = JSON.stringify([
    [[pontoPartida.coordenadas.lng, pontoPartida.coordenadas.lat], ...entregasDaRota.map(p => [p.coordenadas.lng, p.coordenadas.lat])],
    [[pontoPartida.coordenadas.lng, pontoPartida.coordenadas.lat], ...paradasParaOMapa.map(p => [p.coordenadas.lng, p.coordenadas.lat])],
  ]);
  const [roadTotals, setRoadTotals] = useState<{key: string; original: {kilometers: number; minutes: number}; selected: {kilometers: number; minutes: number}} | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    const [original, selected] = JSON.parse(roadKey) as RoadCoordinate[][];
    if (original.length < 2) return () => controller.abort();
    const token = import.meta.env.VITE_MAPBOX_TOKEN || '';
    // Espera o gestor parar de mexer nas paradas antes de gastar cota.
    const timer = setTimeout(() => {
      Promise.all([fetchRoadPlan(original, token, controller.signal), fetchRoadPlan(selected, token, controller.signal)])
        .then(([a,b]) => {
          if (controller.signal.aborted) return;
          setRoadTotals({key: roadKey, original:a, selected:b});
          if (!constrained && b.kilometers > a.kilometers + 0.05) setDigitadaVence(matrixKey);
        })
        .catch(() => { if (!controller.signal.aborted) setRoadTotals(null); });
    }, 1200);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [roadKey, matrixKey, constrained]);
  const verifiedTotals = roadTotals?.key === roadKey ? roadTotals : null;
  const originalKm = verifiedTotals?.original.kilometers || 0;
  const selectedKm = verifiedTotals?.selected.kilometers || 0;
  const originalMin = verifiedTotals?.original.minutes || 0;
  const selectedMin = verifiedTotals?.selected.minutes || 0;
  const metricasRota: MetricasRota = {...heuristicMetrics, paradasOtimizadas:paradasParaOMapa,
    distanciaOriginalKm:Number(originalKm.toFixed(2)), tempoOriginalMinutos:Math.ceil(originalMin),
    distanciaOtimizadaKm:Number(selectedKm.toFixed(2)), tempoOtimizadoMinutos:Math.ceil(selectedMin),
    economiaKm:Number(Math.max(0,originalKm-selectedKm).toFixed(2)),
    percentualEconomiaKm:originalKm>0 ? Math.round(Math.max(0,originalKm-selectedKm)/originalKm*100):0,
    economiaTempoMinutos:Math.max(0,Math.ceil(originalMin-selectedMin)),
    percentualEconomiaTempo:originalMin>0 ? Math.round(Math.max(0,originalMin-selectedMin)/originalMin*100):0,
  };

  const handleFixarPontoPartidaPadrao = useCallback(async () => {
    const textoDigitado = pontoPartidaTexto.trim();
    if (!textoDigitado) {
      setMensagemErro('Digite um endereço para o ponto de partida.');
      setTimeout(() => setMensagemErro(null), 3000);
      return;
    }

    let coordsFinais = pontoPartida.coordenadas;
    let nomeFinal = pontoPartida.nome;
    let enderecoFinal = textoDigitado;

    // Se o texto digitado difere do endereço atualmente gravado no pontoPartida,
    // ou se as coordenadas atuais ainda são as do Centro de Florianópolis enquanto o texto é outro (ex: Palhoça):
    const precisaGeocodificar =
      textoDigitado !== pontoPartida.endereco.trim() ||
      !coordsFinais ||
      (coordsFinais.lat === -27.5954 && coordsFinais.lng === -48.5480 && !textoDigitado.toLowerCase().includes('centro'));

    if (precisaGeocodificar) {
      let geo: Awaited<ReturnType<typeof geocodificarEndereco>> = null;
      try {
        geo = await geocodificarEndereco(textoDigitado);
      } catch (err) {
        console.warn('Falha na geocodificação ao fixar:', err);
      }
      // Sem coordenadas confiáveis NÃO grava: antes ficava o texto novo com as
      // coordenadas antigas (Centro de Florianópolis) e a rota saía do lugar errado.
      if (!geo?.coordenadas) {
        setMensagemErro('Não encontrei esse endereço no mapa. Escolha uma das sugestões da lista ou confira número e bairro.');
        setTimeout(() => setMensagemErro(null), 5000);
        return;
      }
      coordsFinais = geo.coordenadas;
      nomeFinal = geo.nome || textoDigitado.split(',')[0].trim();
      enderecoFinal = geo.endereco || textoDigitado;
    }

    const pontoAtualizado: PontoPartidaItem = {
      nome: nomeFinal,
      endereco: enderecoFinal,
      lat: coordsFinais.lat,
      lng: coordsFinais.lng,
      coordenadas: coordsFinais,
    };

    // 1. Atualiza estado do componente e do input com os dados exatos resolvidos
    setPontoPartida(pontoAtualizado);
    setPontoPartidaTexto(enderecoFinal);
    setIsPadraoFixado(true);

    // 2. Gravação definitiva no localStorage garantindo persistência sem latência
    salvarPontoPartidaPadrao(pontoAtualizado);
    setMensagemSucesso(`Sede e ponto de partida "${pontoAtualizado.nome}" fixado com sucesso!`);
    setTimeout(() => setMensagemSucesso(null), 4000);

    // 3. Grava a sede na empresa (vale para todos os aparelhos e navegadores)
    if (empresaId) {
      void hasActiveSupabaseSession().then(async has => {
        if (!has) return;
        try { await salvarSede(empresaId, { endereco: enderecoFinal, coordenadas: coordsFinais }); }
        catch {
          setMensagemErro('A sede foi salva apenas neste navegador. Não foi possível gravá-la na empresa; tente fixar novamente.');
          setTimeout(() => setMensagemErro(null), 5000);
        }
      });
    }
  }, [pontoPartida, pontoPartidaTexto, empresaId]);

  const [MOTORISTAS, setMotoristas] = useState<MotoristaItem[]>([]);
  const sinais = useSinalDosMotoristas(empresaId);
  const [despachando, setDespachando] = useState(false);
  const despachoKey = useRef(crypto.randomUUID());
  useEffect(() => {
    let active = true;
    void requireCompanyId().then(async id => {
      const hasSession = await hasActiveSupabaseSession();
      const { data } = hasSession
        ? await supabase.from('motoristas').select('*').eq('empresa_id', id).eq('ativo', true)
        : {
            data: isDemoModeActive()
              ? [
                  { id: '00000000-0000-4000-8000-000000000101', nome: 'Carlos Silva', veiculo_modelo: 'Honda CG 160 Cargo', veiculo_tipo: 'moto', latitude_atual: -27.5954, longitude_atual: -48.548, status: 'Disponível', empresa_id: id },
                  { id: '00000000-0000-4000-8000-000000000102', nome: 'Rodrigo Costa', veiculo_modelo: 'Fiorino Furgão', veiculo_tipo: 'utilitario', latitude_atual: -27.5969, longitude_atual: -48.5495, status: 'Disponível', empresa_id: id },
                  { id: '00000000-0000-4000-8000-000000000103', nome: 'Mariana Souza', veiculo_modelo: 'Yamaha Factor 150', veiculo_tipo: 'moto', latitude_atual: -27.5935, longitude_atual: -48.5512, status: 'Em Rota', empresa_id: id },
                ]
              : [],
          };
      if (active) {
        setEmpresaId(id);
        // Sede gravada na empresa tem prioridade sobre o navegador (sem rascunho aberto).
        const rascunhoNoPadrao = !rascunhoInicial?.pontoPartida ||
          (rascunhoInicial.pontoPartida.coordenadas?.lat === DEFAULT_START_POINT.coordenadas.lat &&
           rascunhoInicial.pontoPartida.coordenadas?.lng === DEFAULT_START_POINT.coordenadas.lng);
        if (hasSession && rascunhoNoPadrao) {
          const { data: sede } = await supabase.from('empresas')
            .select('ponto_partida_endereco, ponto_partida_lat, ponto_partida_lng').eq('id', id).maybeSingle();
          const lat = Number(sede?.ponto_partida_lat), lng = Number(sede?.ponto_partida_lng);
          if (active && sede?.ponto_partida_endereco && Number.isFinite(lat) && Number.isFinite(lng)) {
            const ponto: PontoPartidaItem = {
              nome: sede.ponto_partida_endereco.split(',')[0].trim() || 'Sede da Empresa',
              endereco: sede.ponto_partida_endereco, lat, lng, coordenadas: { lat, lng },
            };
            setPontoPartida(ponto);
            setPontoPartidaTexto(ponto.endereco);
            setIsPadraoFixado(true);
            salvarPontoPartidaPadrao(ponto);
          }
        }
        const mapped = (data || []).map(m => ({
          id: m.id,
          nome: m.nome,
          iniciais: m.nome.split(' ').map((n: string) => n[0]).slice(0, 2).join(''),
          veiculo: m.veiculo_modelo || 'Moto Padrão',
          veiculoTipo: m.veiculo_tipo,
          latitude_atual: m.latitude_atual,
          longitude_atual: m.longitude_atual,
          status: m.status || 'Disponível',
          corAvatar: '#0F1B2D',
          empresa_id: m.empresa_id
        }));

        setMotoristas(mapped);
        setMotoristaAtivo(prev => prev || mapped[0]?.id || '');
      }
    }).catch((e: Error) => {
      if (active) {
        console.warn('Erro ao carregar motoristas:', e);
        setMotoristas([]);
        setMotoristaAtivo('');
      }
    });
    return () => { active = false; };
  }, []);
  const motoristaSelecionado = MOTORISTAS.find(m => m.id === motoristaAtivo);
  const serviceKey = JSON.stringify([empresaId,motoristaAtivo,paradasParaOMapa.map(p=>p.clienteEnderecoId)]);
  const [serviceHistory,setServiceHistory]=useState<{key:string;samples:ServiceSample[]}|null>(null);
  useEffect(()=>{
    let active=true;
    const [company,driver,addresses]=JSON.parse(serviceKey) as [string,string,string[]];
    if(!company||!driver||!addresses.length)return ()=>{active=false;};
    // Receipt timestamps identify explicit arrival/finish records; legacy guessed times are excluded.
    void hasActiveSupabaseSession().then(has => { if (!has) return; return supabase.from('entrega_comprovantes').select('duracao_segundos, entregas!inner(cliente_endereco_id,motorista_id)').eq('empresa_id',company).neq('recebedor_tipo','tentativa_falha').in('entregas.cliente_endereco_id',addresses).order('concluida_em',{ascending:false}).limit(1000)
      .then(({data,error})=>{if(!active)return;setServiceHistory(error?null:{key:serviceKey,samples:(data||[]).map(r=>({addressId:r.entregas.cliente_endereco_id,driverId:r.entregas.motorista_id||'',minutes:r.duracao_segundos/60}))});}); });
    return ()=>{active=false;};
  },[serviceKey]);
  const serviceEstimate=estimateServiceTimes(paradasParaOMapa.map(p=>p.clienteEnderecoId),motoristaAtivo,serviceHistory?.key===serviceKey?serviceHistory.samples:[]);


  // Callback inteligente: ao selecionar um cliente/condomínio da base salva (0 chamadas de API)
  const handleSelectClienteCondominio = useCallback((item: ClienteEnderecoItem) => {
    setNomeCliente(item.nome_identificador);
    setClienteSelecionadoId(item.id);
    setFuncaoContato('');
    setWhatsappCliente(item.whatsapp_cliente ? formatarTelefone(item.whatsapp_cliente) : '');
    setEnderecoTexto(item.endereco_completo);
    if (!noCartorio) setObservacaoTexto(legacyAddressNotes(item.observacoes_acesso, item.destinatario_padrao));
    const coords: PontoCoordenada = {
      lat: Number(item.latitude),
      lng: Number(item.longitude),
    };
    setCoordenadasSelecionadas(coords);
    if (!noCartorio) setPontoPreview({
      nome: item.nome_identificador,
      coordenadas: coords,
    });
    setErroValidacao(null);
    setMensagemSucesso(`"${item.nome_identificador}" carregado dos clientes salvos.`);
    setTimeout(() => setMensagemSucesso(null), 3500);
  }, [noCartorio]);

  // Callback inteligente: ao selecionar um local do Google Places pelo campo de condomínio -> Auto-persiste no banco
  const handleSelectGooglePlace = useCallback((dados: {
    nome: string;
    endereco: string;
    coordenadas: PontoCoordenada;
  }) => {
    setNomeCliente(dados.nome);
    setClienteSelecionadoId(null);
    setFuncaoContato('');
    setWhatsappCliente('');
    setEnderecoTexto(dados.endereco);
    setCoordenadasSelecionadas(dados.coordenadas);
    if (!noCartorio) setPontoPreview({
      nome: dados.nome,
      coordenadas: dados.coordenadas,
    });
    setErroValidacao(null);

    // GRAVAÇÃO IMEDIATA NO SUPABASE (Criação de base própria e cache definitivo)
    if (empresaId && dados.coordenadas && dados.endereco) {
      void salvarClienteEndereco({
        empresa_id: empresaId,
        nome_identificador: dados.nome,
        endereco_completo: dados.endereco,
        coordenadas: dados.coordenadas,
      }).then(() => {
        setMensagemSucesso(`"${dados.nome}" salvo nos clientes da empresa.`);
        setTimeout(() => setMensagemSucesso(null), 4000);
      }).catch((e) => {
        console.warn('Persistência automática em background:', e);
      });
    }
  }, [empresaId, noCartorio]);

  // Callback memoizado para seleção de endereço via Google Places ou base salva
  const handleAddressSelect = useCallback((dados: {
    enderecoCompleto: string;
    nomeLocal?: string;
    coordenadas: PontoCoordenada;
  }) => {
    setEnderecoTexto(dados.enderecoCompleto);
    const nomeFinal = nomeCliente.trim() || dados.nomeLocal || dados.enderecoCompleto.split(',')[0].trim();
    if (!nomeCliente.trim() && dados.nomeLocal) {
      setNomeCliente(dados.nomeLocal);
    }
    setCoordenadasSelecionadas(dados.coordenadas);
    setPontoPreview({
      nome: nomeFinal,
      coordenadas: dados.coordenadas,
    });
    setErroValidacao(null);
  }, [nomeCliente]);

  // Guarda o cliente e o celular para as próximas rotas. Devolve o id gravado.
  const gravarCliente = async (c: { nome: string; endereco: string; coordenadas: PontoCoordenada; telefone: string; observacao: string }, funcao = '') => {
    const saved = await salvarClienteEndereco({
      empresa_id: empresaId,
      nome_identificador: c.nome,
      // Sem número digitado: mantém o que já estava salvo para este cliente.
      whatsapp_cliente: c.telefone || undefined,
      endereco_completo: c.endereco,
      coordenadas: c.coordenadas,
      observacoes_acesso: c.observacao || undefined,
    });
    if (saved?.id && c.telefone) {
      void supabase.rpc('salvar_contato_cliente', {p_cliente_endereco_id: saved.id, p_telefone: c.telefone, p_funcao: funcao || null})
        .then(({error}) => { if (error) console.warn('Contato não salvo:', error.message); });
    }
    return saved?.id;
  };

  // Edição de uma parada já na lista. Devolve a mensagem de erro, ou null quando salvou.
  const handleSalvarParada = async (id: string, dados: DadosParada): Promise<string | null> => {
    const parada = entregasDaRota.find(p => p.id === id);
    if (!parada) return 'Esta parada não está mais na rota.';
    const nome = dados.nome.trim(), endereco = dados.endereco.trim(), observacao = dados.observacao.trim();
    if (!nome) return 'Informe o cliente ou condomínio.';
    if (!parada.cartorio && !endereco) return 'Informe o endereço.';
    let telefone: string;
    try { telefone = normalizeCustomerWhatsApp(dados.telefone); } catch (error) { return (error as Error).message; }
    // O destino é um cartório já salvo; o cadastro do condomínio não muda.
    if (parada.cartorio) {
      const destino = dados.cartorio;
      setEntregasDaRota(prev => prev.map(p => p.id === id ? {
        ...p, destinatario: nome, whatsappCliente: telefone, observacoesGestor: observacao || undefined,
        ...(destino ? { cartorio: destino.nome, nomeLocal: destino.nome, clienteEnderecoId: destino.id, enderecoFormatado: destino.endereco, coordenadas: destino.coordenadas } : {}),
      } : p));
      despachoKey.current = crypto.randomUUID();
      return null;
    }
    const novoLocal = endereco !== parada.enderecoFormatado.trim() || dados.coordenadas?.lat !== parada.coordenadas.lat || dados.coordenadas?.lng !== parada.coordenadas.lng;
    let coordenadas = dados.coordenadas;
    if (!coordenadasValidas(coordenadas)) coordenadas = (await geocodificarEndereco(endereco).catch(() => null))?.coordenadas ?? null;
    if (!coordenadasValidas(coordenadas)) return erroLocalizacaoEndereco;
    let clienteEnderecoId = parada.clienteEnderecoId;
    if (novoLocal || nome !== parada.destinatario || (telefone && telefone !== parada.whatsappCliente) || clienteEnderecoId.startsWith('cli-')) {
      try {
        clienteEnderecoId = await gravarCliente({ nome, endereco, coordenadas, telefone, observacao }) ?? clienteEnderecoId;
      } catch (e) {
        console.warn('Falha ao gravar o cliente da parada editada:', e);
        // Com endereço novo, o id antigo levaria o motorista ao lugar errado.
        if (novoLocal || clienteEnderecoId.startsWith('cli-')) return 'Não foi possível salvar o endereço. Tente novamente.';
      }
    }
    const destino = coordenadas;
    setEntregasDaRota(prev => prev.map(p => p.id === id ? {
      ...p, clienteEnderecoId, destinatario: nome, nomeLocal: p.nomeLocal === p.destinatario ? nome : p.nomeLocal,
      enderecoFormatado: endereco, coordenadas: destino, whatsappCliente: telefone, observacoesGestor: observacao || undefined,
    } : p));
    despachoKey.current = crypto.randomUUID();
    return null;
  };

  // Cartório corrigido ou excluído: a rota em montagem acompanha.
  const cartoriosDaRota = {
    naRota: entregasDaRota.filter(p => p.cartorio).map(p => p.clienteEnderecoId),
    versao: versaoCartorios,
    onSalvo: (c: Cartorio) => {
      setCartorio(atual => atual?.id === c.id ? c : atual);
      setVersaoCartorios(v => v + 1);
      setEntregasDaRota(prev => prev.map(p => p.cartorio && p.clienteEnderecoId === c.id ? { ...p, cartorio: c.nome, nomeLocal: c.nome, enderecoFormatado: c.endereco, coordenadas: c.coordenadas } : p));
      despachoKey.current = crypto.randomUUID();
    },
    onExcluido: (id: string) => {
      setCartorio(atual => atual?.id === id ? null : atual);
      setVersaoCartorios(v => v + 1);
    },
  };

  // Ordem escolhida à mão: desliga a rota inteligente para não ser refeita.
  const handleOrdem = useCallback((ids: string[]) => {
    setOtimizarAutomatico(false);
    setEntregasDaRota(prev => ids.map(id => prev.find(p => p.id === id)).filter((p): p is PontoParada => !!p));
    despachoKey.current = crypto.randomUUID();
  }, []);

  const handleAdicionarEntrega = async () => {
    const nomeFinal = nomeCliente.trim() || (noCartorio ? '' : enderecoTexto.trim().split(',')[0].trim());
    if (!nomeFinal) {
      setErroValidacao('Nome do cliente ou condomínio é obrigatório.');
      return;
    }

    if (noCartorio && !cartorio) {
      setErroValidacao('Escolha o cartório onde o serviço será feito.');
      return;
    }

    if (!noCartorio && !enderecoTexto.trim()) {
      setErroValidacao('Endereço é obrigatório.');
      return;
    }

    // Validação estrita se "Outros" foi selecionado
    if (tipoTarefa === 'outros' && !especificacaoOutro.trim()) {
      setErroValidacao('Por favor, especifique o tipo de serviço para a opção "Outros" (ex: Registro de Ata).');
      return;
    }

    const rule={...draftRule,collection:tipoTarefa==='entrega'?draftRule.collection:''};
    try { validateDraftRule(rule,tipoTarefa,entregasDaRota); }
    catch(error) { setErroValidacao((error as Error).message); return; }
    let normalizedPhone: string;
    try { normalizedPhone = normalizeCustomerWhatsApp(whatsappCliente); }
    catch (error) {
      // No cartório o campo não aparece: um número antigo incompleto não pode travar o serviço.
      if (!noCartorio) { setErroValidacao((error as Error).message); return; }
      normalizedPhone = '';
    }

    // A typed address is usable only after a successful geocoding response.
    const destino = noCartorio ? cartorio : null;
    let coords = destino?.coordenadas ?? coordenadasSelecionadas;
    if (!coordenadasValidas(coords)) {
      const geo = await geocodificarEndereco(enderecoTexto.trim());
      coords = geo?.coordenadas ?? null;
      if (!coordenadasValidas(coords)) {
        setErroValidacao(erroLocalizacaoEndereco);
        return;
      }
      setCoordenadasSelecionadas(coords);
    }

    const novoIdEntrega = crypto.randomUUID();
    const novoIdClienteEndereco = `cli-${crypto.randomUUID()}`;

    const nova: PontoParada = {
      id: novoIdEntrega,
      sequencia: entregasDaRota.length + 1,
      clienteEnderecoId: destino?.id ?? novoIdClienteEndereco,
      nomeLocal: destino?.nome ?? nomeFinal,
      cartorio: destino?.nome,
      unidade: '',
      whatsappCliente: normalizedPhone,
      destinatario: nomeFinal,
      enderecoFormatado: destino?.endereco ?? enderecoTexto.trim(),
      coordenadas: coords,
      tempoMedioAtendimentoMinutos: tipoTarefa === 'coleta' ? 15 : tipoTarefa === 'outros' ? 14 : 11,
      prioridade: 'normal',
      tipoTarefa,
      descricaoOutro: tipoTarefa === 'outros' ? especificacaoOutro.trim() : undefined,
      observacoesGestor: observacaoTexto.trim() || undefined,
      janelaData:rule.date || undefined, janelaInicio:rule.start || undefined, janelaFim:rule.end || undefined,
      coletaOrigemId:rule.collection || undefined,
      codigoRastreio: `EC-${Math.floor(100000 + Math.random() * 900000)}`,
    };

    if (rule.date) nova.tempoMedioAtendimentoMinutos=rule.minutes;

    // Memória inteligente: se "outros" foi especificado, salva o termo como chip permanente
    if (tipoTarefa === 'outros' && especificacaoOutro.trim()) {
      salvarChipCustomizado(especificacaoOutro.trim());
    }

    // O despacho exige endereço gravado no banco: a parada é sempre persistida.
    // O cartório já está salvo, e o condomínio não pode ficar com o endereço dele.
    if (!destino) try {
      nova.clienteEnderecoId = await gravarCliente({ nome: nomeFinal, endereco: nova.enderecoFormatado, coordenadas: coords, telefone: normalizedPhone, observacao: observacaoTexto.trim() }, funcaoContato) ?? nova.clienteEnderecoId;
    } catch (e) {
      console.warn('Persistência opcional no Supabase falhou (mantendo parada na rota):', e);
    }

    setEntregasDaRota(prev => [...prev, nova]);
    despachoKey.current = crypto.randomUUID();
    limparFormulario();
    // Vários serviços costumam ir ao mesmo cartório: o próximo só precisa do condomínio.
    if (destino) {
      setTipoTarefa('outros');
      setEspecificacaoOutro(nova.descricaoOutro || '');
      setCartorio(destino);
    }
    const labelTipo = tipoTarefa === 'coleta' ? 'Coleta' : tipoTarefa === 'outros' ? (nova.descricaoOutro || 'Outro serviço') : 'Entrega';
    setMensagemSucesso(`${labelTipo} para ${nova.destinatario} adicionada à rota!`);
    setTimeout(() => setMensagemSucesso(null), 4000);

    // Retorna o foco natural para o campo de busca de cliente/condomínio
    setTimeout(() => {
      clienteInputRef.current?.focus();
    }, 50);
  };

  const handleEnviarParaMotorista = async () => {
    if (despachando) return;
    setMensagemErro(null);

    if (entregasDaRota.length === 0) {
      setMensagemErro('Adicione pelo menos uma entrega com endereço geocodificado antes de despachar.');
      setTimeout(() => setMensagemErro(null), 6000);
      return;
    }

    if (!motoristaSelecionado) {
      setMensagemErro('Selecione um motorista da frota para realizar o despacho.');
      setTimeout(() => setMensagemErro(null), 6000);
      return;
    }

    if (entregasDaRota.some(p => !/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(p.clienteEnderecoId))) {
      setMensagemErro('Um dos endereços ainda não foi salvo. Edite a parada, toque em Salvar e tente novamente.'); return;
    }
    try {
      for (const p of entregasDaRota) validateDraftRule({date:p.janelaData ?? '',start:p.janelaInicio ?? '',end:p.janelaFim ?? '',collection:p.coletaOrigemId ?? '',minutes:Math.round(p.tempoMedioAtendimentoMinutos || 0)},p.tipoTarefa ?? 'entrega',entregasDaRota);
      if (constrained && !schedulePlan) throw new Error(verifiedSchedule?.error || 'Aguarde o cálculo dos horários ou toque em Recalcular.');
      if (constrained && ruleDateTime(...saidaPrevista.split('T') as [string,string])<Date.now()-300000) throw new Error('Atualize a saída prevista para um horário atual ou futuro e recalcule.');
    } catch(error) {setMensagemErro((error as Error).message);return;}
    if (isSupabaseConfigured) {
      setDespachando(true);
      try {
        const payloadDespacho = {
          ...(schedulePlan ? {planejamento_saida_em:new Date(ruleDateTime(...saidaPrevista.split('T') as [string,string])).toISOString(),agenda:schedulePlan.visits.map(v=>({entrega_id:v.id,inicio_em:new Date(v.start).toISOString(),fim_em:new Date(v.finish).toISOString()}))} : {}),
          metricas_fonte: verifiedTotals && selectedKm>0 && selectedMin>0 ? 'mapbox_directions_planejamento' : null,
          idempotency_key: despachoKey.current,
          empresa_id: empresaId,
          motorista_id: motoristaSelecionado.id,
          distancia_original_km: metricasRota.distanciaOriginalKm,
          tempo_original_minutos: metricasRota.tempoOriginalMinutos,
          distancia_otimizada_km: metricasRota.distanciaOtimizadaKm,
          tempo_otimizado_minutos: metricasRota.tempoOtimizadoMinutos,
          percentual_economia_km: metricasRota.percentualEconomiaKm,
          percentual_economia_tempo: metricasRota.percentualEconomiaTempo,
          ordem_paradas_json: paradasParaOMapa.map((p, idx) => ({
            sequencia: idx + 1,
            id: p.id,
            cliente_endereco_id: p.clienteEnderecoId,
            destinatario: p.destinatario,
            nome_local: p.nomeLocal,
            endereco_formatado: p.enderecoFormatado,
            coordenadas: p.coordenadas,
            tipo_tarefa: p.tipoTarefa,
            janela_data:p.janelaData,janela_inicio:p.janelaInicio,janela_fim:p.janelaFim,coleta_origem_id:p.coletaOrigemId,
          })),
          paradas: paradasParaOMapa.map((parada, idx) => ({
            id:parada.id,janela_data:parada.janelaData || null,janela_inicio:parada.janelaInicio || null,janela_fim:parada.janelaFim || null,
            coleta_origem_id:parada.coletaOrigemId || null,tempo_atendimento_previsto_min:Math.round(parada.tempoMedioAtendimentoMinutos || 0),
            cliente_endereco_id: /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(parada.clienteEnderecoId) ? parada.clienteEnderecoId : null,
            ordem_na_rota: idx + 1,
            codigo_rastreio: parada.codigoRastreio,
            destinatario_nome: parada.destinatario,
            unidade_apartamento: (parada.unidade ?? parada.nomeLocal) || null,
            destinatario_telefone: parada.whatsappCliente || null,
            tipo_tarefa: parada.tipoTarefa || 'entrega',
            descricao_outro: parada.descricaoOutro || null,
            prioridade: parada.prioridade || 'normal',
            volumes_qtd: 1,
            observacoes_gestor: parada.observacoesGestor?.trim() || null,
            endereco: {
              id: parada.clienteEnderecoId.startsWith('cli-') ? null : parada.clienteEnderecoId,
              nome_identificador: parada.nomeLocal,
              endereco_completo: parada.enderecoFormatado,
              numero: 'S/N',
              bairro: 'Região de Entrega',
              cidade: 'Florianópolis',
              cep: '88000-000',
              latitude: parada.coordenadas.lat,
              longitude: parada.coordenadas.lng,
              tipo_local: 'condominio_horizontal',
              observacoes_acesso: parada.nomeLocal,
            }
          }))
        };

        const resp = await dispatchDriverOrders(supabase, payloadDespacho);
        if (!resp || resp.sucesso !== true) {
          setMensagemErro(`Erro no despacho da rota: ${resp?.mensagem || 'Falha no banco de dados'}.`);
          setTimeout(() => setMensagemErro(null), 8000);
          return;
        }

        setMensagemSucesso(resp.mensagem);
        setDespachoEnviado(resp.mensagem);
        setTimeout(() => setDespachoEnviado(null), 6000);
        // Paradas que vieram de "Tentar novamente": tira o problema da lista de pendências.
        if (!(await vincularNovasTentativas(paradasParaOMapa))) {
          setMensagemErro('A rota foi enviada, mas um problema antigo continua aberto na tela Entregas.');
          setTimeout(() => setMensagemErro(null), 8000);
        }
        limparRascunhoRota();
        setEntregasDaRota([]);
        despachoKey.current = crypto.randomUUID();

        // Salva cache de última rota despachada para sincronizar instantaneamente com a Visão Geral e reenvio WhatsApp
        const dadosRotaDespachada = {
          pontoPartida,
          paradas: paradasParaOMapa,
          distanciaOtimizadaKm: metricasRota.distanciaOtimizadaKm,
          tempoOtimizadoMinutos: metricasRota.tempoOtimizadoMinutos,
          motoristaNome: motoristaSelecionado.nome,
          timestamp: Date.now(),
        };
        setUltimaRotaDespachada({
          paradas: paradasParaOMapa,
          motoristaNome: motoristaSelecionado.nome,
          timestamp: dadosRotaDespachada.timestamp,
        });
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem('ec_last_dispatched_route', JSON.stringify(dadosRotaDespachada));
        }
        setTimeout(() => setMensagemSucesso(null), 6000);
      } catch (err: unknown) {
        console.error('Erro de conexão ao despachar rota:', err);
        setMensagemErro(err instanceof Error ? err.message : 'Não foi possível confirmar o envio. O rascunho foi mantido intacto.');
        setTimeout(() => setMensagemErro(null), 8000);
        return;
      } finally { setDespachando(false); }
    } else {
      setMensagemErro('Conexão não configurada. A rota não foi enviada.');
      setTimeout(() => setMensagemSucesso(null), 6000);
    }
  };

  const handleEscolherPartida = (dados: { enderecoCompleto: string; nomeLocal?: string; coordenadas: PontoCoordenada }) => {
    const { lat, lng } = dados.coordenadas;
    setPontoPartida({ nome: dados.nomeLocal || dados.enderecoCompleto.split(',')[0].trim() || 'Ponto de Partida', endereco: dados.enderecoCompleto, lat, lng, coordenadas: dados.coordenadas });
    setPontoPartidaTexto(dados.enderecoCompleto);
    setIsPadraoFixado(false);
  };

  const nomeDoMotorista = motoristaSelecionado ? nomeCurto(motoristaSelecionado.nome, MOTORISTAS.map(m => m.nome)) : '';
  const paradasParaCompartilhar = entregasDaRota.length > 0 ? paradasParaOMapa : ultimaRotaDespachada?.paradas ?? [];
  const calculado = !!verifiedTotals && entregasDaRota.length > 0;
  const tempoCompleto = calculado && serviceEstimate.complete;
  const kmTexto = (km: number) => calculado ? `${km.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km` : '—';
  const tempoTexto = calculado ? formatarTempoMinutos(Math.ceil(selectedMin + (tempoCompleto ? serviceEstimate.minutes : 0))) : '—';
  const temEconomia = calculado && otimizarAutomatico && metricasRota.economiaKm > 0;
  const avisoResumo = entregasDaRota.length === 0 ? 'Adicione paradas para ver a distância e o tempo.'
    : !calculado ? 'Aguardando o cálculo pelas ruas. Você já pode enviar a rota.'
    : temEconomia ? `A rota inteligente economiza ${kmTexto(metricasRota.economiaKm)} e ${metricasRota.economiaTempoMinutos} min.`
    : otimizarAutomatico ? 'Esta já é a melhor ordem encontrada.' : 'Seguindo a ordem que você escolheu.';
  const partida = pontoPartida.coordenadas;
  const coordenadaOu = (valor: number | null | undefined, padrao: number) => valor && !isNaN(Number(valor)) ? Number(valor) : padrao;
  const veiculosNoMapa = motoristaSelecionado ? [{
    id: motoristaSelecionado.id,
    nome: motoristaSelecionado.nome,
    veiculo_tipo: normalizarTipoVeiculo(motoristaSelecionado.veiculoTipo, motoristaSelecionado.veiculo),
    veiculo_modelo: motoristaSelecionado.veiculo,
    veiculo_placa: '',
    status: 'em_rota' as const,
    coordenadas: { lat: coordenadaOu(motoristaSelecionado.latitude_atual, partida.lat), lng: coordenadaOu(motoristaSelecionado.longitude_atual, partida.lng) },
  }] : [];

  return (
    <div className="space-y-5 text-navy-800">
      {editingRule && entregasDaRota.find(p=>p.id===editingRule) && <RouteRuleEditor key={editingRule}
        stop={entregasDaRota.find(p=>p.id===editingRule)!} stops={entregasDaRota} onClose={()=>setEditingRule(null)}
        onSave={value=>{setEntregasDaRota(prev=>prev.map(p=>p.id===editingRule?{...p,janelaData:value.date || undefined,janelaInicio:value.start || undefined,janelaFim:value.end || undefined,coletaOrigemId:value.collection || undefined,tempoMedioAtendimentoMinutos:value.minutes}:p));despachoKey.current=crypto.randomUUID();setEditingRule(null);}}/>}

      <header className="flex items-center gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">Nova rota</h1>
          <p className="mt-1 text-[15px] text-[#55657C]">Siga os 3 passos. O rascunho é salvo automaticamente.</p>
        </div>
        <button type="button" data-testid="btn-limpar-rascunho" onClick={handleLimparRascunho} className="min-h-11 shrink-0 px-2 text-sm font-bold text-[#55657C] hover:text-red-700">Limpar tudo</button>
      </header>

      {despachoEnviado && (
        <div role="status" className="fixed top-6 right-6 z-[100] max-w-sm p-4 rounded-xl bg-emerald-600 text-white text-sm font-semibold flex items-center gap-3 shadow-2xl animate-fadeIn">
          <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
          <span>{despachoEnviado}</span>
          <button type="button" onClick={() => setDespachoEnviado(null)} aria-label="Fechar aviso" className="ml-1 opacity-80 hover:opacity-100">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Alertas de Feedback */}
      {mensagemSucesso && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center gap-3 shadow-sm animate-fadeIn">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
          <span>{mensagemSucesso}</span>
        </div>
      )}

      {mensagemErro && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-center gap-3 shadow-sm animate-fadeIn">
          <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0" />
          <span>{mensagemErro}</span>
        </div>
      )}

      <div className="flex flex-col items-start gap-5 lg:flex-row lg:gap-6">
        <div className="w-full min-w-0 space-y-5 lg:flex-1">
          <DriverPicker motoristas={MOTORISTAS} sinais={sinais} selecionado={motoristaAtivo} onSelecionar={setMotoristaAtivo} />

          <section className={`${CARTAO} space-y-4 p-5`}>
            <div className="flex flex-wrap items-center gap-3">
              <StepTitle step={2}>Adicione as paradas</StepTitle>
              <ServiceTypePicker valor={tipoTarefa} onChange={tipo => { setTipoTarefa(tipo); setEspecificacaoOutro(''); setCartorio(null); setErroValidacao(null); }} />
            </div>

            {tipoTarefa === 'outros' && <OtherServiceField valor={especificacaoOutro} onChange={valor => { setEspecificacaoOutro(valor); if (ehRegistroDeAta(valor)) setCartorio(atual => atual?.registraAta ? atual : null); setErroValidacao(null); }} />}

            {noCartorio && <RegistryPicker {...cartoriosDaRota} servico={especificacaoOutro} selecionado={cartorio?.id ?? null} empresaId={empresaId}
              onSelecionar={c => { setCartorio(c); setPontoPreview({ nome: c.nome, coordenadas: c.coordenadas }); setErroValidacao(null); }} />}

            <div className="space-y-2">
            <div className={ROTULO}>
              {noCartorio ? 'Condomínio' : 'Cliente ou condomínio'}
              <ClienteCondominioSearchInput inputRef={clienteInputRef} value={nomeCliente} empresaId={empresaId}
                onChange={v => { setNomeCliente(v); setClienteSelecionadoId(null); }}
                onSelectClienteEndereco={handleSelectClienteCondominio} onSelectGooglePlace={handleSelectGooglePlace}
                paraCartorio={noCartorio} placeholder="Digite o nome para buscar" />
            </div>
            {!nomeCliente && <FrequentClients onEscolher={handleSelectClienteCondominio} />}
            </div>

            {!noCartorio && <div className={ROTULO}>
              Endereço
              <PlacesAutocompleteInput value={enderecoTexto} empresaId={empresaId} coordenadas={coordenadasSelecionadas}
                onChange={value => { setEnderecoTexto(value); setCoordenadasSelecionadas(null); setPontoPreview(null); }}
                onAddressSelect={handleAddressSelect} onSavedAddressSelect={handleSelectClienteCondominio}
                placeholder="Digite o endereço ou escolha um cliente salvo" />
            </div>}

            {!noCartorio && <div className="space-y-1.5">
              <label className={ROTULO}>
                <span>Celular do cliente <span className="font-medium text-[#55657C]">(opcional)</span></span>
                <input type="tel" inputMode="tel" name="whatsapp_cliente_ec" maxLength={25} autoComplete="off" value={whatsappCliente}
                  onChange={e => { setWhatsappCliente(formatarTelefoneDigitado(e.target.value)); setFuncaoContato(''); }}
                  placeholder="(48) 99999-9999" className={CAMPO} />
              </label>
              <p className="text-[13px] text-[#55657C]">Serve para o cliente receber a posição do motorista. Fica salvo para as próximas entregas.</p>
              <SavedContactsPicker clienteEnderecoId={clienteSelecionadoId} telefoneAtual={whatsappCliente}
                onEscolher={c => { setWhatsappCliente(formatarTelefone(c.telefone)); setFuncaoContato(c.funcao || ''); }}
                funcao={funcaoContato} onFuncao={setFuncaoContato} />
            </div>}

            <ObservationField valor={observacaoTexto} onChange={setObservacaoTexto} />

            <details>
              <summary className="flex min-h-11 w-fit cursor-pointer items-center text-sm font-bold underline underline-offset-4">Horário e coleta vinculada (opcional)</summary>
              <div className="mt-2 rounded-xl bg-surface p-4"><RouteRuleFields value={draftRule} onChange={setDraftRule} type={tipoTarefa} stops={entregasDaRota} /></div>
            </details>

            {erroValidacao && <p role="alert" className="text-sm font-semibold text-red-700">{erroValidacao}</p>}
            <button type="button" onClick={handleAdicionarEntrega} className={`${BOTAO_ESCURO} w-full`}>Adicionar parada</button>
          </section>

          <StopList cartoriosDaRota={cartoriosDaRota} paradas={paradasParaOMapa} empresaId={empresaId} onOrdem={handleOrdem} onSalvar={handleSalvarParada} onRemover={handleRemoverParada} onCondicoes={setEditingRule} />
        </div>

        <div className="w-full min-w-0 lg:sticky lg:top-6 lg:flex-1">
          <RouteSummary inteligente={otimizarAutomatico} onInteligente={() => setOtimizarAutomatico(prev => !prev)}
            mapa={<RouteMap nomesDaEquipe={MOTORISTAS.map(m => m.nome)} pontoPartida={pontoPartida} paradas={paradasParaOMapa} pontoPreview={pontoPreview} veiculosAtivos={veiculosNoMapa} otimizado={otimizarAutomatico} alturaMapa="h-[300px] lg:h-[430px]" />}
            saida={<StartPoint texto={pontoPartidaTexto} empresaId={empresaId} fixado={isPadraoFixado}
              onTexto={texto => { setPontoPartidaTexto(texto); setIsPadraoFixado(false); }} onEscolher={handleEscolherPartida} onFixar={handleFixarPontoPartidaPadrao} />}
            condicoes={constrained && <PlanningConditions saida={saidaPrevista} onSaida={setSaidaPrevista} onAgora={() => setSaidaPrevista(planningNow())} onRecalcular={() => setScheduleRevision(v => v + 1)}
              mensagem={schedulePlan ? `Sequência conferida · ${Math.ceil((schedulePlan.finish-ruleDateTime(...saidaPrevista.split('T') as [string,string]))/60000)} min com atendimento e espera (${Math.ceil(schedulePlan.waitingSeconds/60)} min de espera). Previsão sujeita ao trânsito e ao atendimento real.` : verifiedSchedule?.error || 'Calculando horários e vínculos pelas ruas…'} />}
            numeros={[
              { rotulo: 'Paradas', valor: String(entregasDaRota.length) },
              { rotulo: 'Distância', valor: kmTexto(metricasRota.distanciaOtimizadaKm) },
              { rotulo: tempoCompleto ? 'Tempo total' : 'Só o trajeto', valor: tempoTexto },
            ]}
            aviso={avisoResumo} economia={temEconomia}
            acoes={<RouteActions motorista={nomeDoMotorista} enviando={despachando} temParadas={entregasDaRota.length > 0} temUltimaRota={!!ultimaRotaDespachada?.paradas.length}
              onEnviar={handleEnviarParaMotorista} onWhatsApp={() => handleEnviarWhatsApp(paradasParaCompartilhar)} onCopiar={() => handleCopiarRota(paradasParaCompartilhar)} />} />
        </div>
      </div>

      {entregasDaRota.length > 0 && <div aria-hidden="true" className="h-14 lg:hidden" />}
      {entregasDaRota.length > 0 && <SendBar paradas={entregasDaRota.length} detalhe={calculado ? `${kmTexto(metricasRota.distanciaOtimizadaKm)}, ${tempoTexto}` : 'Calculando o trajeto'} motorista={nomeDoMotorista} enviando={despachando} onEnviar={handleEnviarParaMotorista} />}
    </div>
  );
};
