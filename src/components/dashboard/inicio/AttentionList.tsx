import { useState } from 'react';
import { AlertTriangle, CheckCircle2, UserPlus } from 'lucide-react';
import { motoristasPara, type DadosEntregas, type EntregaDaLista } from '../../../features/deliveries/carregarEntregas';
import { detalheEntrega } from '../../../features/deliveries/detalheEntrega';
import { cancelarEntrega, guardarParaOutraRota, salvarCelularDoCliente, telefoneDaEntrega, tentarDeNovo } from '../../../features/deliveries/resolverOcorrencia';
import { linkWhatsApp } from '../../../features/deliveries/whatsappEntrega';
import type { PendenciaDaEquipe } from '../../../features/inicio/carregarInicio';
import { PhoneForm } from '../../deliveries/PhoneForm';
import { ProblemActions } from '../../deliveries/ProblemActions';
import { ReceiptButton } from '../../receipts/ReceiptButton';
import { WhatsAppButton } from '../../deliveries/WhatsAppButton';
import { BOTAO_ATENCAO, BOTAO_CLARO, CARTAO } from '../../routing/nova-rota/estilos';

const MOSTRAR = 5;
const LINHA = 'border-t border-[#F1DFC0] py-4';

interface Props {
  dados: DadosEntregas; problemas: EntregaDaLista[]; equipe: PendenciaDaEquipe[]; empresa: string; mensagemProblema: string; inicioDeHoje: string;
  onMudou: () => Promise<void>; onVerProblemas: () => void; onAbrirNovaRota: () => void; onAnalisar: () => void;
}

export function AttentionList({ dados, problemas, equipe, empresa, mensagemProblema, inicioDeHoje, onMudou, onVerProblemas, onAbrirNovaRota, onAnalisar }: Props) {
  const [selecionada, setSelecionada] = useState('');
  const [aviso, setAviso] = useState('');
  const confirmado = aviso && <p role="status" className="flex items-center gap-2 rounded-xl bg-[#E6F4EA] px-4 py-3 text-[14.5px] font-semibold text-[#14532D]"><CheckCircle2 aria-hidden="true" className="h-5 w-5 shrink-0" />{aviso}</p>;

  if (!problemas.length && !equipe.length) return (
    <>
      {confirmado}
      <section className={`${CARTAO} flex items-center gap-3 px-[22px] py-[18px]`}>
        <CheckCircle2 aria-hidden="true" className="h-6 w-6 shrink-0 text-[#166534]" />
        <span className="text-[15px] font-bold">Tudo certo. Nada precisa da sua atenção agora.</span>
      </section>
    </>
  );

  async function resolver(acao: Promise<void>, mensagem: string) {
    await acao;
    setAviso(mensagem); setSelecionada('');
    await onMudou();
  }

  return (
    <>
      {confirmado}
      <section aria-label="Precisa da sua atenção" className="rounded-2xl border border-[#F1DFC0] bg-[#FFFBF1] px-4 pb-1.5 pt-5 sm:px-[22px]">
        <h2 className="text-[17px] font-extrabold">Precisa da sua atenção</h2>
        <p className="mb-3.5 mt-1 text-sm text-[#55657C]">{problemas.length ? 'Selecione o condomínio para falar com o cliente.' : 'Tem gente esperando a sua resposta.'}</p>
        <ul>
          {problemas.slice(0, MOSTRAR).map(e => {
            const nome = e.destinatario_nome, aberta = selecionada === e.id, telefone = telefoneDaEntrega(e);
            const quando = new Date(e.data_hora_entrega ?? e.created_at), antiga = quando.getTime() < Date.parse(inicioDeHoje);
            return (
              <li key={e.id} data-problema={e.id} className={LINHA}>
                <div className="flex flex-wrap items-center gap-x-3.5 gap-y-3">
                  <button type="button" aria-pressed={aberta} onClick={() => { setAviso(''); setSelecionada(aberta ? '' : e.id); }} className="flex min-h-12 min-w-0 flex-[1_1_200px] items-center gap-3.5 text-left">
                    <span aria-hidden="true" className={`h-6 w-6 shrink-0 rounded-full bg-white ${aberta ? 'border-8 border-[#166534]' : 'border-2 border-[#7A899D]'}`} />
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <strong className="text-[15px]">{nome}</strong>
                      <span className="text-sm text-[#55657C]">{antiga && `Dia ${quando.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}: `}{detalheEntrega(e, dados.comprovantes[e.id], dados.motivos[e.id])}</span>
                    </span>
                  </button>
                  <span className="ml-auto"><WhatsAppButton nome={nome} link={aberta ? linkWhatsApp(telefone, empresa, e.status, mensagemProblema) : null} motivoApagado={aberta ? 'cliente sem celular salvo' : 'selecione o condomínio primeiro'} /></span>
                </div>
                {aberta && (
                  <div className="mt-3.5 flex flex-col gap-3 text-[14.5px]">
                    {!telefone && <PhoneForm nome={nome} onSalvar={async celular => { await salvarCelularDoCliente(e, celular); await onMudou(); }} />}
                    {dados.comprovantes[e.id] && <ReceiptButton entregaId={e.id} empresa={empresa} onCelularSalvo={() => void onMudou()} />}
                    <ProblemActions nome={nome} motoristas={motoristasPara(e, dados.motoristas)}
                      onTentar={m => resolver(tentarDeNovo(e.id, m.id), `Pedido reenviado para ${m.nome}.`)}
                      onOutraRota={() => { guardarParaOutraRota(e); onAbrirNovaRota(); }}
                      onCancelar={() => resolver(cancelarEntrega(e.id), `Entrega de ${nome} cancelada.`)} />
                  </div>
                )}
              </li>
            );
          })}
          {problemas.length > MOSTRAR && <li className={LINHA}><button type="button" onClick={onVerProblemas} className={`${BOTAO_CLARO} w-full`}>Ver todos os problemas ({problemas.length})</button></li>}
          {equipe.map(p => (
            <li key={p.id} className={`${LINHA} flex flex-wrap items-center gap-x-3.5 gap-y-3`}>
              <span aria-hidden="true" className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl bg-[#FDEFC8] text-[#7A4A06]"><UserPlus className="h-5 w-5" /></span>
              <span className="flex min-w-0 flex-[1_1_160px] flex-col gap-0.5"><strong className="text-[15px]">{p.titulo}</strong><span className="text-sm text-[#55657C]">{p.texto}</span></span>
              <button type="button" onClick={onAnalisar} aria-label={`Analisar: ${p.titulo}`} className={`${BOTAO_ATENCAO} ml-auto`}><AlertTriangle aria-hidden="true" className="h-[18px] w-[18px] shrink-0" />Analisar</button>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
