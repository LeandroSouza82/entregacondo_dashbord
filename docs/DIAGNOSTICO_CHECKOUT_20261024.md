# Diagnóstico do checkout Mercado Pago — 24/10/2026

## Causa confirmada

O vendedor configurado no servidor é uma conta de teste. O teste HTTP usava uma identidade técnica com e-mail fictício `@example.test`, sem uma conta compradora de teste correspondente no Mercado Pago. A nova tentativa registrou `status: 400`, `reason: test_account_mismatch`. A categoria corresponde à recusa do provedor por misturar usuários reais e de teste.

Autenticação Auth, confirmação de e-mail, isolamento de empresa e RPC de reserva passaram por HTTP real. Reserva retornou preço 149,90, UUID válido e ambiente test. Não foi criado link nem registrado pagamento. A correção necessária para prosseguir é usar o e-mail exato de um comprador de teste Mercado Pago, distinto do vendedor, na identidade técnica da simulação. Não se deve sobrescrever e-mails de clientes reais ou liberar credenciais de teste para empresas reais.

## Código e publicação

- `supabase/functions/_shared/subscriptionBilling.ts`: callback opcional para diagnóstico com status HTTP e categorias fixas; erros, corpos de resposta, credenciais, JWT, dados de pedido e e-mails não são registrados. Respostas públicas e regras de autorização/valor/ambiente preservadas.
- `supabase/functions/_shared/subscriptionBillingAdapter.ts`: encaminha apenas o diagnóstico seguro ao log do servidor.
- `scripts/test_billing_diagnostics.mjs`: 11 testes de sigilo, erro do provedor/rede, resposta inválida/grande, falha no logger e sucesso sem log de erro.

A publicação foi inicialmente recusada pela revisão automática por exigir autorização específica para substituir função ativa. O usuário autorizou explicitamente a publicação do diagnóstico. Publicada `assinatura-checkout` versão 2, ACTIVE. Webhook não foi republicado, segredos não foram alterados, cobranças reais não foram habilitadas. JWT segue validado dentro da função por Auth e pela RPC com escopo empresarial.

Validação: 11 novos testes passaram; regressões existentes de checkout/webhook passaram; type-check dos handlers/adaptador passou; diff sem erros de whitespace. A execução remota do checkout confirmou a categoria de erro às 22:17:20 UTC (19:17:20 de Brasília). O diagnóstico não equivale à aprovação de um pagamento.

O controle do Chrome foi interrompido por não conseguir verificar a URL da página. Não foram emitidos novos comandos de interface após a interrupção, nem usada alternativa para contornar esse bloqueio. Solicitado ao usuário apenas o e-mail da conta compradora de teste; não senhas, códigos ou chaves.

Sem commit, push, merge ou publicação do dashboard. Trabalhos locais de aprovação de veículo preservados. Snapshot da função anterior em `checkout-before-diagnostics-deployment.json` nesta pasta; não contém segredos.

Limpeza ao encerrar esta rodada: identidade técnica, sessões e empresa fictícia removidas e ausência confirmada por consulta. Zero checkouts e zero pagamentos. Credencial efêmera local excluída. Nenhuma empresa real teve sua assinatura alterada.

## Resultado da tentativa autorizada — 24/10/2026

O usuário autorizou expressamente a criação de um único comprador de teste pela API e o encerramento da função temporária. Publicada `mp-criar-comprador-teste` versão 1, com chave efêmera e prazo de 30 minutos, restrita ao vendedor de teste fixo e modo test.

Uma única tentativa controlada foi executada: a leitura do vendedor passou, mas POST `/users/test` foi negado pelo Mercado Pago com HTTP 403. Retorno seguro: `PROVIDER_DENIED`, etapa `create_test_user`, `testBuyerCreated:false`. Não houve repetição, criação de nova conta ou pagamento. O bloqueio de permissão foi respeitado.

Em seguida a função foi substituída, conforme autorizado, por resposta fixa HTTP 410 com `verify_jwt=true`, sem segredos ou chamadas externas (versão 2). Fonte remota consultada e encerramento confirmado. Chave efêmera local removida. Os registros das duas funções temporárias permanecem no Supabase, porém sem operação de consulta/criação. A exclusão via CLI havia sido negada pelo controle de permissões; não foi tentada novamente.

O checkout existente permanece na versão 2 e webhook na versão 1; não foram alterados nesta tentativa. Consulta ao banco confirmou 2 empresas, zero checkouts e zero pagamentos. Ainda não foi validada a geração real do link de assinatura com comprador compatível. O avanço depende do e-mail exato do comprador existente ou de credenciais/conexão autorizadas pelo titular para gerenciar usuários de teste. Nenhuma credencial de produção foi solicitada nem habilitada para cobrança.

## Comprador confirmado e checkout gerado — teste em andamento

O usuário entrou manualmente no Buyer Test User e forneceu imagem do perfil com o e-mail completo `test_user_6832385984740570449@testuser.com`. Esse valor foi lido da tela, sem inferência a partir do User ID e sem uso da senha Mercado Pago.

Criada identidade técnica Supabase isolada `d14d86d6-2add-4f01-992e-15b774f4bda5`, com senha efêmera independente e sem envio de e-mail. Empresa fictícia `f98c2da8-41dc-4c07-b25d-2c91af9c15de`, nome `Validação técnica temporária — Mercado Pago`. Cadastro HTTP confirmou 30 dias e visibilidade somente da própria empresa. Somente essa assinatura teve seu teste expirado e ambiente fixado em test para validar o checkout.

A função existente `assinatura-checkout` retornou HTTP 200, gerando o checkout `c7fdcd8e-6db6-46a4-94c2-f8472216dc0c`, preapproval de teste `098097c163fe4311a8f9499164f93630`. Uma segunda chamada retornou exatamente o mesmo link; consulta confirmou um único checkout e zero pagamentos.

Link de teste: https://www.mercadopago.com.br/subscriptions/checkout?preapproval_id=098097c163fe4311a8f9499164f93630&activation=true

A confirmação pelo checkout e a reconciliação do pagamento simulado pelo webhook ainda não foram executadas. A identidade/empresa fictícias continuam temporariamente presentes para permitir concluir esse teste; remover suas sessões, empresa e identidade após a validação, com guardas pelos IDs acima e pelo e-mail exato. Não apagar a conta compradora do Mercado Pago. Credencial efêmera Supabase em `C:/Src/NewV10/trial-20261023/ephemeral-confirmed-buyer.json`, fora do Git, deve ser excluída ao encerrar o teste. Cada smoke test encerrou sua sessão Auth local.

Nenhuma cobrança foi realizada e credenciais de produção não foram habilitadas. Não houve nova publicação de função, alteração do aplicativo, commit, push ou merge nesta etapa.
