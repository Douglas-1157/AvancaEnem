-- Conserto: cria as duas funções de escopo do professor (vinham na migração 0008).
-- Seguro rodar mais de uma vez. Rode ANTES da 0026. Não mexe em nenhuma política.
create or replace function pode_ver_aluno(p_aluno uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when p_aluno = auth.uid() then true
    when papel_atual() = 'gestao' then true
    when papel_atual() = 'professor' then
      exists (select 1 from profiles a join professor_turmas pt on pt.turma_id = a.turma_id
              where a.id = p_aluno and pt.professor_id = auth.uid())
    else false end
$$;
grant execute on function pode_ver_aluno(uuid) to authenticated;

create or replace function pode_turma(p_turma uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when papel_atual() = 'gestao' then true
    when papel_atual() = 'professor' then
      exists (select 1 from professor_turmas where professor_id = auth.uid() and turma_id = p_turma)
    else false end
$$;
grant execute on function pode_turma(uuid) to authenticated;
