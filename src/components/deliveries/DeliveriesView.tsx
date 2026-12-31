import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { useCompanyIdentity } from '../../lib/companyIdentity';
import { LIMITE_ENTREGAS, carregarEntregas, motoristasPara, type DadosEntregas, type EntregaDaLista } from '../../features/deliveries/carregarEntregas';
import { countByGroup, deliveriesCsv, filterDeliveries, statusGroup, type PeriodKey, type StatusGroup } from '../../features/deliveries/deliveryList';
import { ouvirOperacao } from '../../features/deliveries/ouvirOperacao';
import { detalheEntrega, quemRecebeu } from '../../features/deliveries/detalheEntrega';
import { cancelarEntrega, cancelarPedidoComMotorista, guardarParaOutraRota, passarParaOutroMotorista, salvarCelularDoCliente, tentarDeNovo } from '../../features/deliveries/resolverOcorrencia';
import { podePassar } from '../../features/deliveries/passarPedidos';
import { useMensagemProblema } from '../../features/empresa/mensagemProblema';
import { BOTAO_CLARO, CARTAO } from '../routing/nova-rota/estilos';
import { CancelWithDriver } from './CancelWithDriver';
import { ReceiptButton } from '../receipts/ReceiptButton';
import { DeliveryFilters } from './DeliveryFilters';
import { DeliveryRow } from './DeliveryRow';
import { ProblemActions } from './ProblemActions';
import { TransferPanel } from './TransferPanel';

const POR_VEZ = 10;
const VAZIO: DadosEntregas = { entregas: [], passouDoLimite: false, motoristas: [], comprovantes: {}, motivos: {} };
const diaLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const formatoQuando = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const formatoHora = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });

