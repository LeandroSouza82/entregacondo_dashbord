# Correção da aprovação de veículo — revisão local (24/10/2026)

Branch nos dois projetos: `codex/fix-aprovacao-veiculo`.

## Causas confirmadas

1. Editar o veículo coloca sua análise em `pendente` e avança a revisão. Isso é a regra de segurança existente; o vínculo aprovado do motorista deve permanecer aprovado. O bloqueio operacional enquanto o veículo aguarda análise foi preservado.
2. O dashboard apresentava ações conforme o status da solicitação de vínculo. Para um motorista já aprovado faltava uma ação independente de análise de veículo. A consulta também só montava linhas a partir de solicitações antigas e ignorava erros de leitura de veículos/documentos.
3. A tela Flutter “Meu cadastro” usava apenas o booleano de envio para mostrar “Aguardando aprovação”, mesmo após decisão do gestor.
4. A volta do cadastro precisava invalidar uma consulta de acesso anterior; agora usa a fila existente com atualização fresca.

## O que mudou

Dashboard:
- “Analisar veículo” independente de aprovar/suspender o vínculo.
- Filtro e indicador de veículos pendentes; a fila inicial inclui veículos pendentes de motoristas já aprovados.
- Situação do vínculo obtida do registro de membro, com associação por empresa e usuário.
- Motorista com vínculo, mas sem solicitação antiga, também aparece para análise do veículo.
- Modal com dados da revisão, quatro fotos, CRLV, aprovação e rejeição com motivo. Reutiliza o visualizador seguro existente.
- Reutilização da RPC `analisar_veiculo_motorista`, passando a revisão esperada. Revisão antiga bloqueia nova decisão até atualizar os dados.
- Erros de consulta, permissão e decisão aparecem sem sucesso falso.
- Suspensão/reativação utilizam o identificador do membro quando disponível.

App:
- Novo `vehicle_review_status.dart`: estado confirmado do vínculo/veículo e cache separado por usuário, apenas para exibição.
- `vehicle_submission.dart`: consulta real de acesso e do veículo, com filtro de empresa/usuário, limites de tempo e detecção de mudança durante a leitura.
- `vehicle_registration_complete.dart`: distingue envio local pendente, análise pendente, aprovado, rejeitado com motivo e situação não verificada. Suspensão e outros impedimentos não são apresentados como acesso liberado.
- Sem conexão, identifica a informação como última confirmação e mostra seu horário. Erro de autorização/consulta não vira aprovação nem pendência inventada.
- Atualização manual, consulta periódica de 12 segundos na tela e atualização ao retornar ao primeiro plano. Listeners, fila e timer são encerrados ao sair.
- `vehicle_profile.dart`: informa atualização de cadastro sem depender do booleano antigo de envio.
- `access_home.dart` e callback de cadastro em `driver_route_screen.dart`: reaproveitam a atualização existente ao retornar.

## Validação executada

- Flutter: 13 testes focados passaram, incluindo os novos casos de estado/atualização e os testes existentes de envio interrompido e conclusão local.
- Flutter: suíte completa com **189 testes passou**.
- Flutter analyze: **sem problemas**.
- Build APK release: **concluído**, sem instalação no celular.
- Dashboard: `npm run build` concluído.
- Chrome local: fluxo real dos componentes e serviços React com respostas simuladas passou. Inclui consulta com falha, vínculo aprovado com veículo pendente, vínculo sem solicitação antiga, documentos, revisão antiga, atualização, aprovação, rejeição, falha de rede e permissão.
- PostgreSQL temporário: instalação nova e atualização por migrações passaram, com nova regressão de edição para Crosser, vínculo preservado, operação bloqueada/liberada, rejeição, revisão antiga, RLS de outra empresa e preservação de fotos, CRLV e rota. Suítes anteriores também passaram.
- Oxlint: sem erros; dois avisos dos efeitos de carregamento existentes nos componentes de aprovação.
- Build Android manteve avisos de compatibilidade futura do plugin Firebase/Kotlin e versões de ferramentas Android; o APK foi gerado.

Não foi feito teste manual no aparelho físico nesta correção. Não foi feita análise/aprovação de veículo real pelo agente.

## Banco e preservação

Nenhuma alteração de função, regra, migração de negócio, RLS ou banco de produção foi necessária para corrigir o veículo. O SQL novo é somente uma regressão local em `supabase/tests/vehicle_review_tests.sql`.

Sem commit, push, merge, publicação ou instalação nesta etapa. As alterações anteriores do aplicativo foram preservadas. O registro inicial de hashes e a conferência final estão em `C:/Src/NewV10/vehicle-approval-20261024`. Duas imagens antigas regeneradas pelos testes foram preservadas a partir dos bytes originais, depois de conferir seu hash inicial; as imagens regeneradas ficaram guardadas na pasta de revisão.

## Como testar com a Crosser

