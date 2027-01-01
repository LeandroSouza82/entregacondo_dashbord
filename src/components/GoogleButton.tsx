import { useState } from 'react';
import { supabase } from '../lib/supabase';

/** Entrar e criar conta usam o mesmo acesso: quem ainda não tem empresa segue para o cadastro do teste grátis. */
export function GoogleButton({ texto, ajuda }: { texto: string; ajuda: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function abrir() {
    setBusy(true); setError('');
    try {
      const { error: err } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin + '/', queryParams: { prompt: 'select_account' } } });
      if (err) throw err;
    } catch { setError('Não foi possível abrir o Google. Tente novamente em instantes.'); }
    finally { setBusy(false); }
  }
  return <div className="space-y-2">
    <button type="button" onClick={() => void abrir()} disabled={busy} aria-describedby="google-sign-in-help" className="flex min-h-12 w-full items-center justify-center gap-2.5 rounded-full border border-[#747775] bg-white px-3 py-3 text-sm font-medium text-[#1f1f1f] transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-50" style={{ fontFamily: '"Google Sans", Arial, sans-serif' }}>
      <img src="/brand/google-g.png" alt="" aria-hidden="true" width={20} height={20} className="h-5 w-5 shrink-0 object-contain" />
      <span>{texto}</span>
    </button>
    <p id="google-sign-in-help" className="text-xs leading-relaxed text-slate-600">{ajuda}</p>
    {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
  </div>;
}
