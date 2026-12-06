import { receiptLabel } from "./receiptLabels";
import { useEffect, useState } from "react";
import { CheckCircle2, MapPin, Plus, Route, RotateCw, Search, Truck } from "lucide-react";
import { useUserProfile } from "../../lib/userProfile";
import { dataPorExtenso } from "../layout/Header";
import type { ActiveTab } from "../layout/Sidebar";
import { greeting, lastSevenDays, type DayBar } from "../../features/deliveries/deliveryList";
import { DriversPanel } from "./DriversPanel";
import { TodayDeliveriesTable, deliveryStatus } from "./TodayDeliveriesTable";
import { supabase } from "../../lib/supabase";
import { requireCompanyId } from "../../lib/company";
import type { Database } from "../../types/database";
import { RouteMap } from "../routing/RouteMap";
import { MapStyleSelector } from "../routing/MapStyleSelector";
import { DEFAULT_MAP_STYLE } from "../routing/mapStyles";
import type { PontoParada } from "../../types/logistics";
import {
  obterPontoPartidaPadrao,
  type PontoPartidaItem,
} from "../../features/routes/services/routeOptimization";
import {
  normalizarTipoVeiculo,
  type MotoristaVeiculoMapa,
} from "../../features/routes/utils/vehicleMovement";

type Delivery = Database["public"]["Tables"]["entregas"]["Row"] & {
  clientes_enderecos?:
    | Database["public"]["Tables"]["clientes_enderecos"]["Row"]
    | null;
};

type RotaPlanejada = Database["public"]["Tables"]["rotas_planejadas"]["Row"] & {
  configuracao_navegacao?: {
    latitude?: number;
    longitude?: number;
    retornar_ao_inicio?: boolean;
  };
};

interface OverviewViewProps {
  onGoToOptimizer?: () => void;
  onOpenNewDelivery?: () => void;
  onNavigate?: (tab: ActiveTab) => void;
}

