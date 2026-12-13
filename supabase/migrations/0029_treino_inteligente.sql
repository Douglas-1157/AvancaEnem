-- Treino inteligente: monta um treino curto com as competências em que o aluno mais erra (e com o que ele errou e ainda não acertou).
-- Resposta na hora (o gabarito de cada questão só aparece DEPOIS que o aluno marca), sem nota oficial e sem mexer em simulados.
-- Só entram questões que o aluno já pode ver: as de simulados que ele já entregou oficialmente e as do banco que não estão em nenhum
-- simulado. Nunca uma questão de simulado que ele ainda não fez. Rode no SQL Editor do Supabase, um bloco só. Seguro rodar mais de uma vez.

create table if not exists treino_sessoes (
  id uuid primary key default gen_random_uuid(),
  aluno_id uuid not null references profiles(id) on delete cascade,
  criada_em timestamptz not null default now(),
  finalizada_em timestamptz,
  total int not null default 0 check (total between 0 and 20),
  acertos int check (acertos is null or acertos >= 0)
);
create index if not exists treino_sessoes_aluno on treino_sessoes (aluno_id, criada_em desc);

create table if not exists treino_respostas (
  sessao_id uuid not null references treino_sessoes(id) on delete cascade,
  questao_id uuid not null references questoes(id) on delete cascade,
  ordem int not null,
  marcada smallint check (marcada between 0 and 5),
  correta boolean,
  respondida_em timestamptz,
  primary key (sessao_id, questao_id)
);
create index if not exists treino_respostas_questao on treino_respostas (questao_id);

alter table treino_sessoes enable row level security;
alter table treino_respostas enable row level security;
revoke all on table treino_sessoes, treino_respostas from anon;
revoke insert, update, delete on table treino_sessoes, treino_respostas from authenticated;
grant select on table treino_sessoes, treino_respostas to authenticated;

-- Só leitura: o aluno vê o próprio histórico; professor, dos alunos das suas turmas; gestão, todos. Escrita só pelas funções abaixo.
drop policy if exists treino_sessoes_ver on treino_sessoes;
create policy treino_sessoes_ver on treino_sessoes for select
  using (aluno_id = (select auth.uid()) or ((select eh_equipe()) and pode_ver_aluno(aluno_id)));
drop policy if exists treino_respostas_ver on treino_respostas;
create policy treino_respostas_ver on treino_respostas for select
  using (exists (select 1 from treino_sessoes s where s.id = sessao_id
                 and (s.aluno_id = (select auth.uid()) or ((select eh_equipe()) and pode_ver_aluno(s.aluno_id)))));

