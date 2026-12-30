import { useCompanyIdentity } from '../../lib/companyIdentity';
import { useVehicleReviewNotifications } from '../../features/vehicles/hooks/useVehicleReviewNotifications';

/** Aviso de veículos esperando análise, mostrado no item Motoristas do menu. */
export function useDriverBadge() {
  const company = useCompanyIdentity();
  const notice = useVehicleReviewNotifications(company.id);
  if (notice.unavailable) return { text: '!', label: 'não foi possível conferir os veículos pendentes' };
  return notice.count > 0 ? { text: String(notice.count), label: `${notice.count} veículos para analisar` } : null;
}

export type DriverBadge = ReturnType<typeof useDriverBadge>;
