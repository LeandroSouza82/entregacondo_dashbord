-- Usuários logados não precisam perguntar se OUTRA pessoa é admin de uma empresa.
-- A versão de 1 parâmetro (sempre auth.uid()) continua liberada.
-- Aplicada em produção em 06/12/2026 (versão remota 20261206153331).
revoke execute on function public.fn_usuario_e_admin_empresa(uuid, uuid) from authenticated, anon, public;
