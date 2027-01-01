import { useEffect, useRef, useState } from 'react';
import { conferirCnpj, type ConferenciaCnpj } from './conferirCnpj';

/** Confere assim que o CNPJ fica completo; o envio do formulário aproveita a mesma consulta. */
export function useConferenciaCnpj(cnpj: string, aoLocalizar: (razaoSocial: string) => void) {
  const [resultado, setResultado] = useState<{ cnpj: string; dados: ConferenciaCnpj } | null>(null);
  const consulta = useRef<{ cnpj: string; promessa: Promise<ConferenciaCnpj> } | null>(null);
  const localizar = useRef(aoLocalizar);
  useEffect(() => { localizar.current = aoLocalizar; });

  function conferir(numero: string) {
    if (consulta.current?.cnpj !== numero) consulta.current = { cnpj: numero, promessa: conferirCnpj(numero) };
    return consulta.current.promessa;
  }

  useEffect(() => {
    if (!cnpj) return;
    let ativo = true;
    void conferir(cnpj).then(dados => {
      if (!ativo) return;
      setResultado({ cnpj, dados });
      if (dados.situacao === 'ativa' && dados.razaoSocial) localizar.current(dados.razaoSocial);
    });
    return () => { ativo = false; };
  }, [cnpj]);

  return { conferir, dados: resultado?.cnpj === cnpj ? resultado.dados : null };
}
