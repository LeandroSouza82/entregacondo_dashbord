import { useEffect, useState } from 'react';
import { abrirComprovante } from '../../features/receipts/buscarComprovantes';
import { localDaConfirmacao } from '../../features/receipts/dadosDoComprovante';
import { coordenadasValidas } from '../../features/routes/services/addressCoordinates';
import { calculateStraightDistanceKm } from '../../services/logisticsEngine';
import { Dialog } from '../common/Dialog';
import { BOTAO_CLARO } from '../routing/nova-rota/estilos';
import { ReceiptActions } from './ReceiptActions';
import { ReceiptContent } from './ReceiptContent';

type Aberto = Awaited<ReturnType<typeof abrirComprovante>>;

function distanciaDoEndereco({ comprovante, dados }: Aberto): string | undefined {
  const local = localDaConfirmacao(dados), c = comprovante.entregas.clientes_enderecos;
  const endereco = { lat: Number(c?.latitude), lng: Number(c?.longitude) };
  if (!local || !coordenadasValidas(endereco)) return undefined;
  const km = calculateStraightDistanceKm(local, endereco), metros = Math.round(km * 1000);
  return `Registro feito a cerca de ${metros < 1000 ? `${Math.max(metros, 1)} m` : `${km.toFixed(1).replace('.', ',')} km`} do endereço cadastrado.`;
}

/** Comprovante completo por cima da tela: usado em Comprovantes e em Entregas. */
export function ReceiptDialog({ entregaId, empresa, onFechar, onCelularSalvo }: { entregaId: string; empresa: string; onFechar: () => void; onCelularSalvo?: () => void }) {
  const [tentativa, setTentativa] = useState(0);
  const [estado, setEstado] = useState<{ aberto?: Aberto; erro?: boolean }>({});
  useEffect(() => {
    let ativo = true;
    abrirComprovante(entregaId, empresa).then(aberto => { if (ativo) setEstado({ aberto }); })
      .catch(e => { console.warn('[ReceiptDialog] Falha ao abrir o comprovante:', e); if (ativo) setEstado({ erro: true }); });
    return () => { ativo = false; };
  }, [entregaId, empresa, tentativa]);
  const { aberto, erro } = estado;
  return (
    <Dialog largo titulo="Comprovante" onFechar={onFechar}>
      {erro && <div role="alert" className="flex flex-col items-start gap-3"><p className="font-semibold text-red-800">Não foi possível abrir este comprovante. Verifique a conexão.</p><button type="button" onClick={() => { setEstado({}); setTentativa(t => t + 1); }} className={BOTAO_CLARO}>Tentar novamente</button></div>}
      {!aberto && !erro && <p role="status" className="py-6 text-[#55657C]">Carregando o comprovante...</p>}
      {aberto && <>
        {aberto.imagensComFalha && <p role="alert" className="rounded-xl bg-amber-50 px-4 py-3 text-[14.5px] font-semibold text-amber-900">Uma das imagens deste comprovante não pôde ser carregada. Feche e abra novamente.</p>}
        <ReceiptActions comprovante={aberto.comprovante} dados={aberto.dados} semImagens={aberto.imagensComFalha} onCelularSalvo={onCelularSalvo} />
        <ReceiptContent dados={aberto.dados} distancia={distanciaDoEndereco(aberto)} />
      </>}
    </Dialog>
  );
}
