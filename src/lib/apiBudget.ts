// Disjuntor por aba do navegador: se algum bug fizer o painel pedir a mesma API
// sem parar (loop de efeito, re-render), as chamadas param sozinhas ao passar do
// limite da última hora. Mesmo sem bug, nenhum gestor precisa de mais que isso.
const LIMITES: Record<string, number> = { trajeto: 120, matriz: 60, enderecos: 240 };
const chamadas: Record<string, number[]> = {};

export function podeChamar(api: keyof typeof LIMITES | string): boolean {
  const agora = Date.now(), janela = 60 * 60 * 1000;
  const lista = (chamadas[api] ||= []).filter(t => agora - t < janela);
  chamadas[api] = lista;
  if (lista.length >= (LIMITES[api] ?? 100)) {
    if (lista.length === (LIMITES[api] ?? 100)) console.warn(`[apiBudget] Limite por hora atingido para "${api}" nesta aba.`);
    lista.push(agora); // continua contando, sem chamar
    return false;
  }
  lista.push(agora);
  return true;
}

/** Só para testes. */
export function zerarOrcamento() { for (const k of Object.keys(chamadas)) delete chamadas[k]; }
