-- 0030 · Endurecimento de segurança (defesa em profundidade). Seguro de rodar mais de uma vez.
-- 1) Tira privilégios que ninguém precisa (o RLS não cobre TRUNCATE/REFERENCES/TRIGGER).
-- 2) Visitante (anon) não escreve em nenhuma tabela; só lê a lista de turmas (cadastro).
-- 3) Limita links de itens a http(s) e o tamanho de nomes (contra dados forjados via API).
do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('revoke truncate, references, trigger on public.%I from anon, authenticated', t.tablename);
    execute format('revoke all on public.%I from anon', t.tablename);
  end loop;
end $$;
grant select on public.turmas to anon;

alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke truncate, references, trigger on tables from authenticated;

alter table itens drop constraint if exists itens_url_http;
alter table itens add constraint itens_url_http check (url is null or url ~* '^https?://') not valid;

-- Cadastro: nome e matrícula com tamanho máximo, mesmo que o corpo da requisição seja forjado.
create or replace function criar_perfil() returns trigger language plpgsql security definer set search_path = public as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb); tid uuid;
begin
  begin tid := nullif(m->>'turma_id','')::uuid; exception when others then tid := null; end;
  if tid is not null and not exists (select 1 from turmas where id = tid) then tid := null; end if;
  insert into profiles (id, nome, matricula, turma_id)
  values (new.id, left(coalesce(nullif(trim(m->>'nome'),''), split_part(new.email,'@',1)), 120), left(nullif(trim(m->>'matricula'),''), 40), tid)
  on conflict (id) do nothing;
  return new;
end $$;
