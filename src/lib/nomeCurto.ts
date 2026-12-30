const primeiro = (nome: string) => nome.trim().split(/\s+/)[0] || '';

/** Só o primeiro nome. Quando outra pessoa da lista começa igual, o nome inteiro, para ninguém confundir. */
export function nomeCurto(nome: string, todos: string[]): string {
  const igual = (outro: string) => primeiro(outro).toLocaleLowerCase('pt-BR') === primeiro(nome).toLocaleLowerCase('pt-BR');
  return todos.filter(igual).length > 1 ? nome.trim() : primeiro(nome);
}