1. Abra o dashboard desta branch local com `npm run dev`, usando a conta de gestor da empresa. O site publicado ainda não recebeu esta correção.
2. Em Aprovação e Vínculo de Motoristas, use “Veículos pendentes” e localize o motorista. O vínculo deve continuar aprovado, com o veículo pendente de análise.
3. Clique em “Analisar veículo”. Confira Yamaha/Crosser, placa, revisão, fotos e CRLV. Se precisar corrigir fotos/documentos, rejeite com o motivo para o motorista reenviar.
4. Para aprovar, clique em “Aprovar veículo”. Se houver mudança durante a conferência, use “Atualizar dados”, confira a nova revisão e decida novamente.
5. Instale o APK de revisão quando quiser testar a interface corrigida. No celular, abra “Meu cadastro” e use “Atualizar situação”, ou volte ao primeiro plano. Ao retornar ao início, o acesso será consultado novamente. Veículo aprovado não contorna vínculo suspenso, documentação incompleta ou outros impedimentos do backend.
6. Para testar rejeição, informe um motivo no modal e confirme que ele aparece no app, mantendo o bloqueio operacional.

## Pendência separada: Mercado Pago

A etapa anterior configurou credenciais e webhook em modo de teste; a simulação oficial respondeu HTTP 200. A validação completa do checkout não foi concluída, nem foram ativadas cobranças reais. A execução do teste foi interrompida antes pelo mecanismo automático de aprovação por limite de uso.

A identidade técnica temporária autorizada no teste anterior (`d5b307d2-ac78-4285-b87d-1101b64f4c4a`) ainda existe, sem vínculo empresarial. Duas tentativas de sua limpeza não foram concluídas pelo conector, que retornou estado de requisição inválido/expirado. A consulta posterior confirmou que a identidade continua presente. Sua remoção e a conclusão do checkout precisam ser retomadas separadamente; nenhuma aprovação de veículo depende disso. Não foram criados pedidos, rotas ou cobranças por essa identidade.

---
# Validação de instalação e retomada do Mercado Pago — 24/10/2026

## Aplicativo

A primeira instalação release apresentou somente o fundo azul. O log do processo confirmou `NoSuchMethodError` em `SharedPreferencesApiRegistrar.getAll`, antes da primeira tela Flutter. O lockfile usa `shared_preferences_android 2.5.1`; R8 renomeava `kotlin.coroutines.Continuation` e outros tipos utilizados por JNI. Esse problema não ocorre nos testes Flutter com preferências simuladas.

Correção pontual em `apps/mobile/android/app/build.gradle.kts` e novo `proguard-rules.pro`: as seis regras oficiais preservam somente os tipos Kotlin usados pelo JNI, mantendo a otimização release ativa. Sem atualização de dependências, alteração de sessão, limpeza de dados ou mudança de regras de aprovação. Referência: https://github.com/flutter/packages/pull/13311.

Build release 0.1.30 (32) concluído. O mapping confirmou `kotlin.coroutines.Continuation -> kotlin.coroutines.Continuation`, antes renomeada para `x8`. APK instalado pelo cabo com `adb install -r`. Abertura inicial e nova abertura após `am force-stop` verificadas por captura de tela; a sessão existente permaneceu conectada. Nenhuma exceção Flutter foi observada nos logs dos dois novos processos.

Tela exibida: empresa Essenza Condomínios, vínculo aprovado e veículo aguardando análise. Isso é uma pendência real de aprovação, não o travamento corrigido. Nenhum veículo real foi aprovado pelo agente. A correção do dashboard permanece local.

APK: `C:/Src/NewV10/vehicle-approval-20261024/EntregaCondo-0.1.30-32.apk`

SHA256: `08B9B49722D24446CD314B0F27BDFDFC4A334CDBB7906A41B703A529C20A915E`.

Evidências: `phone-startup.png`, `release-startup-error.log`, `phone-startup-fixed.png`, `phone-reopen-fixed.png`. O APK anterior `EntregaCondo-revisao-veiculo.apk` é o build que falhou e não deve ser reinstalado.

Sem commit, push, merge ou publicação. Preservadas as alterações locais anteriores e a versão no pubspec; a versão 0.1.30 (32) foi definida por argumentos do build.

## Mercado Pago

Retomado o teste autorizado usando a identidade técnica temporária já existente, sem acessar empresas reais. Confirmados por HTTP com sessão Auth real:

- Criação idempotente da empresa fictícia com 30 dias de teste e visibilidade somente da própria empresa.
- Expiração simulada apenas na assinatura fictícia.
- Proteção de ambiente: credenciais test recusaram checkout de assinatura production com HTTP 503.
- Assinatura fictícia alterada para test; checkout retornou HTTP 400 genérico. Não houve vínculo de assinatura com o provedor, link de pagamento ou pagamento registrado. A causa específica da recusa do provedor não foi confirmada.

Não foi alterada nem publicada função de pagamento nesta rodada. O controle do navegador foi interrompido por não conseguir determinar a URL atual com segurança; nenhuma ação no painel foi executada após a interrupção. Próximo passo: conferir a conta compradora de teste e a recusa na configuração do Mercado Pago, sem habilitar cobranças reais.

Limpeza autorizada concluída e verificada: removidas a identidade técnica `d5b307d2-ac78-4285-b87d-1101b64f4c4a`, suas sessões e a empresa fictícia `d18bb299-5397-4b6f-9061-abd631565206`, com guardas que impediam remover dados operacionais. Credencial efêmera local excluída. Após a limpeza: 2 empresas, 39 entregas, zero assinaturas comerciais, zero pagamentos — mesmos totais observados antes desta rodada. A pendência antiga de limpeza está resolvida; checkout completo e pagamento simulado permanecem pendentes.

