import type { resumoDeHoje } from '../../../features/inicio/resumoInicio';
import { CARTAO } from '../../routing/nova-rota/estilos';

export function TodaySummary({ resumo }: { resumo: ReturnType<typeof resumoDeHoje> | null }) {
  const numeros = [
    { valor: resumo?.total, nome: 'paradas no total', cor: '' },
    { valor: resumo?.entregues, nome: 'entregues', cor: 'text-[#166534]' },
    { valor: resumo?.aCaminho, nome: 'a caminho', cor: '' },
    { valor: resumo?.comProblema, nome: 'com problema', cor: resumo?.comProblema ? 'text-red-700' : '' },
  ];
  return (
    <section aria-label="Resumo de hoje" className={`${CARTAO} px-[22px] py-[18px]`}>
      <h2 className="mb-2 text-[17px] font-extrabold">Hoje</h2>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
        {numeros.map(n => (
          <div key={n.nome} className="flex flex-col-reverse py-1">
            <dt className="text-sm text-[#55657C]">{n.nome}</dt>
            <dd className={`text-[34px] font-extrabold leading-tight tracking-tight ${n.cor}`}>{n.valor ?? '–'}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
