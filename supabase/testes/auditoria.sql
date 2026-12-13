\echo '== 1) Tabelas do schema public SEM row level security'
select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and not c.relrowsecurity order by 1;
\echo '== 2) Tabelas com política de escrita permissiva (using true / with check true) ou sem condição'
select schemaname||'.'||tablename as tabela, policyname, cmd, qual, with_check from pg_policies where schemaname='public' and (qual is null or qual in ('true','(true)') or with_check in ('true','(true)')) and cmd <> 'SELECT';
\echo '== 3) Políticas SELECT liberadas a qualquer um (using true)'
select tablename, policyname, roles from pg_policies where schemaname='public' and cmd='SELECT' and qual in ('true','(true)');
\echo '== 4) Funções SECURITY DEFINER sem search_path fixo'
select p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prosecdef and not exists (select 1 from unnest(coalesce(p.proconfig,'{}')) c where c like 'search_path=%') order by 1;
\echo '== 5) Funções SECURITY DEFINER executáveis por ANON'
select p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prosecdef and has_function_privilege('anon',p.oid,'execute') order by 1;
\echo '== 6) Funções SECURITY DEFINER executáveis por AUTHENTICATED (superfície de ataque)'
select p.proname, pg_get_function_identity_arguments(p.oid) as args from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prosecdef and has_function_privilege('authenticated',p.oid,'execute') order by 1;
\echo '== 7) Privilégios de tabela dados a ANON'
select table_name, string_agg(privilege_type, ',') from information_schema.role_table_grants where table_schema='public' and grantee='anon' group by 1 order by 1;
\echo '== 8) Tabelas onde authenticated pode INSERT/UPDATE/DELETE direto (precisa de política restritiva)'
select table_name, string_agg(privilege_type, ',' order by privilege_type) from information_schema.role_table_grants where table_schema='public' and grantee='authenticated' and privilege_type in ('INSERT','UPDATE','DELETE') group by 1 order by 1;
\echo '== 9) Views sem security_invoker (podem contornar RLS)'
select c.relname, c.reloptions from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='v';
\echo '== 10) Funções NÃO definer que recebem id de usuário (IDOR em potencial)'
select p.proname, pg_get_function_identity_arguments(p.oid) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and not p.prosecdef and p.prokind='f' and pg_get_function_identity_arguments(p.oid) ~* '(aluno|user|usuario|profile|perfil)' order by 1;
