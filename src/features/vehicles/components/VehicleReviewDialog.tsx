import type { SolicitacaoAcessoItem } from '../../access-approvals/types/accessApproval';
import { obterSolicitacoesAcesso } from '../../access-approvals/services/obterSolicitacoesAcesso';
import { aprovarVeiculoMotorista } from '../services/analisarVeiculoMotorista';
import { recusarVeiculoMotorista } from '../services/recusarVeiculoMotorista';
import { notifyVehicleReviewChanged } from '../hooks/useVehicleReviewNotifications';
import { ModalAnalisarVeiculo } from './ModalAnalisarVeiculo';

export function VehicleReviewDialog({ item, onClose, onReviewed }: {
  item: SolicitacaoAcessoItem;
  onClose: () => void;
  onReviewed: (message: string) => void;
}) {
  return <ModalAnalisarVeiculo solicitacao={item} onFechar={onClose}
    onAtualizar={async () => {
      const data = await obterSolicitacoesAcesso();
      const current = data.solicitacoes.find(row => row.user_id === item.user_id && row.empresa_id === item.empresa_id && row.veiculo_declarado?.id === item.veiculo_declarado?.id);
      if (!current) throw new Error('O cadastro não está mais disponível. Atualize a lista.');
      return current;
    }}
    onConfirmar={async (current, recusa) => {
      const vehicle = current.veiculo_declarado;
      if (!vehicle) throw new Error('Veículo não encontrado. Atualize os dados.');
      const response = recusa ? await recusarVeiculoMotorista(vehicle.id, vehicle.revisao, recusa.itens, recusa.observacao) : await aprovarVeiculoMotorista(vehicle.id, vehicle.revisao);
      // Only a server-confirmed decision dismisses the request and refreshes the badge.
      notifyVehicleReviewChanged();
      onReviewed(response.mensagem);
    }} />;
}
