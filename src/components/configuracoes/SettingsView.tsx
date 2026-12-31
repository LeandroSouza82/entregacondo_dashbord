import { FileCleanupPanel } from '../../features/vehicle-documents/components/FileCleanupPanel';
import { useCompanyIdentity } from '../../lib/companyIdentity';
import { sairDaConta, useUserProfile } from '../../lib/userProfile';
import { CompanySubscriptionNotice } from '../CompanySubscriptionNotice';
import { BOTAO_CLARO } from '../routing/nova-rota/estilos';
import { CompanyNameCard } from './CompanyNameCard';
import { ProblemMessageCard } from './ProblemMessageCard';
import { InfoCard } from './SettingsCard';
import { StartPointCard } from './StartPointCard';

export function SettingsView() {
  const { id, name } = useCompanyIdentity();
  const perfil = useUserProfile();
  return (
    <div className="flex flex-col gap-5 text-navy-800">
      <header>
        <h1 className="text-[28px] font-extrabold tracking-tight">Configurações</h1>
        <p className="mt-1 text-[15px] text-[#55657C]">As configurações valem para todas as rotas.</p>
      </header>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <CompanyNameCard />
        <StartPointCard empresaId={id} />
        <ProblemMessageCard empresaId={id} empresa={name} />
        <div className="flex flex-col gap-5">
          <CompanySubscriptionNotice emCartao />
          <InfoCard titulo="Sua conta" texto={`Você está conectado como ${perfil.nome}${perfil.email ? ` (${perfil.email})` : ''}.`}>
            <button type="button" onClick={() => void sairDaConta()} className={`${BOTAO_CLARO} self-start`}>Sair da conta</button>
          </InfoCard>
          <FileCleanupPanel />
        </div>
      </div>
    </div>
  );
}
