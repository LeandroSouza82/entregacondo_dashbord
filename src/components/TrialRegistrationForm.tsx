import { useState, type FormEvent } from 'react';
import type { TrialRegistration } from '../lib/company';
import { formatarTelefoneDigitado } from '../features/routes/utils/telefone';
import { RECUSA_CNPJ } from '../features/cadastro/conferirCnpj';
import { useConferenciaCnpj } from '../features/cadastro/useConferenciaCnpj';
import { formatarDocumentoDigitado, isValidDocument, normalizeDocument } from '../lib/trialRegistration';

const inputClass = 'w-full h-11 rounded-xl border-2 border-slate-200 px-3 text-sm text-slate-900 focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-200';

export function TrialRegistrationForm({ email, initialName, onComplete, onSignOut }: {
  email: string; initialName: string;
  onComplete: (registration: TrialRegistration) => Promise<void>;
  onSignOut: () => Promise<void>;
}) {
  const [kind, setKind] = useState<'pf' | 'pj'>('pf');
  const [document, setDocument] = useState('');
  const [name, setName] = useState(initialName);
  const [legalName, setLegalName] = useState('');
  const [tradeName, setTradeName] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const tipoDocumento = kind === 'pf' ? 'CPF' : 'CNPJ';
  const documentoErrado = normalizeDocument(document).length === (kind === 'pf' ? 11 : 14) && !isValidDocument(kind, document);

  const cnpj = kind === 'pj' && isValidDocument(kind, document) ? normalizeDocument(document) : '';
  const conferencia = useConferenciaCnpj(cnpj, razao => setLegalName(atual => atual.trim() ? atual : razao));
  const recusa = conferencia.dados ? RECUSA_CNPJ[conferencia.dados.situacao] : '';

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    if (!isValidDocument(kind, document)) { setError(`Informe um ${tipoDocumento} válido.`); return; }
    const mobile = phone.replace(/\D/g, '');
    if (!/^[1-9]\d9\d{8}$/.test(mobile)) { setError('Informe um celular brasileiro com DDD e 11 dígitos.'); return; }
    if (name.trim().length < 3 || (kind === 'pj' && legalName.trim().length < 2)) { setError('Confira os nomes informados.'); return; }
    if (tradeName.trim().length < 2) { setError('Informe o nome da empresa. É ele que seus clientes vão ver.'); return; }
    setBusy(true);
    try {
      const motivo = cnpj ? RECUSA_CNPJ[(await conferencia.conferir(cnpj)).situacao] : '';
      if (motivo) { setError(motivo); return; }
      await onComplete({ tipo_pessoa: kind, documento: normalizeDocument(document), nome_responsavel: name.trim(),
        razao_social: kind === 'pj' ? legalName.trim() : '', nome_fantasia: tradeName.trim(), celular: mobile });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível concluir o cadastro. Tente novamente.');
    } finally { setBusy(false); }
  }

  return <form onSubmit={submit} className="space-y-4" aria-label="Cadastro para teste grátis">
    <div className="text-sm text-slate-600 space-y-2">
      <p className="font-semibold text-slate-900">Etapa 2 de 2 · Complete seu cadastro</p>
      <p>E-mail confirmado:<strong className="block break-all font-semibold text-slate-800">{email}</strong></p>
      <p>Seus 30 dias começam após concluir esta etapa. Um teste por CPF ou CNPJ e por celular, sem cartão.</p>
    </div>
    <fieldset disabled={busy} className="space-y-4">
      <legend className="text-xs font-bold text-slate-800 mb-2">Tipo de cadastro</legend>
      <div className="flex flex-wrap gap-4 text-sm">
        <label className="flex gap-2 items-center"><input type="radio" name="person-kind" value="pf" checked={kind === 'pf'} onChange={() => { setKind('pf'); setDocument(''); setError(''); }} />Pessoa física</label>
        <label className="flex gap-2 items-center"><input type="radio" name="person-kind" value="pj" checked={kind === 'pj'} onChange={() => { setKind('pj'); setDocument(''); setError(''); }} />Pessoa jurídica</label>
      </div>
      <div>
        <label htmlFor="trial-document" className="block text-xs font-bold text-slate-800 mb-1.5">{tipoDocumento} *</label>
        <input id="trial-document" className={inputClass} required autoComplete="off" inputMode={kind === 'pf' ? 'numeric' : 'text'} autoCapitalize="characters" spellCheck={false}
          maxLength={18} placeholder={kind === 'pf' ? '000.000.000-00' : '00.000.000/0000-00'} value={document} onChange={e => setDocument(formatarDocumentoDigitado(kind, e.target.value))}
          aria-invalid={documentoErrado || Boolean(recusa)} aria-describedby="trial-document-help" />
        {documentoErrado && <p role="status" className="mt-1 text-xs font-semibold text-red-700">Este {tipoDocumento} não existe. Confira os números.</p>}
        {cnpj && !conferencia.dados && <p role="status" className="mt-1 text-xs text-slate-600">Conferindo o CNPJ…</p>}
        {cnpj && recusa && <p role="status" className="mt-1 text-xs font-semibold text-red-700">{recusa}</p>}
        {cnpj && conferencia.dados?.situacao === 'ativa' && <p role="status" className="mt-1 break-words text-xs font-semibold text-emerald-800">CNPJ ativo{conferencia.dados.razaoSocial && `: ${conferencia.dados.razaoSocial}`}</p>}
        <p id="trial-document-help" className="text-xs text-slate-500 mt-1">Use seu documento ou o da empresa que você representa. Trocar de conta não renova o teste.</p>
      </div>
      {kind === 'pj' && <div>
        <label htmlFor="trial-legal-name" className="block text-xs font-bold text-slate-800 mb-1.5">Razão social *</label>
        <input id="trial-legal-name" className={inputClass} required minLength={2} maxLength={120} value={legalName} onChange={e => setLegalName(e.target.value)} />
      </div>}
      <div>
        <label htmlFor="company-name" className="block text-xs font-bold text-slate-800 mb-1.5">Nome da empresa *</label>
        <input id="company-name" className={inputClass} required minLength={2} maxLength={120} autoComplete="organization" placeholder="Como seus clientes conhecem" value={tradeName} onChange={e => setTradeName(e.target.value)} aria-describedby="company-name-help" />
        <p id="company-name-help" className="text-xs text-slate-500 mt-1">É o nome que seus clientes vão ver nas mensagens e no rastreio, e que fica no topo do painel. Você pode alterar depois em Configurações.</p>
      </div>
      <div>
        <label htmlFor="trial-name" className="block text-xs font-bold text-slate-800 mb-1.5">Seu nome completo (gestor) *</label>
        <input id="trial-name" className={inputClass} required minLength={3} maxLength={120} autoComplete="name" value={name} onChange={e => setName(e.target.value)} />
      </div>
      <div>
        <label htmlFor="trial-phone" className="block text-xs font-bold text-slate-800 mb-1.5">Celular com DDD *</label>
        <input id="trial-phone" className={inputClass} type="tel" required autoComplete="tel-national" maxLength={25} placeholder="(48) 99999-9999" value={phone} onChange={e => setPhone(formatarTelefoneDigitado(e.target.value))} />
      </div>
    </fieldset>
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    <p className="text-xs text-slate-500">Usamos estes dados para seu cadastro e controle do teste. O registro de uso do CPF/CNPJ e do celular é mantido para impedir novas liberações, inclusive após excluir a conta. O CNPJ é conferido em uma consulta pública.</p>
    <button type="submit" disabled={busy} className="w-full rounded-xl bg-orange-600 py-3 text-sm font-bold text-white hover:bg-orange-700 disabled:opacity-50">{busy ? 'Concluindo cadastro…' : 'Concluir cadastro e liberar 30 dias'}</button>
    <button type="button" disabled={busy} onClick={() => { setBusy(true); void onSignOut().catch(() => { setError('Não foi possível sair. Tente novamente.'); setBusy(false); }); }} className="w-full text-sm text-slate-600 underline disabled:opacity-50">Entrar com outra conta</button>
  </form>;
}