/** `soProblemas`: abre já nos problemas da semana, vindo do Início. */
export function DeliveriesView({ onAbrirNovaRota, soProblemas = false }: { onAbrirNovaRota: () => void; soProblemas?: boolean }) {
  const { id: empresaId, name: empresa } = useCompanyIdentity();
  const mensagemProblema = useMensagemProblema(empresaId);
  const hoje = diaLocal(new Date());
  const [periodo, setPeriodo] = useState<PeriodKey>(soProblemas ? '7d' : 'hoje');
  const [dia, setDia] = useState(hoje);
  const [situacao, setSituacao] = useState<StatusGroup>(soProblemas ? 'com_problema' : 'todas');
  const [busca, setBusca] = useState('');
  const [limite, setLimite] = useState(POR_VEZ);
  const [aberta, setAberta] = useState('');
  const [passando, setPassando] = useState<{ de: string; id: string } | null>(null);
  const [aviso, setAviso] = useState('');
  const [revisao, setRevisao] = useState(0);

  const consulta = `${periodo}|${periodo === 'dia' ? dia : ''}|${revisao}`;
  const [resultado, setResultado] = useState<{ consulta: string; dados: DadosEntregas; erro: string }>({ consulta: '', dados: VAZIO, erro: '' });
  const { dados, erro } = resultado, carregando = resultado.consulta !== consulta;
  useEffect(() => {
    let ativo = true;
    const [p, d] = consulta.split('|');
    carregarEntregas(p as PeriodKey, d)
      .then(novos => { if (ativo) setResultado({ consulta, dados: novos, erro: '' }); })
      .catch(e => {
        console.warn('[DeliveriesView] Falha ao carregar entregas:', e);
        if (ativo) setResultado({ consulta, dados: VAZIO, erro: 'Não foi possível carregar as entregas. Toque em Atualizar para tentar novamente.' });
      });
    return () => { ativo = false; };
  }, [consulta]);

  // O que muda na rua aparece sozinho, sem fechar o que está aberto. Se falhar, a lista atual continua.
  useEffect(() => {
    if (!empresaId) return;
    let ativo = true;
    const parar = ouvirOperacao(empresaId, () => {
      const [p, d] = consulta.split('|');
      carregarEntregas(p as PeriodKey, d).then(novos => { if (ativo) setResultado({ consulta, dados: novos, erro: '' }); }).catch(() => {});
    });
    return () => { ativo = false; parar(); };
  }, [empresaId, consulta]);

  // Outro filtro ou período recomeça a lista do topo, sem nada selecionado.
  const filtrar = <T,>(mudar: (v: T) => void) => (v: T) => { mudar(v); setLimite(POR_VEZ); setAberta(''); setAviso(''); };
  const nomes = useMemo(() => Object.fromEntries(dados.motoristas.map(m => [m.id, m.nome])), [dados]);
  const achadas = useMemo(() => filterDeliveries(dados.entregas, { search: busca }, nomes), [dados, busca, nomes]);
  const lista = useMemo(() => filterDeliveries(achadas, { group: situacao }), [achadas, situacao]);

  function resolvida(mensagem: string) { setAviso(mensagem); setAberta(''); setRevisao(r => r + 1); }

  const nomeDe = (id: string | null) => (id && nomes[id]) || 'O motorista';
  if (passando) {
    return (
      <div className="text-navy-800">
        <TransferPanel de={nomeDe(passando.de)} inicial={passando.id} pedidos={dados.entregas.filter(e => e.motorista_id === passando.de && podePassar(e))}
          motoristas={dados.motoristas.filter(m => m.ativo && m.id !== passando.de)} onVoltar={() => setPassando(null)}
          onPassar={async (ids, m) => { await passarParaOutroMotorista(ids, m.id); setPassando(null); resolvida(`${ids.length === 1 ? '1 entrega passou' : `${ids.length} entregas passaram`} para ${m.nome}.`); }} />
      </div>
    );
  }

  async function salvarCelular(entrega: EntregaDaLista, digitado: string) {
    const whatsapp_cliente = await salvarCelularDoCliente(entrega, digitado);
    setResultado(r => ({ ...r, dados: { ...r.dados, entregas: r.dados.entregas.map(e => e.cliente_endereco_id === entrega.cliente_endereco_id && e.clientes_enderecos
      ? { ...e, clientes_enderecos: { ...e.clientes_enderecos, whatsapp_cliente } } : e) } }));
  }

  function baixarPlanilha() {
    const recebedores = Object.fromEntries(Object.entries(dados.comprovantes).map(([id, c]) => [id, quemRecebeu(c)]));
    const url = URL.createObjectURL(new Blob([deliveriesCsv(lista, nomes, recebedores)], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `entregas-${hoje}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="flex flex-col gap-5 text-navy-800">
      <header>
        <h1 className="text-[28px] font-extrabold tracking-tight">Entregas</h1>
        <p className="mt-1 text-[15px] text-[#55657C]">Procure uma entrega e veja se chegou, quem recebeu e a que horas.</p>
      </header>

      <DeliveryFilters busca={busca} onBusca={filtrar(setBusca)} periodo={periodo} onPeriodo={filtrar(setPeriodo)} dia={dia} hoje={hoje} onDia={filtrar(setDia)}
        situacao={situacao} onSituacao={filtrar(setSituacao)} totais={countByGroup(achadas)} carregando={carregando} onAtualizar={() => { setAviso(''); setRevisao(r => r + 1); }} />

      {aviso && <p role="status" className="flex items-center gap-2 rounded-xl bg-[#E6F4EA] px-4 py-3 text-[14.5px] font-semibold text-[#14532D]"><CheckCircle2 aria-hidden="true" className="h-5 w-5 shrink-0" />{aviso}</p>}
      {erro && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-[14.5px] font-semibold text-red-800">{erro}</p>}
      {dados.passouDoLimite && <p role="status" className="rounded-xl bg-amber-50 px-4 py-3 text-[14.5px] text-amber-900">Mostrando as {LIMITE_ENTREGAS} mais recentes. Escolha um dia para ver as demais.</p>}

      <section aria-label="Lista de entregas" aria-busy={carregando} className={`${CARTAO} px-4 py-1 sm:px-[22px]`}>
        {lista.length === 0 && !erro && (
          <p className="py-5 text-[15px] text-[#55657C]">{carregando ? 'Carregando as entregas...' : dados.entregas.length ? 'Nenhuma entrega com essa busca ou situação.' : 'Nenhuma entrega neste período.'}</p>
        )}
        <ul>
          {lista.slice(0, limite).map(e => (
            <DeliveryRow key={e.id} entrega={e} empresa={empresa} mensagemProblema={mensagemProblema} aberta={aberta === e.id} onAlternar={() => { setAviso(''); setAberta(aberta === e.id ? '' : e.id); }}
              motorista={e.motorista_id ? nomes[e.motorista_id] || 'Motorista' : 'Sem motorista'}
              quando={(periodo === '7d' ? formatoQuando : formatoHora).format(new Date(e.data_hora_entrega ?? e.created_at))}
              detalhe={detalheEntrega(e, dados.comprovantes[e.id], dados.motivos[e.id])} onSalvarCelular={celular => salvarCelular(e, celular)}>
              {dados.comprovantes[e.id] && <ReceiptButton entregaId={e.id} empresa={empresa} onCelularSalvo={() => setRevisao(r => r + 1)} />}
              {e.status === 'tentativa_falha' && (
                <ProblemActions nome={e.destinatario_nome} motoristas={motoristasPara(e, dados.motoristas)}
                  onTentar={async m => { await tentarDeNovo(e.id, m.id); resolvida(`Pedido reenviado para ${m.nome}.`); }}
                  onOutraRota={() => { guardarParaOutraRota(e); onAbrirNovaRota(); }}
                  onCancelar={async () => { await cancelarEntrega(e.id); resolvida(`Entrega de ${e.destinatario_nome} cancelada.`); }} />
              )}
              {podePassar(e) && <button type="button" onClick={() => { setPassando({ de: e.motorista_id!, id: e.id }); window.scrollTo({ top: 0 }); }} className={`${BOTAO_CLARO} sm:self-start`}>Passar para outro motorista</button>}
              {statusGroup(e.status) === 'a_caminho' && (
                <CancelWithDriver key={e.chegada_em ?? 'a-caminho'} nome={e.destinatario_nome} motorista={nomeDe(e.motorista_id)} chegou={Boolean(e.chegada_em)}
                  onCancelar={async () => { await cancelarPedidoComMotorista(e.id); resolvida(`Pedido de ${e.destinatario_nome} cancelado.`); }} />
              )}
            </DeliveryRow>
          ))}
        </ul>
        {lista.length > limite && <button type="button" onClick={() => setLimite(l => l + POR_VEZ)} className="my-3 min-h-12 w-full rounded-[10px] border border-[#B9C4D3] text-[14.5px] font-bold hover:bg-slate-50">Mostrar mais ({lista.length - limite})</button>}
      </section>
      {lista.length > 0 && <button type="button" onClick={baixarPlanilha} className="min-h-11 self-start text-sm font-bold text-[#55657C] underline underline-offset-4 hover:text-navy-800">Baixar esta lista em planilha</button>}
    </div>
  );
}
