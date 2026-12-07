import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { hasActiveSupabaseSession } from '../../lib/company';

export interface ContatoCliente { id: string; telefone: string; funcao: string | null; nome: string | null; vezes_usado: number }
export const FUNCOES_CONTATO = ['Zelador', 'Síndico', 'Portaria', 'Administração', 'Morador'] as const;

/** 5548999990001 → (48) 99999-0001; outros países ficam com +código. */
export function formatarTelefone(t: string): string {
  const m = t.match(/^55(\d{2})(\d{4,5})(\d{4})$/);
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : `+${t}`;
}

/** Contatos já usados para este cliente: um toque preenche o WhatsApp. */
export function SavedContactsPicker({ clienteEnderecoId, telefoneAtual, onEscolher, funcao, onFuncao }: {
  clienteEnderecoId: string | null;
  telefoneAtual: string;
  onEscolher: (contato: ContatoCliente) => void;
  funcao: string;
  onFuncao: (f: string) => void;
}) {
  const [contatos, setContatos] = useState<{ id: string | null; lista: ContatoCliente[] }>({ id: null, lista: [] });
  useEffect(() => {
    let ativo = true;
    if (!clienteEnderecoId) return () => { ativo = false; };
    void hasActiveSupabaseSession().then(ok => {
      if (!ok || !ativo) return;
      return supabase.from('clientes_contatos').select('id,telefone,funcao,nome,vezes_usado')
        .eq('cliente_endereco_id', clienteEnderecoId).order('ultimo_uso_em', { ascending: false }).limit(8)
        .then(({ data }) => { if (ativo) setContatos({ id: clienteEnderecoId, lista: (data as ContatoCliente[]) || [] }); });
    });
    return () => { ativo = false; };
  }, [clienteEnderecoId]);
  const lista = contatos.id === clienteEnderecoId ? contatos.lista : [];
  const digitos = telefoneAtual.replace(/\D/g, '');
  const atual = lista.find(c => digitos && (c.telefone === digitos || c.telefone === '55' + digitos));

  return (
    <div className="flex flex-col gap-1.5">
      {lista.length > 0 && (
        <div className="flex flex-wrap gap-1.5" aria-label="Contatos salvos deste cliente">
          {lista.map(c => {
            const marcado = atual?.id === c.id;
            return (
              <button key={c.id} type="button" onClick={() => onEscolher(c)}
                className={`rounded-full border px-2.5 py-1 text-[12px] font-semibold transition ${marcado ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white' : 'border-[#CBD5E1] bg-white text-[#2B3A4F] hover:border-[#1D4ED8]'}`}>
                {(c.funcao || c.nome) ? <span className={marcado ? 'text-white/85' : 'text-[#64748B]'}>{[c.funcao, c.nome].filter(Boolean).join(' · ')} · </span> : null}
                {formatarTelefone(c.telefone)}
              </button>
            );
          })}
        </div>
      )}
      {digitos.length >= 10 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-[#64748B]">Este número é do:</span>
          {FUNCOES_CONTATO.map(f => (
            <button key={f} type="button" onClick={() => onFuncao(funcao === f ? '' : f)}
              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${funcao === f ? 'bg-[#EA580C] text-white' : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]'}`}>
              {f}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
