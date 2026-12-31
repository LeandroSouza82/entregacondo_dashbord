import { useEffect, useMemo, useState } from 'react';
import { ImagePlus, X } from 'lucide-react';
import { comprimirImagem } from '../../lib/comprimirImagem';
import { MAX_IMAGENS } from '../../features/suporte/relatos';
import { BOTAO_CLARO } from '../routing/nova-rota/estilos';

function Miniatura({ imagem, numero, bloqueado, onRemover }: { imagem: Blob; numero: number; bloqueado: boolean; onRemover: () => void }) {
  const url = useMemo(() => URL.createObjectURL(imagem), [imagem]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return (
    <li className="relative h-24 w-24 overflow-hidden rounded-xl border border-[#D3DBE6] bg-slate-50">
      <img src={url} alt={`Imagem ${numero} anexada`} className="h-full w-full object-cover" />
      <button type="button" disabled={bloqueado} onClick={onRemover} aria-label={`Remover imagem ${numero}`} className="absolute right-0 top-0 flex h-11 w-11 items-start justify-end p-1"><span className="rounded-full bg-navy-800 p-1 text-white"><X aria-hidden="true" className="h-4 w-4" /></span></button>
    </li>
  );
}

/** Até três imagens, já reduzidas antes do envio. */
export function ImagePicker({ imagens, bloqueado, onMudar }: { imagens: Blob[]; bloqueado: boolean; onMudar: (imagens: Blob[]) => void }) {
  const [erro, setErro] = useState('');
  const [preparando, setPreparando] = useState(false);
  const cheio = imagens.length >= MAX_IMAGENS;

  async function adicionar(arquivos: File[]) {
    setErro(''); setPreparando(true);
    const vagas = MAX_IMAGENS - imagens.length, prontas: Blob[] = [];
    let recusadas = 0;
    for (const arquivo of arquivos.slice(0, vagas)) { try { prontas.push(await comprimirImagem(arquivo)); } catch { recusadas++; } }
    if (prontas.length) onMudar([...imagens, ...prontas]);
    setPreparando(false);
    if (recusadas) setErro('Um dos arquivos não é uma imagem compatível. Envie uma captura de tela ou uma foto em JPG ou PNG.');
    else if (arquivos.length > vagas) setErro(`O limite é de ${MAX_IMAGENS} imagens por relato.`);
  }

  return (
    <div className="flex flex-col gap-2.5">
      <p className="text-[13.5px] font-bold text-navy-800">Imagens (opcional, até {MAX_IMAGENS})</p>
      {imagens.length > 0 && <ul className="flex flex-wrap gap-2.5">{imagens.map((imagem, i) => <Miniatura key={i} imagem={imagem} numero={i + 1} bloqueado={bloqueado} onRemover={() => { setErro(''); onMudar(imagens.filter(outra => outra !== imagem)); }} />)}</ul>}
      {!cheio && (
        <label className={`${BOTAO_CLARO} cursor-pointer self-start focus-within:ring-[3px] focus-within:ring-terracotta-400 ${bloqueado || preparando ? 'pointer-events-none opacity-50' : ''}`}>
          <ImagePlus aria-hidden="true" className="h-5 w-5" />{preparando ? 'Preparando…' : 'Anexar captura de tela'}
          <input type="file" accept="image/*" multiple disabled={bloqueado || preparando} className="sr-only" onChange={e => { const escolhidos = [...(e.target.files || [])]; e.target.value = ''; if (escolhidos.length) void adicionar(escolhidos); }} />
        </label>
      )}
      {erro && <p role="alert" className="text-sm font-semibold text-red-700">{erro}</p>}
    </div>
  );
}
