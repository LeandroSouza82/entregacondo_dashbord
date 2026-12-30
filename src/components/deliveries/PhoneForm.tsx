import { useState } from 'react';
import { formatarTelefoneDigitado } from '../../features/routes/utils/telefone';
import { BOTAO_ESCURO, CAMPO } from '../routing/nova-rota/estilos';

export function PhoneForm({ nome, onSalvar }: { nome: string; onSalvar: (celular: string) => Promise<void> }) {
  const [celular, setCelular] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  async function salvar() {
    setErro(''); setSalvando(true);
    try { await onSalvar(celular); } catch (e) { setErro((e as Error).message); setSalvando(false); }
  }
  return (
    <form onSubmit={e => { e.preventDefault(); void salvar(); }} className="flex flex-col gap-2">
      <span>Este cliente ainda não tem celular salvo.</span>
      <span className="flex flex-wrap gap-2">
        <input type="tel" inputMode="tel" aria-label={`Celular de ${nome}`} placeholder="(48) 99999-9999" value={celular} onChange={e => setCelular(formatarTelefoneDigitado(e.target.value))} className={`${CAMPO} flex-1 basis-44 sm:max-w-[280px]`} />
        <button type="submit" disabled={salvando} className={BOTAO_ESCURO}>{salvando ? 'Salvando...' : 'Salvar celular'}</button>
      </span>
      {erro && <span role="alert" className="font-semibold text-red-800">{erro}</span>}
    </form>
  );
}
