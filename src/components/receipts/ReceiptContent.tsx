import { useState } from 'react';
import { CheckCircle2, ExternalLink, MapPin, Maximize2, XCircle } from 'lucide-react';
import { imagemDoMapa, linhasDoComprovante, localDaConfirmacao, naoRealizado, resultado, type DadosDoComprovante } from '../../features/receipts/dadosDoComprovante';
import { Dialog } from '../common/Dialog';

const TITULO = 'text-[15px] font-extrabold';

function Evidence({ titulo, url, onAmpliar }: { titulo: string; url: string; onAmpliar: () => void }) {
  const [falhou, setFalhou] = useState(false);
  return (
    <figure className="flex min-w-0 flex-col gap-2">
      <figcaption className="text-[13.5px] font-bold text-[#55657C]">{titulo}</figcaption>
      {falhou ? <p role="alert" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">Não foi possível carregar esta imagem.</p> : (
        <button type="button" onClick={onAmpliar} aria-label={`Ampliar ${titulo.toLocaleLowerCase('pt-BR')}`} className="group relative overflow-hidden rounded-xl border border-[#D3DBE6] bg-[#F4F6F9]">
          <img src={url} alt={titulo} referrerPolicy="no-referrer" onError={() => setFalhou(true)} className="h-72 w-full object-contain" />
          <span className="absolute bottom-2 right-2 inline-flex items-center gap-1.5 rounded-lg bg-navy-800/85 px-2.5 py-1.5 text-xs font-bold text-white"><Maximize2 aria-hidden="true" className="h-3.5 w-3.5" />Ampliar</span>
        </button>
      )}
    </figure>
  );
}

function ConfirmationMap({ local, distancia }: { local: { lat: number; lng: number }; distancia?: string }) {
  const [semMapa, setSemMapa] = useState(false);
  const mapa = imagemDoMapa(local);
  return (
    <section aria-label="Local da confirmação" className="flex flex-col gap-2.5">
      <h3 className={TITULO}>Local da confirmação</h3>
      {/* O mapa exige saber de qual site vem o pedido; só o domínio é informado, nunca o link do comprovante. */}
      {mapa && !semMapa && <img src={mapa} alt="Mapa do local em que o motorista confirmou o atendimento" referrerPolicy="strict-origin-when-cross-origin" onError={() => setSemMapa(true)} className="aspect-[640/300] w-full rounded-xl border border-[#D3DBE6] bg-[#F4F6F9] object-cover" />}
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[#55657C]">
        <span>{distancia || 'Posição do celular do motorista no momento do registro.'}</span>
        <a href={`https://www.google.com/maps?q=${local.lat},${local.lng}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 font-bold text-navy-800 underline underline-offset-4"><ExternalLink aria-hidden="true" className="h-4 w-4" />Abrir no mapa</a>
      </p>
    </section>
  );
}

/** O comprovante completo. É a mesma tela para o gestor e para o cliente. */
export function ReceiptContent({ dados, distancia }: { dados: DadosDoComprovante; distancia?: string }) {
  const [ampliada, setAmpliada] = useState<{ titulo: string; url: string } | null>(null);
  const falhou = naoRealizado(dados), local = localDaConfirmacao(dados), Icone = falhou ? XCircle : CheckCircle2;
  const imagens = [{ titulo: 'Foto do atendimento', url: dados.foto_url }, { titulo: 'Assinatura de quem recebeu', url: dados.assinatura_url }]
    .filter((i): i is { titulo: string; url: string } => Boolean(i.url));
  return (
    <div className="flex flex-col gap-6 text-navy-800">
      <header className="overflow-hidden rounded-2xl border border-[#D3DBE6]">
        <p className="break-words bg-[#F1F5F9] px-5 py-3.5 text-center text-[15px] font-semibold">{dados.empresa_nome}</p>
        <div className="relative bg-navy-800 px-5 pb-6 pt-[88px] text-center text-white sm:px-28 sm:pt-6">
          <div className="absolute left-4 top-4 flex flex-col items-center gap-1">
            <img src="/favicon.svg" alt="" className="h-9 w-9 sm:h-11 sm:w-11" />
            <span className="text-xs font-extrabold tracking-tight">Entrega<span className="text-terracotta-400">Condo</span></span>
          </div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-terracotta-400">{falhou ? 'Registro de tentativa' : 'Comprovante do atendimento'}</p>
          <h2 className="mt-1.5 break-words text-[22px] font-extrabold tracking-tight">{dados.destinatario_nome}</h2>
          {dados.endereco && <p className="mt-1.5 flex items-start justify-center gap-1.5 text-sm text-slate-300"><MapPin aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-terracotta-400" /><span>{dados.endereco}</span></p>}
        </div>
      </header>
      <p className={`-mt-1 flex items-center gap-2 rounded-xl px-4 py-3 text-base font-extrabold ${falhou ? 'bg-red-50 text-red-800' : 'bg-[#E6F4EA] text-[#14532D]'}`}><Icone aria-hidden="true" className="h-6 w-6 shrink-0" />{resultado(dados)}</p>
      <dl className="grid gap-x-8 sm:grid-cols-2">
        {linhasDoComprovante(dados).map(([nome, valor]) => (
          <div key={nome} className="flex flex-col gap-0.5 border-b border-[#EEF1F5] py-2.5">
            <dt className="text-[13px] text-[#55657C]">{nome}</dt>
            <dd className="whitespace-pre-wrap break-words text-[15px] font-bold">{valor}</dd>
          </div>
        ))}
      </dl>
      <section aria-label="Evidências" className="flex flex-col gap-3">
        <h3 className={TITULO}>Evidências</h3>
        {imagens.length ? <div className={`grid gap-4 ${imagens.length > 1 ? 'sm:grid-cols-2' : ''}`}>{imagens.map(i => <Evidence key={i.titulo + i.url} {...i} onAmpliar={() => setAmpliada(i)} />)}</div>
          : <p className="rounded-xl bg-[#F4F6F9] p-4 text-sm text-[#55657C]">Sem foto ou assinatura neste registro.</p>}
      </section>
      {local && <ConfirmationMap local={local} distancia={distancia} />}
      {ampliada && <Dialog largo titulo={ampliada.titulo} onFechar={() => setAmpliada(null)}><img src={ampliada.url} alt={`${ampliada.titulo} em tamanho maior`} referrerPolicy="no-referrer" className="max-h-[76vh] w-full rounded-xl bg-[#F4F6F9] object-contain" /></Dialog>}
    </div>
  );
}