export function OverviewView({
  onGoToOptimizer,
  onOpenNewDelivery,
  onNavigate,
}: OverviewViewProps) {
  const perfil = useUserProfile();
  const [week, setWeek] = useState<DayBar[] | null>(null);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [rotasPlanejadas, setRotasPlanejadas] = useState<RotaPlanejada[]>([]);
  const [paradasMapa, setParadasMapa] = useState<PontoParada[]>([]);
  const [pontoPartida, setPontoPartida] = useState<PontoPartidaItem>(() =>
    obterPontoPartidaPadrao(),
  );
  const [drivers, setDrivers] = useState<
    Database["public"]["Tables"]["motoristas"]["Row"][]
  >([]);
  const [receivers, setReceivers] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("Todas");
  const [driverFilter, setDriverFilter] = useState("");
  const [estiloMapa, setEstiloMapa] = useState<string>(DEFAULT_MAP_STYLE);
  const [loadError, setLoadError] = useState("");
  const [veiculosAtivos, setVeiculosAtivos] = useState<MotoristaVeiculoMapa[]>(
    [],
  );
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [revision, setRevision] = useState<number>(0);

  useEffect(() => {
    let active = true;

    async function loadData() {
      if (revision === 0) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }

      try {
        const companyId = await requireCompanyId();
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const weekStart = new Date(today);
        weekStart.setDate(weekStart.getDate() - 6);
        const [deliveryResult, routeResult, driverResult, weekResult] = await Promise.all([
          supabase
            .from("entregas")
            .select("*,clientes_enderecos(*)")
            .eq("empresa_id", companyId)
            .gte("created_at", today.toISOString())
            .order("ordem_na_rota", { ascending: true }),
          supabase
            .from("rotas_planejadas")
            .select("*")
            .eq("empresa_id", companyId)
            .gte("created_at", today.toISOString())
            .order("created_at", { ascending: false }),
          supabase
            .from("motoristas")
            .select("*")
            .eq("empresa_id", companyId)
            .eq("ativo", true),
          supabase
            .from("entregas")
            .select("created_at,status")
            .eq("empresa_id", companyId)
            .gte("created_at", weekStart.toISOString())
            .limit(5000),
        ]);
        for (const result of [deliveryResult, routeResult, driverResult, weekResult])
          if (result.error) throw result.error;
        const entregasCarregadas = deliveryResult.data as Delivery[];
        const rotasCarregadas = routeResult.data as RotaPlanejada[];

        // 3. Montagem dos pontos para o Mapa Operacional
        let paradasDoMapa: PontoParada[] = [];

        if (entregasCarregadas.length > 0) {
          paradasDoMapa = entregasCarregadas
            .filter((e) => e.status !== "cancelada")
            .map((e, idx) => {
              const cli = e.clientes_enderecos;
              const record = e as unknown as Record<string, unknown>;
              const route = rotasCarregadas.find((r) => r.id === e.rota_id);
              const snapshot = Array.isArray(route?.ordem_paradas_json)
                ? (route.ordem_paradas_json as any[]).find(
                    (p) =>
                      p.cliente_endereco_id === e.cliente_endereco_id ||
                      p.id === e.id,
                  )
                : undefined;
              const rawLat =
                record.latitude ?? cli?.latitude ?? snapshot?.coordenadas?.lat;
              const rawLng =
                record.longitude ??
                cli?.longitude ??
                snapshot?.coordenadas?.lng;
              const lat = rawLat == null ? NaN : Number(rawLat);
              const lng = rawLng == null ? NaN : Number(rawLng);

              return {
                id: e.id,
                status: e.status,
                rotaId: e.rota_id || undefined,
                sequencia: e.ordem_na_rota || idx + 1,
                clienteEnderecoId: e.cliente_endereco_id,
                nomeLocal:
                  cli?.nome_identificador || e.unidade_apartamento || "Local",
                destinatario: e.destinatario_nome,
                enderecoFormatado: String(
                  record.endereco ||
                    snapshot?.endereco_formatado ||
                    cli?.endereco_completo ||
                    "",
                ),
                coordenadas: { lat, lng },
                tempoMedioAtendimentoMinutos: cli?.tempo_medio_minutos || 0,
                tipoTarefa: (e.tipo_tarefa as any) || "entrega",
                prioridade: (e.prioridade as any) || "normal",
                codigoRastreio: e.codigo_rastreio,
              };
            })
            .filter(
              (p) =>
                Number.isFinite(p.coordenadas.lat) &&
                Number.isFinite(p.coordenadas.lng) &&
                Math.abs(p.coordenadas.lat) <= 90 &&
                Math.abs(p.coordenadas.lng) <= 180,
            );
        }

        // 4. Consulta motoristas e veículos ativos com localização em tempo real
        let driverRows: Database["public"]["Tables"]["motoristas"]["Row"][] =
          [];
        let veiculosLista: MotoristaVeiculoMapa[] = [];
        if (companyId) {
          try {
            const { data: motData, error } = driverResult;

            if (!error && Array.isArray(motData)) {
              driverRows = motData;
              veiculosLista = motData
                .map((m) => {
                  const tipo = normalizarTipoVeiculo(
                    m.veiculo_tipo,
                    m.veiculo_modelo,
                  );
                  const rotaDoMotorista = rotasCarregadas.find(
                    (r) => r.motorista_id === m.id && r.status !== "cancelada",
                  );

                  const lat =
                    m.latitude_atual == null ? NaN : Number(m.latitude_atual);
                  const lng =
                    m.longitude_atual == null ? NaN : Number(m.longitude_atual);

                  return {
                    id: m.id,
                    nome: m.nome,
                    veiculo_tipo: tipo,
                    veiculo_modelo: m.veiculo_modelo || "Veículo Padrão",
                    veiculo_placa: m.veiculo_placa || "",
                    status:
                      (m.status as any) ||
                      (rotaDoMotorista ? "em_rota" : "disponivel"),
                    coordenadas: {
                      lat,
                      lng,
                    },
                    localizacao_atualizada_em:
                      m.localizacao_atualizada_em || undefined,
                    rota_id: rotaDoMotorista?.id,
                  };
                })
                .filter(
                  (v) =>
                    Number.isFinite(v.coordenadas.lat) &&
                    Number.isFinite(v.coordenadas.lng) &&
                    v.localizacao_atualizada_em &&
                    Date.now() - Date.parse(v.localizacao_atualizada_em) <
                      300000,
                );
            }
          } catch (e) {
            throw e;
          }
        }

        const received: Record<string, string> = {};
        if (companyId && entregasCarregadas.length) {
          const receiptResult = await supabase
            .from("entrega_comprovantes")
            .select("entrega_id,recebedor_tipo,recebedor_nome")
            .eq("empresa_id", companyId)
            .in(
              "entrega_id",
              entregasCarregadas.map((d) => d.id),
            );
          if (receiptResult.error) throw receiptResult.error;
          for (const receipt of receiptResult.data || []) {
            if (receipt.recebedor_tipo !== "tentativa_falha")
              received[receipt.entrega_id] = [
                receiptLabel(receipt.recebedor_tipo),
                receipt.recebedor_nome,
              ]
                .filter(Boolean)
                .join(" · ");
          }
        }
        if (active) {
          setDeliveries(entregasCarregadas);
          setRotasPlanejadas(rotasCarregadas);
          setParadasMapa(paradasDoMapa);
          setPontoPartida(obterPontoPartidaPadrao());
          setDrivers(driverRows);
          setReceivers(received);
          setLoadError("");
          setVeiculosAtivos(veiculosLista);
          setWeek(lastSevenDays((weekResult.data || []) as { created_at: string; status: string }[]));
        }
      } catch (err) {
        console.warn("[OverviewView] Falha ao consultar operação:", err);
        if (active)
          setLoadError("Não foi possível atualizar os dados. Tente novamente.");
        if (active) {
        }
      } finally {
        if (active) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    }

    void loadData();

    // Sincronização em tempo real de posições de motoristas via canal do Supabase
    const canalMotoristas = supabase
      .channel("realtime_fleet_overview")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "motoristas" },
        () => {
          if (document.visibilityState === "visible") void loadData();
        },
      )
      .subscribe();

    const refreshTimer = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadData();
    }, 8000);

    return () => {
      window.clearInterval(refreshTimer);
      void supabase.removeChannel(canalMotoristas);
      active = false;
    };
  }, [revision]);

  const entregasConcluidas = deliveries.filter(
    (d) => d.status === "entregue",
  ).length;
  const entregasEmTransito = deliveries.filter(
    (d) => d.status === "em_transito" || d.status === "atribuida",
  ).length;
  const totalKmHoje = rotasPlanejadas.reduce(
    (acc, r) =>
      acc +
      (r.metricas_fonte === "mapbox_directions_planejamento" &&
      r.metricas_atualizadas_em
        ? Number(r.distancia_otimizada_km || 0)
        : 0),
    0,
  );

  const occurrences = deliveries.filter(
    (d) => deliveryStatus(d.status) === "Ocorrência",
  ).length;
  const savedKm = rotasPlanejadas.reduce(
    (sum, r) =>
      sum +
      (r.metricas_fonte === "mapbox_directions_planejamento" &&
      r.metricas_atualizadas_em
        ? Math.max(
            0,
            Number(r.distancia_original_km || 0) -
              Number(r.distancia_otimizada_km || 0),
          )
        : 0),
    0,
  );
  const progress = drivers.map((driver) => {
    const tasks = deliveries.filter((d) => d.motorista_id === driver.id);
    const next = tasks.find(
      (d) =>
        ![
          "entregue",
          "tentativa_falha",
          "falha",
          "falhou",
          "cancelada",
        ].includes(d.status),
    );
    return {
      driver,
      total: tasks.length,
      completed: tasks.filter((d) => d.status === "entregue").length,
      next: next?.clientes_enderecos?.endereco_completo || "",
      active: rotasPlanejadas.some(
        (r) => r.motorista_id === driver.id && r.status === "em_execucao",
      ),
    };
  });
  const filtered = deliveries.filter(
    (d) =>
      (!driverFilter || d.motorista_id === driverFilter) &&
      (statusFilter === "Todas" || deliveryStatus(d.status) === statusFilter) &&
      `${d.destinatario_nome} ${d.codigo_rastreio} ${d.clientes_enderecos?.endereco_completo || ""}`
        .toLocaleLowerCase("pt-BR")
        .includes(search.toLocaleLowerCase("pt-BR")),
  );
  const routeIds = new Set(
    rotasPlanejadas
      .filter((r) => !driverFilter || r.motorista_id === driverFilter)
      .map((r) => r.id),
  );
  const weekTotal = week?.reduce((sum, day) => sum + day.total, 0) ?? 0;
  const weekMax = Math.max(1, ...(week || []).map((day) => day.total));
  const showOnboarding = !loading && !loadError && week !== null && weekTotal === 0;
  const pct = deliveries.length ? Math.round((entregasConcluidas / deliveries.length) * 100) : 0;
  const activeDrivers = progress.filter((p) => p.active).length;
  const kpis: { label: string; value: string | number; caption: string; tone?: "danger" | "ok" }[] = [
    { label: "Entregas hoje", value: deliveries.length, caption: deliveries.length ? "tarefas cadastradas hoje" : "nenhuma tarefa cadastrada hoje" },
    { label: "Concluídas", value: entregasConcluidas, caption: `${pct}% do total do dia`, tone: pct > 0 ? "ok" : undefined },
    { label: "Em rota agora", value: entregasEmTransito, caption: activeDrivers === 1 ? "1 motorista em rota" : `${activeDrivers} motoristas em rota` },
    { label: "Km economizados", value: `${savedKm.toFixed(1).replace(".", ",")} km`, caption: "pela rota inteligente" },
    { label: "Ocorrências", value: occurrences, caption: occurrences ? "exigem sua atenção" : "nenhuma ocorrência hoje", tone: occurrences ? "danger" : undefined },
  ];
  const card = "rounded-2xl border border-[#E5E9F0] bg-white";
  return (
    <div className="space-y-6 text-navy-800">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[13px] font-semibold text-slate-500">
            {dataPorExtenso()}
            <span className="mx-1.5 text-slate-300">·</span>
            <span className={refreshing ? "text-terracotta-700" : ""}>{refreshing ? "atualizando…" : "atualização automática"}</span>
          </p>
          <h1 className="mt-1 text-[26px] font-extrabold tracking-tight">
            {greeting(new Date().getHours())}, {perfil.primeiroNome}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 focus-within:border-terracotta-600 focus-within:ring-2 focus-within:ring-terracotta-500/20">
            <Search size={16} className="text-slate-400" />
            <input
              aria-label="Buscar entregas"
              placeholder="Buscar cliente, endereço ou pedido"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-56 bg-transparent text-[13px] outline-none"
            />
          </label>
          <button
            type="button"
            onClick={() => setRevision((r) => r + 1)}
            aria-label="Atualizar operação"
            disabled={refreshing}
            className="rounded-lg border border-slate-200 bg-white p-2.5 text-slate-600 hover:bg-slate-50 disabled:opacity-60"
          >
            <RotateCw size={18} className={refreshing ? "animate-spin" : ""} />
          </button>
          <button
            type="button"
            onClick={onOpenNewDelivery || onGoToOptimizer}
            className="flex items-center gap-2 rounded-lg bg-terracotta-600 px-4 py-2.5 text-[13px] font-bold text-white shadow-sm hover:bg-terracotta-700"
          >
            <Plus size={17} />
            Nova entrega
          </button>
        </div>
      </header>
      {loadError && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {loadError}
        </p>
      )}

      {showOnboarding && (
        <section aria-label="Primeiros passos" className={`${card} p-5`}>
          <h2 className="text-[15.5px] font-bold">Primeiros passos</h2>
          <p className="mt-1 text-[13px] text-slate-500">Três passos para colocar a primeira rota na rua.</p>
          <ol className="mt-4 grid gap-3 md:grid-cols-3">
            {[
              { n: 1, icon: Truck, title: "Convide um motorista", text: "Envie o código da empresa para o motorista instalar o app e pedir acesso.", tab: "drivers" as ActiveTab, done: drivers.length > 0 },
              { n: 2, icon: MapPin, title: "Cadastre os endereços", text: "Salve os condomínios e clientes atendidos com frequência.", tab: "condos" as ActiveTab, done: false },
              { n: 3, icon: Route, title: "Crie a primeira rota", text: "Adicione as paradas e a rota inteligente organiza a ordem.", tab: "new_route" as ActiveTab, done: false },
            ].map((step) => (
              <li key={step.n}>
                <button
                  type="button"
                  onClick={() => onNavigate?.(step.tab)}
                  className="flex h-full w-full items-start gap-3 rounded-xl border border-slate-200 p-4 text-left hover:border-terracotta-300 hover:bg-terracotta-50/40"
                >
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${step.done ? "bg-emerald-50 text-emerald-700" : "bg-terracotta-50 text-terracotta-700"}`}>
                    {step.done ? <CheckCircle2 size={18} /> : <step.icon size={18} />}
                  </span>
                  <span>
                    <span className="block text-[13.5px] font-bold">{step.n}. {step.title}</span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-slate-500">{step.text}</span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </section>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {kpis.map((kpi, i) => (
          <section key={kpi.label} className={`${card} p-4 ${i === 4 ? "col-span-2 md:col-span-1" : ""}`}>
            <h2 className="text-[12.5px] font-semibold text-slate-500">{kpi.label}</h2>
            <strong className={`mt-2 block text-[28px] font-extrabold leading-none tracking-tight ${kpi.tone === "danger" ? "text-red-700" : ""}`}>
              {loading ? "—" : kpi.value}
            </strong>
            {i === 1 && (
              <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-emerald-600" style={{ width: `${pct}%` }} />
              </div>
            )}
            <p className={`mt-2 text-xs font-medium ${kpi.tone === "danger" ? "text-red-700" : kpi.tone === "ok" ? "text-emerald-700" : "text-slate-500"}`}>
              {kpi.caption}
            </p>
          </section>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.62fr_1fr]">
        <section className={`${card} p-5`}>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <h2 className="text-[15.5px] font-bold">Rotas em tempo real</h2>
            {activeDrivers > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                {activeDrivers === 1 ? "1 motorista em rota" : `${activeDrivers} motoristas em rota`}
              </span>
            )}
            <MapStyleSelector value={estiloMapa} onChange={setEstiloMapa} className="ml-auto" />
          </div>
          {drivers.length > 1 && (
            <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por motorista">
              <button
                type="button"
                onClick={() => setDriverFilter("")}
                aria-pressed={!driverFilter}
                className={`rounded-full border px-3 py-1.5 text-xs font-bold ${!driverFilter ? "border-navy-800 bg-navy-800 text-white" : "border-slate-200 text-slate-600 hover:bg-slate-50"}`}
              >
                Todos
              </button>
              {drivers.map((d) => (
                <button
                  type="button"
                  key={d.id}
                  onClick={() => setDriverFilter(d.id)}
                  aria-pressed={driverFilter === d.id}
                  className={`rounded-full border px-3 py-1.5 text-xs font-bold ${driverFilter === d.id ? "border-navy-800 bg-navy-800 text-white" : "border-slate-200 text-slate-600 hover:bg-slate-50"}`}
                >
                  {d.nome.split(" ")[0]}
                </button>
              ))}
            </div>
          )}
          <div className="overflow-hidden rounded-xl">
            <RouteMap
              estiloMapa={estiloMapa}
              showStartPoint={false}
              routeOrigins={Object.fromEntries(
                rotasPlanejadas.map((r) => [
                  r.id,
                  r.configuracao_navegacao || {},
                ]),
              )}
              pontoPartida={pontoPartida}
              paradas={paradasMapa.filter(
                (p) => !driverFilter || (p.rotaId && routeIds.has(p.rotaId)),
              )}
              veiculosAtivos={veiculosAtivos.filter(
                (v) => !driverFilter || v.id === driverFilter,
              )}
              otimizado
            />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-semibold text-slate-600">
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-blue-700" />Pendente</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-green-700" />Concluída</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-red-600" />Ocorrência</span>
            <span className="font-medium text-slate-400 sm:ml-auto">
              Veículos com GPS dos últimos 5 minutos{totalKmHoje > 0 ? ` · ${totalKmHoje.toFixed(1).replace(".", ",")} km planejados` : ""}
            </span>
          </div>
        </section>
        <DriversPanel
          rows={progress.filter(
            (p) => !driverFilter || p.driver.id === driverFilter,
          )}
          onAssign={onOpenNewDelivery || onGoToOptimizer}
        />
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1fr_1.62fr]">
        <section className={`${card} p-5`}>
          <div className="mb-4 flex items-baseline justify-between gap-3">
            <h2 className="text-[15.5px] font-bold">Últimos 7 dias</h2>
            <span className="text-xs font-semibold text-slate-500">{week ? `${weekTotal} ${weekTotal === 1 ? "tarefa" : "tarefas"}` : "—"}</span>
          </div>
          <div className="flex h-44 items-end gap-2.5" role="img" aria-label={week ? `Tarefas por dia: ${week.map((d) => `${d.label} ${d.total}`).join(", ")}` : "Carregando"}>
            {(week || []).map((day) => (
              <div key={day.key} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                <span className="text-[11px] font-bold text-slate-600">{day.total}</span>
                <div
                  className={`w-full max-w-9 rounded-t-md rounded-b-sm ${day.isToday ? "bg-terracotta-600" : "bg-slate-200"}`}
                  style={{ height: `${Math.max(2, (day.total / weekMax) * 100)}%` }}
                  title={`${day.delivered} entregues de ${day.total}`}
                />
                <span className={`text-[11.5px] ${day.isToday ? "font-bold text-navy-800" : "text-slate-500"}`}>{day.label}</span>
              </div>
            ))}
          </div>
        </section>

        <section className={`${card} overflow-hidden`}>
          <div className="flex flex-wrap items-center gap-2 p-5 pb-4">
            <h2 className="mr-auto text-[15.5px] font-bold">Entregas de hoje</h2>
            {["Todas", "Em rota", "Entregue", "Ocorrência"].map((status) => (
              <button
                type="button"
                key={status}
                onClick={() => setStatusFilter(status)}
                aria-pressed={status === statusFilter}
                className={`rounded-full border px-3 py-1.5 text-xs font-bold ${status === statusFilter ? "border-navy-800 bg-navy-800 text-white" : "border-slate-200 text-slate-600 hover:bg-slate-50"}`}
              >
                {status === "Em rota" ? "Em trânsito" : status}{" "}
                <span className={status === statusFilter ? "text-white/70" : "text-slate-400"}>
                  {status === "Todas"
                    ? deliveries.length
                    : deliveries.filter((d) => deliveryStatus(d.status) === status).length}
                </span>
              </button>
            ))}
            {onNavigate && (
              <button type="button" onClick={() => onNavigate("deliveries")} className="ml-1 text-[13px] font-bold text-terracotta-700 hover:text-terracotta-800">
                Ver todas
              </button>
            )}
          </div>
          {loading ? (
            <p className="p-12 text-center text-sm text-slate-500">Carregando dados da empresa…</p>
          ) : (
            <TodayDeliveriesTable
              rows={filtered}
              drivers={Object.fromEntries(drivers.map((d) => [d.id, d.nome]))}
              receivers={receivers}
            />
          )}
        </section>
      </div>
    </div>
  );
}
