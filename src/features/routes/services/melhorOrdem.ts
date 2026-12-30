/**
 * Melhor ordem das paradas a partir dos custos entre os pontos (índice 0 = saída, sem volta).
 * Os custos podem ser diferentes na ida e na volta (mão única). Nunca devolve ordem pior que a digitada.
 */
const EXATO_ATE = 10;
const MARGEM = 1e-9;

export function custoDaOrdem(custos: number[][], ordem: number[]): number {
  let total = 0, atual = 0;
  for (const proxima of ordem) { total += custos[atual][proxima]; atual = proxima; }
  return total;
}

/** Testa todas as ordens possíveis (Held-Karp). */
function exata(custos: number[][]): number[] {
  const n = custos.length - 1, cheio = (1 << n) - 1;
  const custo = Array.from({ length: cheio + 1 }, () => new Array<number>(n).fill(Infinity));
  const veioDe = Array.from({ length: cheio + 1 }, () => new Array<number>(n).fill(-1));
  for (let i = 0; i < n; i++) custo[1 << i][i] = custos[0][i + 1];
  for (let feitas = 1; feitas <= cheio; feitas++) for (let ultima = 0; ultima < n; ultima++) {
    if (!Number.isFinite(custo[feitas][ultima])) continue;
    for (let proxima = 0; proxima < n; proxima++) {
      if (feitas & (1 << proxima)) continue;
      const com = feitas | (1 << proxima), total = custo[feitas][ultima] + custos[ultima + 1][proxima + 1];
      if (total < custo[com][proxima] - MARGEM) { custo[com][proxima] = total; veioDe[com][proxima] = ultima; }
    }
  }
  let ultima = custo[cheio].indexOf(Math.min(...custo[cheio])), feitas = cheio;
  const ordem: number[] = [];
  while (ultima >= 0) {
    ordem.unshift(ultima + 1);
    const antes = veioDe[feitas][ultima];
    feitas &= ~(1 << ultima);
    ultima = antes;
  }
  return ordem;
}

function vizinhoMaisProximo(custos: number[][]): number[] {
  const faltam = custos.slice(1).map((_, i) => i + 1), ordem: number[] = [];
  let atual = 0;
  while (faltam.length) {
    let melhor = 0;
    for (let i = 1; i < faltam.length; i++) if (custos[atual][faltam[i]] < custos[atual][faltam[melhor]]) melhor = i;
    [atual] = faltam.splice(melhor, 1);
    ordem.push(atual);
  }
  return ordem;
}

/** Inverte trechos e muda paradas de lugar enquanto a rota encurtar. */
function refinar(custos: number[][], inicial: number[]): number[] {
  let ordem = inicial, custo = custoDaOrdem(custos, ordem);
  for (let volta = 0, melhorou = true; melhorou && volta < 20; volta++) {
    melhorou = false;
    const tentar = (candidata: number[]) => {
      const c = custoDaOrdem(custos, candidata);
      if (c < custo - MARGEM) { ordem = candidata; custo = c; melhorou = true; }
    };
    for (let i = 0; i < ordem.length; i++) for (let k = 0; k < ordem.length; k++) {
      if (k > i) tentar([...ordem.slice(0, i), ...ordem.slice(i, k + 1).reverse(), ...ordem.slice(k + 1)]);
      if (k !== i) { const sem = ordem.filter((_, p) => p !== i); sem.splice(k, 0, ordem[i]); tentar(sem); }
    }
  }
  return ordem;
}

export function melhorOrdem(custos: number[][]): number[] {
  const digitada = custos.slice(1).map((_, i) => i + 1);
  if (digitada.length < 2) return digitada;
  const candidatas = digitada.length <= EXATO_ATE ? [exata(custos)] : [refinar(custos, digitada), refinar(custos, vizinhoMaisProximo(custos))];
  // Empate: fica a ordem que o gestor digitou.
  return candidatas.reduce((a, b) => custoDaOrdem(custos, b) < custoDaOrdem(custos, a) - MARGEM ? b : a, digitada);
}
