import { useRef, useState, type FormEvent } from 'react';
import { CircleCheck } from 'lucide-react';
import { ASSUNTOS, enviarImagem, registrarRelato, type Assunto } from '../../features/suporte/relatos';
import { BOTAO_CLARO, BOTAO_ESCURO, CAMPO, CARTAO, ROTULO } from '../routing/nova-rota/estilos';
import { ImagePicker } from './ImagePicker';

const MINIMO = 10, MAXIMO = 2000;

export function ReportForm({ assuntoInicial, telaAnterior, onEnviado }: { assuntoInicial: Assunto | ''; telaAnterior: string; onEnviado: () => void }) {
  const [assunto, setAssunto] = useState<Assunto | ''>(assuntoInicial);
  const [descricao, setDescricao] = useState('');
  const [imagens, setImagens] = useState<Blob[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const [protocolo, setProtocolo] = useState<number | null>(null);
  // Se o envio falhar no meio, as imagens que já chegaram não são enviadas outra vez.
  const enviadas = useRef(new Map<Blob, string>());

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (enviando) return;
    setErro('');
    if (!assunto) { setErro('Selecione o assunto.'); return; }
    if (descricao.trim().length < MINIMO) { setErro('Descreva o problema com mais detalhes.'); return; }
    setEnviando(true);
    try {
      const caminhos: string[] = [];
      for (const imagem of imagens) {
        const caminho = enviadas.current.get(imagem) ?? await enviarImagem(imagem);
        enviadas.current.set(imagem, caminho); caminhos.push(caminho);
      }
      setProtocolo(await registrarRelato(assunto, descricao.trim(), caminhos, telaAnterior));
      setDescricao(''); setImagens([]); setAssunto(''); enviadas.current.clear();
      onEnviado();
    } catch (e) { setErro(e instanceof Error ? e.message : 'Não foi possível enviar o relato. Tente novamente.'); }
    finally { setEnviando(false); }
  }

  if (protocolo !== null) return (
    <section role="status" aria-label="Relato enviado" className={`${CARTAO} flex flex-col items-center gap-3 p-6 text-center text-navy-800`}>
      <CircleCheck aria-hidden="true" className="h-12 w-12 text-[#15803D]" />
      <h2 className="text-lg font-extrabold">Relato enviado</h2>
      <p>Protocolo <strong>nº {protocolo}</strong>. Vamos analisar e responder nesta página. Se necessário, entraremos em contato pelo WhatsApp cadastrado.</p>
      <button type="button" onClick={() => setProtocolo(null)} className={BOTAO_CLARO}>Enviar outro relato</button>
    </section>
  );
  return (
    <form onSubmit={enviar} noValidate aria-label="Relatar problema" className={`${CARTAO} flex flex-col gap-4 p-5 text-[15px] text-navy-800 sm:px-[22px]`}>
      <label className={ROTULO}>Assunto
        <select value={assunto} disabled={enviando} onChange={e => { setAssunto(e.target.value as Assunto | ''); setErro(''); }} className={CAMPO}>
          <option value="">Selecione</option>
          {Object.entries(ASSUNTOS).map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}
        </select>
      </label>
      <label className={ROTULO}>Descrição do problema
        <textarea value={descricao} disabled={enviando} rows={6} maxLength={MAXIMO} onChange={e => { setDescricao(e.target.value); setErro(''); }} placeholder="O que você estava fazendo? O que aconteceu? Se apareceu uma mensagem de erro, escreva-a aqui." className={`${CAMPO} h-auto py-3 leading-relaxed`} />
      </label>
      <ImagePicker imagens={imagens} bloqueado={enviando} onMudar={setImagens} />
      <p className="rounded-[10px] bg-amber-50 px-3.5 py-3 text-sm text-amber-950"><strong>Não envie senhas nem dados do cartão.</strong> Se aparecerem na imagem, cubra-os antes de anexar.</p>
      {erro && <p role="alert" className="font-semibold text-red-700">{erro}</p>}
      <button type="submit" disabled={enviando} className={`${BOTAO_ESCURO} self-start`}>{enviando ? 'Enviando…' : 'Enviar relato'}</button>
      <p className="text-[13px] text-[#55657C]">Enviamos também o modelo do navegador e o tamanho da tela, para ajudar na análise.</p>
    </form>
  );
}
