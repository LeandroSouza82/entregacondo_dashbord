import { useState } from 'react';
import { supabase } from '../../lib/supabase';
import type { ComprovanteDaLista } from '../../features/deliveries/carregarEntregas';
import { Dialog } from '../common/Dialog';
import { BOTAO_CLARO } from '../routing/nova-rota/estilos';

type Imagem = { titulo: string; caminho: string };

/** Foto e assinatura que o motorista enviou. O endereço da imagem vale por um minuto. */
export function ProofImages({ comprovante }: { comprovante?: ComprovanteDaLista }) {
  const [aberta, setAberta] = useState<{ titulo: string; url: string } | null>(null);
  const [erro, setErro] = useState('');
  const imagens: Imagem[] = [];
  if (comprovante?.foto_path) imagens.push({ titulo: 'Foto', caminho: comprovante.foto_path });
  if (comprovante?.assinatura_path) imagens.push({ titulo: 'Assinatura', caminho: comprovante.assinatura_path });
  if (!imagens.length) return null;

  async function abrir({ titulo, caminho }: Imagem) {
    setErro('');
    const { data, error } = await supabase.storage.from('entregas-comprovantes').createSignedUrl(caminho, 60);
    if (error || !data) setErro('Não foi possível abrir esta imagem. Tente novamente.');
    else setAberta({ titulo, url: data.signedUrl });
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2.5">
        {imagens.map(i => <button key={i.titulo} type="button" onClick={() => void abrir(i)} className={BOTAO_CLARO}>Ver {i.titulo.toLocaleLowerCase('pt-BR')}</button>)}
      </div>
      {erro && <p role="alert" className="font-semibold text-red-800">{erro}</p>}
      {aberta && (
        <Dialog titulo={aberta.titulo} onFechar={() => setAberta(null)}>
          <img src={aberta.url} alt={`${aberta.titulo} enviada pelo motorista`} className="max-h-[70vh] w-full rounded-xl bg-[#F4F6F9] object-contain" />
        </Dialog>
      )}
    </div>
  );
}