-- Interna: escolhe as questões. Mais peso para competências fracas; errada e ainda não acertada vale mais; nunca vista vale um pouco mais;
-- acertada nos últimos 3 dias não volta. No máximo ~40% do treino na mesma competência (se faltar questão, completa com o que tiver).
create or replace function treino_escolher(p_aluno uuid, p_qtd int) returns table (questao_id uuid, competencia_id uuid, nota numeric)
language sql stable security definer set search_path = public as $$
  with oficiais as (
    select simulado_id from tentativas where aluno_id = p_aluno and not treino and finalizada_em is not null
  ),
  liberadas as (
    select q.id, q.competencia_id from questoes q
     where not exists (select 1 from simulado_questoes sq where sq.questao_id = q.id)
        or exists (select 1 from simulado_questoes sq join oficiais o on o.simulado_id = sq.simulado_id where sq.questao_id = q.id)
  ),
  hist as (
    select q.id as questao_id, (r.marcada is not distinct from q.correta) as acertou, t.finalizada_em as quando
      from tentativas t
      join simulado_questoes sq on sq.simulado_id = t.simulado_id
      join questoes q on q.id = sq.questao_id
      left join respostas r on r.tentativa_id = t.id and r.questao_id = q.id
     where t.aluno_id = p_aluno and t.finalizada_em is not null and q.created_at <= t.finalizada_em
       and (not t.treino or exists (select 1 from respostas x where x.tentativa_id = t.id))
    union all
    select tr.questao_id, tr.correta, tr.respondida_em
      from treino_respostas tr join treino_sessoes ts on ts.id = tr.sessao_id
     where ts.aluno_id = p_aluno and tr.respondida_em is not null
  ),
  ult as (select distinct on (h.questao_id) h.questao_id, h.acertou, h.quando from hist h order by h.questao_id, h.quando desc),
  comp as (
    select q.competencia_id, count(*)::numeric as n, count(*) filter (where u.acertou)::numeric as a
      from ult u join questoes q on q.id = u.questao_id group by q.competencia_id
  ),
  cand as (
    select l.id as questao_id, l.competencia_id,
           (0.15 + 1 - (coalesce(c.a, 0) + 1) / (coalesce(c.n, 0) + 2))
           * case when u.questao_id is null then 1.5
                  when not u.acertou then 3
                  when u.quando < now() - interval '14 days' then 0.8
                  else 0.3 end
           * (0.6 + random() * 0.8) as nota
      from liberadas l
      left join ult u on u.questao_id = l.id
      left join comp c on c.competencia_id is not distinct from l.competencia_id
     where not coalesce(u.acertou and u.quando > now() - interval '3 days', false)
  ),
  rk as (
    select cand.*, row_number() over (partition by cand.competencia_id order by cand.nota desc) as pos from cand
  )
  select rk.questao_id, rk.competencia_id, rk.nota from rk
   order by (rk.pos > greatest(3, ceil(p_qtd * 0.4))), rk.nota desc
   limit p_qtd
$$;
revoke all on function treino_escolher(uuid, int) from public, anon, authenticated;

-- Monta o JSON da sessão (sem gabarito, exceto das já respondidas).
create or replace function treino_json(p_sessao uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'sessao', s.id, 'total', s.total,
    'respondidas', (select count(*) from treino_respostas r where r.sessao_id = s.id and r.respondida_em is not null),
    'foco', coalesce((select jsonb_agg(jsonb_build_object('nome', f.nome, 'qtd', f.qtd) order by f.qtd desc, f.nome)
                        from (select coalesce(c.nome, 'Geral') as nome, count(*) as qtd
                                from treino_respostas r join questoes q on q.id = r.questao_id
                                left join competencias c on c.id = q.competencia_id
                               where r.sessao_id = s.id group by 1 order by 2 desc, 1 limit 3) f), '[]'::jsonb),
    'questoes', coalesce((select jsonb_agg(jsonb_build_object(
        'id', q.id, 'ordem', r.ordem, 'enunciado', q.enunciado, 'alternativas', q.alternativas,
        'competencia', c.nome, 'imagem_url', q.imagem_url, 'marcada', r.marcada,
        'resultado', case when r.respondida_em is null then null else jsonb_build_object(
            'correta', r.correta, 'gabarito', q.correta, 'comentario', q.comentario, 'comentario_imagem_url', q.comentario_imagem_url) end
      ) order by r.ordem)
        from treino_respostas r join questoes q on q.id = r.questao_id left join competencias c on c.id = q.competencia_id
       where r.sessao_id = s.id), '[]'::jsonb))
  from treino_sessoes s where s.id = p_sessao
$$;
revoke all on function treino_json(uuid) from public, anon, authenticated;

