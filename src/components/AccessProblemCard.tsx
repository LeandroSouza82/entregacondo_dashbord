import type { AccessProblem } from '../lib/accessProblem';

const base = 'min-h-11 w-full rounded-lg p-2.5 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-default ';
const principal = base + 'bg-slate-900 text-white hover:bg-slate-800';
const secundario = base + 'border border-slate-300 text-slate-700 hover:bg-slate-50';

export function AccessProblemCard({ problema, email, conferindo, onRetry, onChangeAccount }: {
  problema: AccessProblem; email: string; conferindo: boolean; onRetry: () => void; onChangeAccount: () => void;
}) {
  const trocar = problema.acao === 'trocar';
  const tentar = <button type="button" disabled={conferindo} onClick={onRetry} className={trocar ? secundario : principal}>{conferindo ? 'Conferindo…' : 'Tentar novamente'}</button>;
  return (
    <div className="space-y-4" role="alert">
      <div className="space-y-1.5 text-center">
        <h2 className="text-lg font-bold text-slate-900">{problema.titulo}</h2>
        <p className="text-sm text-slate-600">{problema.mensagem}</p>
      </div>
      {email && <p className="break-all rounded-xl bg-slate-100 px-3 py-2.5 text-center text-sm text-slate-700">Você entrou como <strong className="block">{email}</strong></p>}
      <div className="space-y-2">
        {!trocar && tentar}
        <button type="button" onClick={onChangeAccount} className={trocar ? principal : secundario}>Entrar com outra conta</button>
        {trocar && tentar}
      </div>
    </div>
  );
}
