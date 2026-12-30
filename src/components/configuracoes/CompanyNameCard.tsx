import { useEffect, useState } from 'react';
import { requireCompanyId } from '../../lib/company';
import { notifyCompanyNameChanged } from '../../lib/companyIdentity';
import { supabase } from '../../lib/supabase';
import { CAMPO, ROTULO } from '../routing/nova-rota/estilos';
import { SettingsCard } from './SettingsCard';

export function CompanyNameCard() {
  const [empresaId, setEmpresaId] = useState('');
  const [nome, setNome] = useState('');
  const [falhou, setFalhou] = useState(false);
  useEffect(() => {
    let ativo = true;
    void (async () => {
      try {
        const id = await requireCompanyId();
        const { data, error } = await supabase.from('empresas').select('nome').eq('id', id).single();
        if (error) throw error;
        if (ativo) { setEmpresaId(id); setNome(data.nome); }
      } catch { if (ativo) setFalhou(true); }
    })();
    return () => { ativo = false; };
  }, []);

  async function salvar() {
    const novo = nome.trim();
    if (novo.length < 2) throw new Error('Escreva o nome da empresa.');
    const { data, error } = await supabase.rpc('configurar_nome_empresa', { p_empresa_id: empresaId, p_nome: novo });
    if (error || (data as { sucesso?: boolean } | null)?.sucesso !== true) throw new Error('Não foi possível salvar o nome. Tente outra vez.');
    notifyCompanyNameChanged(empresaId, novo);
  }

  return (
    <SettingsCard titulo="Empresa" texto="Este é o nome que o cliente vê nas mensagens e nos comprovantes." alterado={nome} pronto={!!empresaId} onSalvar={salvar}>
      <label className={ROTULO}>Nome da empresa<input value={nome} onChange={e => setNome(e.target.value)} disabled={!empresaId} maxLength={120} autoComplete="off" className={CAMPO} /></label>
      <p className="rounded-xl bg-[#F4F6F9] p-3.5 text-sm">Olá! Sou o Marcos, da {nome.trim() || 'sua empresa'}. Estou a caminho para realizar sua entrega.</p>
      {falhou && <p role="alert" className="font-semibold text-red-700">Não foi possível carregar a empresa. Atualize a página.</p>}
    </SettingsCard>
  );
}