create or replace function iniciar_treino_inteligente(p_qtd int default 10) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); n int := greatest(5, least(coalesce(p_qtd, 10), 20)); sid uuid; hoje int; achou int;
begin
  if uid is null or papel_atual() is distinct from 'aluno' then raise exception 'Apenas alunos fazem o treino inteligente.'; end if;
  -- evita duas sessões ao mesmo tempo (duplo clique): uma trava por aluno até o fim da transação
  perform pg_advisory_xact_lock(hashtext('treino:' || uid::text));
  select id into sid from treino_sessoes where aluno_id = uid and finalizada_em is null and criada_em > now() - interval '6 hours'
   order by criada_em desc limit 1;
  if sid is null then
    select count(*) into hoje from treino_sessoes
     where aluno_id = uid and (criada_em at time zone 'America/Sao_Paulo')::date = (now() at time zone 'America/Sao_Paulo')::date;
    if hoje >= 12 then raise exception 'Você já fez vários treinos hoje. Descanse um pouco e volte amanhã!'; end if;
    insert into treino_sessoes (aluno_id) values (uid) returning id into sid;
    insert into treino_respostas (sessao_id, questao_id, ordem)
      select sid, e.questao_id, (row_number() over (order by e.nota desc))::int from treino_escolher(uid, n) e;
    get diagnostics achou = row_count;
    if achou = 0 then
      delete from treino_sessoes where id = sid;
      raise exception 'Ainda não há questões para montar seu treino. Faça um simulado primeiro e volte aqui.';
    end if;
    update treino_sessoes set total = achou where id = sid;
  end if;
  return treino_json(sid);
end $$;

create or replace function responder_treino(p_sessao uuid, p_questao uuid, p_marcada smallint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); q questoes%rowtype; ok boolean;
begin
  if uid is null or papel_atual() is distinct from 'aluno' then raise exception 'Apenas alunos fazem o treino inteligente.'; end if;
  if not exists (select 1 from treino_sessoes where id = p_sessao and aluno_id = uid and finalizada_em is null) then
    raise exception 'Treino inválido ou já encerrado.';
  end if;
  select * into q from questoes where id = p_questao
     and exists (select 1 from treino_respostas where sessao_id = p_sessao and questao_id = p_questao);
  if not found then raise exception 'Questão não faz parte deste treino.'; end if;
  if p_marcada is null or p_marcada < 0 or p_marcada >= jsonb_array_length(q.alternativas) then raise exception 'Alternativa inválida.'; end if;
  ok := (p_marcada = q.correta);
  update treino_respostas set marcada = p_marcada, correta = ok, respondida_em = now()
   where sessao_id = p_sessao and questao_id = p_questao and respondida_em is null;
  if not found then raise exception 'Você já respondeu esta questão.'; end if;
  return jsonb_build_object('correta', ok, 'gabarito', q.correta, 'comentario', q.comentario, 'comentario_imagem_url', q.comentario_imagem_url);
end $$;

create or replace function finalizar_treino(p_sessao uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); s treino_sessoes%rowtype; feitas int; certas int; xp int := 0; usado int;
begin
  if uid is null or papel_atual() is distinct from 'aluno' then raise exception 'Apenas alunos fazem o treino inteligente.'; end if;
  select * into s from treino_sessoes where id = p_sessao and aluno_id = uid for update;
  if not found then raise exception 'Treino não encontrado.'; end if;
  select count(*) filter (where respondida_em is not null), count(*) filter (where correta) into feitas, certas
    from treino_respostas where sessao_id = p_sessao;
  if s.finalizada_em is null then
    update treino_sessoes set finalizada_em = now(), acertos = certas where id = p_sessao;
    -- XP: só se respondeu pelo menos metade e acertou algo; compartilha o teto de 100 XP de treino por dia
    if feitas * 2 >= s.total and certas > 0 then
      select coalesce(sum(e.xp), 0) into usado from xp_eventos e
       where e.aluno_id = uid and e.tipo = 'treino'
         and (e.created_at at time zone 'America/Sao_Paulo')::date = (now() at time zone 'America/Sao_Paulo')::date;
      if usado + 25 <= 100 then perform dar_xp(uid, 'treino', 'ti:' || p_sessao::text, 25, now()); xp := 25; end if;
    end if;
  else
    certas := coalesce(s.acertos, certas);
  end if;
  return jsonb_build_object('acertos', certas, 'respondidas', feitas, 'total', s.total, 'xp', xp);
end $$;

revoke all on function iniciar_treino_inteligente(int), responder_treino(uuid, uuid, smallint), finalizar_treino(uuid) from public, anon;
grant execute on function iniciar_treino_inteligente(int), responder_treino(uuid, uuid, smallint), finalizar_treino(uuid) to authenticated;
