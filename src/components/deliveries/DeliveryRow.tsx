import type { ReactNode } from 'react';
import { StatusPill } from '../common/StatusPill';
import { formatarTelefone } from '../routing/SavedContactsPicker';
import type { EntregaDaLista } from '../../features/deliveries/carregarEntregas';
import { telefoneDaEntrega } from '../../features/deliveries/resolverOcorrencia';
import { linkWhatsApp } from '../../features/deliveries/whatsappEntrega';
import { PhoneForm } from './PhoneForm';
import { WhatsAppButton } from './WhatsAppButton';

const TIPO: Record<string, string> = { coleta: 'Coleta', outros: 'Outros' };

interface Props {
  entrega: EntregaDaLista; motorista: string; quando: string; empresa: string; mensagemProblema: string; detalhe: string;
  aberta: boolean; onAlternar: () => void;
  onSalvarCelular: (celular: string) => Promise<void>;
  children?: ReactNode; // ações de quem está com problema
}

export function DeliveryRow({ entrega, motorista, quando, empresa, mensagemProblema, detalhe, aberta, onAlternar, onSalvarCelular, children }: Props) {
  const nome = entrega.destinatario_nome, problema = entrega.status === 'tentativa_falha';
  const telefone = telefoneDaEntrega(entrega), link = linkWhatsApp(telefone, empresa, entrega.status, mensagemProblema);
  const painel = `detalhe-${entrega.id}`;
  const cliente = (
    <span className="flex min-w-0 flex-col gap-0.5">
      <strong className="text-[15.5px]">{nome}{entrega.unidade_apartamento && entrega.unidade_apartamento !== nome && <span className="font-medium text-[#55657C]"> · {entrega.unidade_apartamento}</span>}</strong>
      <span className="text-sm text-[#55657C]">{entrega.clientes_enderecos?.endereco_completo || 'Endereço não informado'}</span>
    </span>
  );
  return (
    <li data-entrega={entrega.id} className="border-b border-[#EEF1F5] py-4 last:border-0">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5">
        {problema ? (
          <button type="button" onClick={onAlternar} aria-pressed={aberta} aria-expanded={aberta} aria-controls={painel} className="flex min-h-12 min-w-0 flex-[2_1_240px] items-center gap-3 text-left">
            <span aria-hidden="true" className={`h-6 w-6 shrink-0 rounded-full bg-white ${aberta ? 'border-8 border-[#166534]' : 'border-2 border-[#7A899D]'}`} />
            {cliente}
          </button>
        ) : <div className="min-w-0 flex-[2_1_240px]">{cliente}</div>}
        <span className="flex flex-[1_1_110px] flex-col gap-0.5 text-sm">
          {motorista}
          <span className="text-[13px] text-[#55657C]">{TIPO[entrega.tipo_tarefa] ? `${TIPO[entrega.tipo_tarefa]} · ` : ''}{quando}</span>
        </span>
        <span className="lg:w-[160px]"><StatusPill status={entrega.status} /></span>
        <span className="ml-auto flex justify-end lg:w-[148px]">
          {problema
            ? <WhatsAppButton nome={nome} link={aberta ? link : null} motivoApagado={aberta ? 'cliente sem celular salvo' : 'selecione o condomínio primeiro'} />
            : <button type="button" onClick={onAlternar} aria-expanded={aberta} aria-controls={painel} aria-label={`${aberta ? 'Fechar' : 'Ver'} detalhes de ${nome}`} className="min-h-11 whitespace-nowrap rounded-[10px] border border-[#B9C4D3] bg-white px-4 text-sm font-bold hover:bg-slate-50">{aberta ? 'Fechar' : 'Ver detalhes'}</button>}
        </span>
      </div>
      {aberta && (
        <div id={painel} className="mt-3.5 flex flex-col gap-3 rounded-xl bg-[#F4F6F9] p-4 text-[14.5px] leading-relaxed">
          <p>{detalhe}</p>
          {entrega.observacoes_gestor && <p>Observação: {entrega.observacoes_gestor}</p>}
          {telefone ? <span className="font-semibold">Celular: {formatarTelefone(telefone)}</span> : <PhoneForm nome={nome} onSalvar={onSalvarCelular} />}
          {!problema && link && <span><WhatsAppButton nome={nome} link={link} texto="Falar no WhatsApp" /></span>}
          {children}
          <span className="text-[13px] text-[#55657C]">Código {entrega.codigo_rastreio}</span>
        </div>
      )}
    </li>
  );
}
