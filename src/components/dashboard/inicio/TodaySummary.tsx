import type { resumoDeHoje } from '../../../features/inicio/resumoInicio';
import { Numeros } from '../../common/Numeros';
import { CARTAO } from '../../routing/nova-rota/estilos';

export function TodaySummary({ resumo }: { resumo: ReturnType<typeof resumoDeHoje> | null }) {
  return (
    <section aria-label="Resumo de hoje" className={`${CARTAO} px-[22px] py-[18px]`}>
      <h2 className="mb-2 text-[17px] font-extrabold">Hoje</h2>
      <Numeros itens={[
        { valor: resumo?.total, nome: 'paradas no total' },
        { valor: resumo?.entregues, nome: 'entregues', cor: 'text-[#166534]' },
        { valor: resumo?.aCaminho, nome: 'a caminho' },
        { valor: resumo?.comProblema, nome: 'com problema', cor: resumo?.comProblema ? 'text-red-700' : '' },
      ]} />
    </section>
  );
}
