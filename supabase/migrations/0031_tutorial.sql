-- 0031 · Tutorial de primeiro acesso: guarda qual versão do tutorial cada pessoa já viu.
-- Seguro de rodar mais de uma vez.
alter table profiles add column if not exists tutorial_versao smallint not null default 0;

-- A própria pessoa marca que viu o tutorial (só mexe na própria linha; só sobe, nunca desce).
create or replace function marcar_tutorial(p_versao smallint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  if p_versao is null or p_versao < 1 or p_versao > 100 then return; end if;
  update profiles set tutorial_versao = p_versao where id = auth.uid() and tutorial_versao < p_versao;
end $$;
revoke all on function marcar_tutorial(smallint) from public, anon;
grant execute on function marcar_tutorial(smallint) to authenticated;
