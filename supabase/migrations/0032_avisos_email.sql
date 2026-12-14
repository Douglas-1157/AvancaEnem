-- 0032 · Aviso por e-mail ao aluno que parou de estudar.
-- Vem DESLIGADO: a gestão liga em Gestão → página inicial → "Avisos por e-mail".
-- Regras de cuidado (alunos são menores de idade):
--   * o aluno pode desligar na própria conta (profiles.avisos_email);
--   * no máximo 1 aviso por aluno a cada N dias (padrão 7);
--   * para de avisar depois de 3 avisos sem nenhum estudo no meio;
--   * o e-mail não traz notas nem dados de desempenho, só um convite curto.
-- Seguro de rodar mais de uma vez.

alter table profiles add column if not exists avisos_email boolean not null default true;

-- Configuração da escola: uma única linha.
create table if not exists config_avisos (
  id boolean primary key default true check (id),
  ativo boolean not null default false,
  dias_sem_estudar smallint not null default 7 check (dias_sem_estudar between 3 and 30),
  intervalo_dias smallint not null default 7 check (intervalo_dias between 3 and 60),
  atualizado_em timestamptz not null default now()
);
insert into config_avisos (id) values (true) on conflict do nothing;
alter table config_avisos enable row level security;
drop policy if exists config_avisos_ler on config_avisos;
create policy config_avisos_ler on config_avisos for select to authenticated using (eh_gestao());
revoke all on config_avisos from anon;
revoke insert, update, delete on config_avisos from authenticated;

-- Registro de cada aviso enviado (serve para limitar a frequência e para a gestão conferir).
create table if not exists avisos_enviados (
  id bigint generated always as identity primary key,
  aluno_id uuid not null references profiles(id) on delete cascade,
  enviado_em timestamptz not null default now(),
  dias_sem_estudar smallint
);
create index if not exists avisos_enviados_aluno_idx on avisos_enviados (aluno_id, enviado_em desc);
alter table avisos_enviados enable row level security;
drop policy if exists avisos_enviados_ler on avisos_enviados;
create policy avisos_enviados_ler on avisos_enviados for select to authenticated using (eh_gestao());
revoke all on avisos_enviados from anon;
revoke insert, update, delete on avisos_enviados from authenticated;

-- Gestão liga/desliga e ajusta os prazos.
create or replace function salvar_config_avisos(p_ativo boolean, p_dias integer, p_intervalo integer) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not eh_gestao() then raise exception 'Sem permissão.'; end if;
  if p_dias is null or p_dias < 3 or p_dias > 30 then raise exception 'Dias sem estudar deve ficar entre 3 e 30.'; end if;
  if p_intervalo is null or p_intervalo < 3 or p_intervalo > 60 then raise exception 'O intervalo entre avisos deve ficar entre 3 e 60 dias.'; end if;
  update config_avisos set ativo = coalesce(p_ativo, false), dias_sem_estudar = p_dias, intervalo_dias = p_intervalo, atualizado_em = now() where id;
  insert into auditoria (ator, ator_nome, acao, alvo, detalhe)
  values (auth.uid(), (select nome from profiles where id = auth.uid()), 'Avisos por e-mail', case when p_ativo then 'ligado' else 'desligado' end,
          left('Aviso após ' || p_dias || ' dias sem estudar; no máximo 1 a cada ' || p_intervalo || ' dias.', 500));
end $$;
revoke all on function salvar_config_avisos(boolean, integer, integer) from public, anon;
grant execute on function salvar_config_avisos(boolean, integer, integer) to authenticated;

-- O próprio aluno (ou qualquer pessoa) liga/desliga o recebimento na própria conta.
create or replace function definir_avisos_email(p_receber boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or p_receber is null then return; end if;
  update profiles set avisos_email = p_receber where id = auth.uid();
end $$;
revoke all on function definir_avisos_email(boolean) from public, anon;
grant execute on function definir_avisos_email(boolean) to authenticated;

-- Quem deve receber aviso agora. Só o servidor (service_role) executa; ninguém logado chama.
create or replace function alunos_para_aviso(p_dias integer, p_intervalo integer, p_limite integer default 100)
returns table (id uuid, nome text, dias integer)
language sql stable security definer set search_path = public as $$
  with base as (
    select p.id, p.nome, p.created_at,
           (select max(s.feito_em) from sessoes_estudo s where s.aluno_id = p.id) as ultimo
      from profiles p
     where p.papel = 'aluno' and p.status = 'ativo' and p.avisos_email
  )
  select b.id, b.nome,
         floor(extract(epoch from now() - coalesce(b.ultimo, b.created_at)) / 86400)::int as dias
    from base b
   where coalesce(b.ultimo, b.created_at) < now() - make_interval(days => p_dias)
     -- nada de aviso se já mandamos um recentemente
     and not exists (select 1 from avisos_enviados a where a.aluno_id = b.id and a.enviado_em > now() - make_interval(days => p_intervalo))
     -- desiste depois de 3 avisos sem nenhum estudo no meio
     and (select count(*) from avisos_enviados a where a.aluno_id = b.id and a.enviado_em > coalesce(b.ultimo, '-infinity'::timestamptz)) < 3
   order by dias desc, b.id
   limit greatest(1, least(coalesce(p_limite, 100), 200));
$$;
revoke all on function alunos_para_aviso(integer, integer, integer) from public, anon, authenticated;
grant execute on function alunos_para_aviso(integer, integer, integer) to service_role;
