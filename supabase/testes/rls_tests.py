#!/usr/bin/env python3
"""Testes de segurança do banco: cada perfil só faz o que deve. Roda com psql (veja README.md)."""
import os, subprocess, sys

DB = os.environ.get('DB', 'avanca_teste')
U = {k: f'00000000-0000-0000-0000-{i:012d}' for i, k in enumerate(
    ['_', 'aluno1', 'aluno2', 'alunoB', 'pend', 'prof1', 'prof2', 'profX', 'gestao'])}
TA, TB = '00000000-0000-0000-0000-00000000a001', '00000000-0000-0000-0000-00000000b001'
I = {k: f'10000000-0000-0000-0000-{i:012d}' for i, k in enumerate(['_', 'A', 'B', 'naopub', 'pdfA', 'pdfB', 'seg2'])}
S1, S2 = '20000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002'
Q1, Q2 = '30000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002'
TENT_FIM, TENT_AND, TENT_ALUNO2 = ('40000000-0000-0000-0000-00000000000%d' % i for i in (1, 2, 3))
RED1, DUV1 = '50000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001'
RED_B = '50000000-0000-0000-0000-000000000002'; DUV_B = '60000000-0000-0000-0000-000000000002'


def psql(sql, user=None, role='authenticated'):
    pre = ''
    if user is not None:
        claims = '{"sub":"%s","role":"%s"}' % (U[user], role) if user != 'anon' else '{"role":"anon"}'
        r = 'anon' if user == 'anon' else role
        pre = f"set local role {r}; do $$ begin perform set_config('request.jwt.claims', '{claims}', true); end $$;"
    full = f"begin; {pre} {sql}; rollback;"
    p = subprocess.run(['psql', '-q', '-At', '-F', '|', '-v', 'ON_ERROR_STOP=1', '-d', DB, '-c', full], capture_output=True, text=True)
    rows = [l for l in p.stdout.strip().split('\n') if l] if p.returncode == 0 else []
    return rows, (p.stderr.strip() if p.returncode != 0 else None)


falhas = 0; total = 0
def check(nome, ok, detalhe=''):
    global falhas, total; total += 1
    if not ok: falhas += 1
    print(('ok     ' if ok else 'FALHA  ') + nome + ('' if ok else f'  -> {detalhe}'))

def n_rows(nome, user, sql, esperado):
    rows, err = psql(sql, user)
    ok = err is None and len(rows) == esperado
    check(nome, ok, f'esperava {esperado} linha(s), veio {len(rows)} {err or ""}')
def val(nome, user, sql, esperado):
    rows, err = psql(sql, user)
    check(nome, err is None and rows == [str(esperado)], f'esperava {esperado!r}, veio {rows} {err or ""}')
def vult(nome, user, sql, esperado):
    """Como val(), mas confere só a ÚLTIMA linha (para sequências de comandos na mesma transação)."""
    rows, err = psql(sql, user)
    check(nome, err is None and bool(rows) and rows[-1] == str(esperado), f'esperava {esperado!r}, veio {rows[-1:]} {err or ""}')
def nega(nome, user, sql, padrao=None):
    """Precisa dar erro (permissão/RLS/exceção)."""
    rows, err = psql(sql, user)
    check(nome, err is not None and (padrao is None or padrao.lower() in err.lower()), f'deveria ser negado; rows={rows} err={err}')
def igual_depois(nome, user, sql, consulta, esperado):
    """Executa sql (pode dar erro ou 0 linhas) e confere que a consulta (como dono do banco) continua com o valor esperado."""
    rows, err = psql(sql + f'; reset role; select ({consulta})', user)
    # a última linha é o valor lido dentro da mesma transação
    check(nome, bool(rows) and rows[-1] == str(esperado), f'esperava {esperado!r}, veio {rows[-1:] or err}')

# ----------------------------------------------------------------- dados de teste
seed = f"""
insert into turmas(id,nome) values ('{TA}','3A'),('{TB}','3B');
insert into auth.users(id,email,raw_user_meta_data) values
 {','.join(f"('{U[k]}','{k}@x.com','{{\"nome\":\"{k.title()} Silva\"}}')" for k in ['aluno1','aluno2','alunoB','pend','prof1','prof2','profX','gestao'])};
update profiles set status='ativo', turma_id='{TA}', matricula='M1' where id in ('{U['aluno1']}','{U['aluno2']}');
update profiles set status='ativo', turma_id='{TB}' where id='{U['alunoB']}';
update profiles set turma_id='{TA}' where id='{U['pend']}';
update profiles set status='ativo', papel='professor' where id in ('{U['prof1']}','{U['prof2']}','{U['profX']}');
update profiles set status='ativo', papel='gestao' where id='{U['gestao']}';
insert into professor_turmas values ('{U['prof1']}','{TA}'),('{U['prof2']}','{TB}');
insert into disciplinas(id,nome,area) values ('70000000-0000-0000-0000-000000000001','Historia','humanas');
insert into modulos(id,disciplina_id,nome,ordem) values ('71000000-0000-0000-0000-000000000001','70000000-0000-0000-0000-000000000001','M1',1);
insert into questoes(id,disciplina_id,enunciado,alternativas,correta) values
 ('{Q1}','70000000-0000-0000-0000-000000000001','Q1?','["a","b"]',1),('{Q2}','70000000-0000-0000-0000-000000000001','Q2?','["a","b"]',0);
insert into simulados(id,titulo,minutos) values ('{S1}','Sim A',30),('{S2}','Sim B',30);
insert into simulado_questoes values ('{S1}','{Q1}',1),('{S1}','{Q2}',2),('{S2}','{Q1}',1);
insert into simulado_turmas values ('{S1}','{TA}',null),('{S2}','{TB}',null);
insert into itens(id,modulo_id,tipo,titulo,ordem,publicado,arquivo_path) values
 ('{I['A']}','71000000-0000-0000-0000-000000000001','video','Aula A',1,true,null),
 ('{I['seg2']}','71000000-0000-0000-0000-000000000001','video','Aula A2 (trava)',2,true,null),
 ('{I['B']}','71000000-0000-0000-0000-000000000001','video','Aula B',3,true,null),
 ('{I['naopub']}','71000000-0000-0000-0000-000000000001','video','Rascunho',4,false,null),
 ('{I['pdfA']}','71000000-0000-0000-0000-000000000001','pdf','Apostila A',5,true,'apostilas/a.pdf'),
 ('{I['pdfB']}','71000000-0000-0000-0000-000000000001','pdf','Apostila B',6,true,'apostilas/b.pdf');
insert into item_turmas values ('{I['A']}','{TA}'),('{I['seg2']}','{TA}'),('{I['naopub']}','{TA}'),('{I['pdfA']}','{TA}'),('{I['B']}','{TB}'),('{I['pdfB']}','{TB}');
insert into storage.objects(bucket_id,name) values ('conteudo','apostilas/a.pdf'),('conteudo','apostilas/b.pdf'),('conteudo','solto/segredo.pdf'),('questoes','img.png');
insert into tentativas(id,aluno_id,simulado_id,finalizada_em,nota,acertos,total) values ('{TENT_FIM}','{U['aluno1']}','{S1}',now(),500,1,2);
insert into respostas values ('{TENT_FIM}','{Q1}',1),('{TENT_FIM}','{Q2}',1);
insert into tentativas(id,aluno_id,simulado_id,treino) values ('{TENT_AND}','{U['aluno1']}','{S1}',true);
insert into tentativas(id,aluno_id,simulado_id,finalizada_em,nota) values ('{TENT_ALUNO2}','{U['aluno2']}','{S1}',now(),700);
insert into redacao_temas(id,titulo) values ('80000000-0000-0000-0000-000000000001','Tema A'),('80000000-0000-0000-0000-000000000002','Tema B');
insert into redacao_tema_turmas values ('80000000-0000-0000-0000-000000000001','{TA}'),('80000000-0000-0000-0000-000000000002','{TB}');
insert into redacoes(id,tema_id,aluno_id,texto,status) values ('{RED1}','80000000-0000-0000-0000-000000000001','{U['aluno1']}','texto','enviada'),
 ('{RED_B}','80000000-0000-0000-0000-000000000002','{U['alunoB']}','texto B','enviada');
insert into duvidas(id,aluno_id,mensagem) values ('{DUV1}','{U['aluno1']}','duvida do aluno 1'),('{DUV_B}','{U['alunoB']}','duvida do aluno B');
insert into progresso(aluno_id,item_id,pct) values ('{U['aluno2']}','{I['A']}',50);
insert into sessoes_estudo(aluno_id,minutos) values ('{U['aluno2']}',20);
insert into avisos(titulo,texto,turma_id,criado_por) values ('Escola toda','x',null,'{U['gestao']}'),('So 3A','x','{TA}','{U['prof1']}'),('So 3B','x','{TB}','{U['prof2']}');
insert into flashcards(aluno_id,frente,verso) values ('{U['aluno2']}','f2','v2'),('{U['aluno1']}','f1','v1');
insert into xp_eventos(aluno_id,tipo,ref,xp) values ('{U['aluno2']}','aula','seed',20),('{U['alunoB']}','aula','seedB',20);
"""
_, e = psql(seed)
if e: print('ERRO no seed:', e); sys.exit(2)
# o seed roda numa transação revertida; repete fora dela para persistir
subprocess.run(['psql', '-q', '-v', 'ON_ERROR_STOP=1', '-d', DB, '-c', seed], check=True, capture_output=True)

# ================================================================= TESTES
print('\n== Anônimo (sem login)')
for t in ['profiles', 'itens', 'questoes', 'simulados', 'tentativas', 'respostas', 'redacoes', 'duvidas', 'progresso', 'avisos', 'flashcards', 'xp_eventos', 'recursos', 'item_turmas']:
    rows, err = psql(f'select count(*) from {t}', 'anon', 'anon')
    check(f'anônimo não lê {t}', err is not None or rows == ['0'], f'veio {rows}')
nega('anônimo não cria perfil', 'anon', f"insert into profiles(id,nome) values (gen_random_uuid(),'x')")
nega('anônimo não cria aviso', 'anon', f"insert into avisos(titulo,texto,criado_por) values ('x','x','{U['gestao']}')")
nega('anônimo não executa gabarito_da_tentativa', 'anon', f"select * from gabarito_da_tentativa('{TENT_FIM}')")
nega('anônimo não executa meu_xp/registrar_progresso', 'anon', f"select registrar_progresso('{I['A']}'::uuid, 100::smallint, 0)")
rows, err = psql('select count(*) from turmas', 'anon', 'anon'); check('anônimo vê só nomes de turma (necessário ao cadastro)', rows == ['2'])
nega('anônimo não lê storage conteudo', 'anon', "select count(*) from storage.objects where bucket_id='conteudo'")

print('\n== Aluno: isolamento entre alunos')
val('aluno vê só o próprio perfil', 'aluno1', 'select count(*) from profiles', 1)
val('aluno não vê progresso de colega', 'aluno1', f"select count(*) from progresso where aluno_id='{U['aluno2']}'", 0)
val('aluno não vê sessões de colega', 'aluno1', f"select count(*) from sessoes_estudo where aluno_id='{U['aluno2']}'", 0)
val('aluno não vê tentativas de colega', 'aluno1', f"select count(*) from tentativas where aluno_id='{U['aluno2']}'", 0)
val('aluno não vê redação de outra turma', 'aluno1', f"select count(*) from redacoes where id='{RED_B}'", 0)
val('aluno não vê dúvida de outro', 'aluno1', f"select count(*) from duvidas where id='{DUV_B}'", 0)
val('aluno não vê flashcards de colega', 'aluno1', f"select count(*) from flashcards where aluno_id='{U['aluno2']}'", 0)
val('aluno vê só o próprio XP', 'aluno1', f"select count(*) from xp_eventos where aluno_id<>'{U['aluno1']}'", 0)
val('meu_xp devolve só o do próprio aluno', 'aluno1', "select (meu_xp()->>'total')::int = (select coalesce(sum(xp),0) from xp_eventos where aluno_id=auth.uid())", 't')

print('\n== Aluno: conteúdo e gabarito')
val('aluno NÃO lê o banco de questões (gabarito protegido)', 'aluno1', 'select count(*) from questoes', 0)
val('aluno não lê simulado_questoes', 'aluno1', 'select count(*) from simulado_questoes', 0)
val('aluno vê só itens da própria turma e publicados', 'aluno1', 'select count(*) from itens', 3)
val('aluno não vê item de outra turma', 'aluno1', f"select count(*) from itens where id='{I['B']}'", 0)
val('aluno não vê item não publicado', 'aluno1', f"select count(*) from itens where id='{I['naopub']}'", 0)
val('aluno vê só simulados da turma', 'aluno1', 'select count(*) from simulados', 1)
n_rows('gabarito só depois de entregar (tentativa em andamento = vazio)', 'aluno1', f"select * from gabarito_da_tentativa('{TENT_AND}')", 0)
n_rows('gabarito da própria tentativa entregue funciona', 'aluno1', f"select * from gabarito_da_tentativa('{TENT_FIM}')", 2)
n_rows('gabarito de tentativa de colega = vazio', 'aluno1', f"select * from gabarito_da_tentativa('{TENT_ALUNO2}')", 0)
n_rows('questões da tentativa de colega = vazio', 'aluno1', f"select * from questoes_da_tentativa('{TENT_ALUNO2}')", 0)
rows, err = psql(f"select * from questoes_da_tentativa('{TENT_AND}') limit 1", 'aluno1')
check('questoes_da_tentativa não expõe coluna "correta"', err is None and rows and not any(h in rows[0] for h in ['correta']) , rows)
nega('aluno não inicia simulado de outra turma', 'aluno1', f"select iniciar_tentativa('{S2}'::uuid, false)")
nega('aluno não responde na tentativa de colega', 'aluno1', f"select responder_questao('{TENT_ALUNO2}'::uuid,'{Q1}'::uuid,1::smallint)")
nega('aluno não finaliza tentativa de colega', 'aluno1', f"select finalizar_tentativa('{TENT_ALUNO2}'::uuid)")
igual_depois('aluno não altera tentativa direto (nota)', 'aluno1', f"update tentativas set nota=1000 where id='{TENT_FIM}'", f"select nota from tentativas where id='{TENT_FIM}'", 500)
nega('aluno não cria tentativa direto', 'aluno1', f"insert into tentativas(aluno_id,simulado_id,finalizada_em,nota) values ('{U['aluno1']}','{S1}',now(),1000)")
nega('aluno não escreve respostas direto', 'aluno1', f"insert into respostas values ('{TENT_AND}','{Q1}',1)")
nega('aluno não cria progresso direto', 'aluno1', f"insert into progresso(aluno_id,item_id,pct,concluido_em) values ('{U['aluno1']}','{I['A']}',100,now())")
nega('aluno não conclui item de outra turma', 'aluno1', f"select registrar_progresso('{I['B']}'::uuid, 100::smallint, 0)")
nega('aluno não conclui item não publicado', 'aluno1', f"select registrar_progresso('{I['naopub']}'::uuid, 100::smallint, 0)")
nega('trava progressiva: não pula a aula 1', 'aluno1', f"select registrar_progresso('{I['seg2']}'::uuid, 100::smallint, 0)")
igual_depois('aluno conclui a aula 1 normalmente', 'aluno1', f"select registrar_progresso('{I['A']}'::uuid, 100::smallint, 0)", f"select count(*) from progresso where aluno_id='{U['aluno1']}' and concluido_em is not null", 1)
igual_depois('aula concluída vira XP (uma vez só)', 'aluno1', f"select registrar_progresso('{I['A']}'::uuid, 100::smallint, 0); select registrar_progresso('{I['A']}'::uuid, 100::smallint, 0)", f"select count(*) from xp_eventos where aluno_id='{U['aluno1']}' and tipo='aula'", 1)
nega('aluno não chama item_liberado (consulta sobre colegas)', 'aluno1', f"select item_liberado('{U['aluno2']}'::uuid,'{I['A']}'::uuid)")
igual_depois('registrar_saidas não mexe em tentativa alheia', 'aluno1', f"select registrar_saidas('{TENT_ALUNO2}'::uuid, 99, 99)", f"select saidas from tentativas where id='{TENT_ALUNO2}'", 0)

print('\n== Aluno: perfil e papéis')
for campo, novo in [("papel", "'gestao'"), ("status", "'recusado'"), ("turma_id", f"'{TB}'"), ("matricula", "'HACK'"), ("tempo_extra_pct", "100")]:
    consulta = f"select {campo}::text from profiles where id='{U['aluno1']}'"
    antes, _ = psql(consulta, None)
    igual_depois(f'aluno não altera o próprio {campo}', 'aluno1', f"update profiles set {campo}={novo} where id='{U['aluno1']}'", consulta, antes[0] if antes else '?')
igual_depois('aluno altera o próprio nome (permitido)', 'aluno1', f"update profiles set nome='Novo Nome' where id='{U['aluno1']}'", f"select nome from profiles where id='{U['aluno1']}'", 'Novo Nome')
igual_depois('aluno não altera perfil de colega', 'aluno1', f"update profiles set nome='HACK' where id='{U['aluno2']}'", f"select nome from profiles where id='{U['aluno2']}'", 'Aluno2 Silva')
igual_depois('aluno não apaga perfil de colega', 'aluno1', f"delete from profiles where id='{U['aluno2']}'", "select count(*) from profiles where id='%s'" % U['aluno2'], 1)
nega('aluno não cria perfil de outro id', 'aluno1', f"insert into profiles(id,nome,papel,status) values (gen_random_uuid(),'x','gestao','ativo')")
igual_depois('aluno não vira professor por update de papel (gatilho)', 'aluno1', f"update profiles set papel='professor', status='ativo' where id='{U['aluno1']}'", f"select papel::text from profiles where id='{U['aluno1']}'", 'aluno')

print('\n== Aluno: estudo, redação, dúvida, flashcards, avisos, XP')
nega('aluno não registra foco para outro aluno', 'aluno1', f"insert into sessoes_estudo(aluno_id,minutos) values ('{U['aluno2']}',30)")
nega('aluno não registra sessão com origem diferente de foco', 'aluno1', f"insert into sessoes_estudo(aluno_id,minutos,origem) values ('{U['aluno1']}',30,'simulado')")
nega('foco: máximo de 600 min por dia', 'aluno1', f"insert into sessoes_estudo(aluno_id,minutos) values ('{U['aluno1']}',600); insert into sessoes_estudo(aluno_id,minutos) values ('{U['aluno1']}',5)", 'limite')
val('foco: data sempre a do servidor (não aceita data antiga)', 'aluno1', f"with x as (insert into sessoes_estudo(aluno_id,minutos,feito_em) values ('{U['aluno1']}',10,'2020-01-01') returning feito_em) select feito_em > now() - interval '1 minute' from x", 't')
igual_depois('aluno não marca a própria redação como corrigida/nota', 'aluno1', f"update redacoes set status='corrigida', c1=200, c2=200, c3=200, c4=200, c5=200 where id='{RED1}'", f"select status::text||nota from redacoes where id='{RED1}'", 'enviada0')
nega('aluno não cria redação em tema de outra turma', 'aluno1', f"insert into redacoes(tema_id,aluno_id) values ('80000000-0000-0000-0000-000000000002','{U['aluno1']}')")
nega('aluno não cria redação já "corrigida"', 'aluno1', f"insert into redacoes(tema_id,aluno_id,status) values ('80000000-0000-0000-0000-000000000001','{U['aluno1']}','corrigida')")
nega('aluno não cria dúvida já respondida', 'aluno1', f"insert into duvidas(aluno_id,mensagem,resposta,status) values ('{U['aluno1']}','teste','resp','respondida')")
igual_depois('aluno não responde a própria dúvida', 'aluno1', f"update duvidas set resposta='eu mesmo', status='respondida' where id='{DUV1}'", f"select status::text from duvidas where id='{DUV1}'", 'pendente')
nega('aluno não cria flashcard em nome de outro', 'aluno1', f"insert into flashcards(aluno_id,frente,verso) values ('{U['aluno2']}','a','b')")
igual_depois('aluno não altera flashcard de colega', 'aluno1', f"update flashcards set frente='HACK' where aluno_id='{U['aluno2']}'", f"select frente from flashcards where aluno_id='{U['aluno2']}'", 'f2')
n_rows('aluno vê avisos da escola + da própria turma (2)', 'aluno1', 'select * from avisos', 2)
val('aluno não vê aviso de outra turma', 'aluno1', "select count(*) from avisos where titulo='So 3B'", 0)
nega('aluno não publica aviso', 'aluno1', f"insert into avisos(titulo,texto,criado_por) values ('x','x','{U['aluno1']}')")
igual_depois('aluno não apaga aviso', 'aluno1', "delete from avisos", "select count(*) from avisos", 3)
nega('aluno não cria XP direto', 'aluno1', f"insert into xp_eventos(aluno_id,tipo,ref,xp) values ('{U['aluno1']}','aula','hack',200)")
nega('aluno não chama dar_xp', 'aluno1', f"select dar_xp('{U['aluno1']}','aula','hack2',200)")
_antes, _ = psql(f"select count(*) from xp_eventos where aluno_id='{U['aluno1']}'")
igual_depois('aluno não altera nem apaga o próprio XP', 'aluno1', "update xp_eventos set xp=200; delete from xp_eventos", f"select count(*) from xp_eventos where aluno_id='{U['aluno1']}'", _antes[0])
igual_depois('foco falso não rende mais que 60 XP por dia', 'aluno1', f"insert into sessoes_estudo(aluno_id,minutos) select '{U['aluno1']}', 90 from generate_series(1,6)", f"select coalesce(sum(xp),0) <= 60 from xp_eventos where aluno_id='{U['aluno1']}' and tipo='foco'", 't')
val('aluno vê no máximo 1 linha no painel_alunos (a própria)', 'aluno1', 'select count(*) from painel_alunos', 1)
val('MVP: aluno não consegue pedir outra turma (parâmetro ignorado)', 'aluno1', f"select count(*) from mvp_da_semana('{TB}')", 0)

print('\n== Aluno ainda pendente de aprovação')
val('pendente não vê itens', 'pend', 'select count(*) from itens', 0)
val('pendente não vê simulados', 'pend', 'select count(*) from simulados', 0)
val('pendente não vê avisos (nem os da escola toda)', 'pend', 'select count(*) from avisos', 0)
val('pendente não vê biblioteca/estrutura', 'pend', 'select count(*) from disciplinas', 0)
nega('pendente não conclui aula', 'pend', f"select registrar_progresso('{I['A']}'::uuid, 100::smallint, 0)")
nega('pendente não cria dúvida', 'pend', f"insert into duvidas(aluno_id,mensagem) values ('{U['pend']}','teste teste')")
nega('pendente não cria flashcard', 'pend', f"insert into flashcards(aluno_id,frente,verso) values ('{U['pend']}','a','b')")
igual_depois('pendente não se aprova sozinho', 'pend', f"update profiles set status='ativo' where id='{U['pend']}'", f"select status::text from profiles where id='{U['pend']}'", 'pendente')

print('\n== Professor (escopo por turma)')
val('painel_alunos do professor mostra só alunos ativos da turma dele', 'prof1', "select count(*) from painel_alunos", 2)
val('professor vê alunos da própria turma, não de outras', 'prof1', "select count(*) from profiles where papel='aluno'", 3)   # aluno1, aluno2, pend (3A)
val('professor não vê aluno de outra turma', 'prof1', f"select count(*) from profiles where id='{U['alunoB']}'", 0)
val('professor sem turmas vinculadas não vê nenhum aluno', 'profX', "select count(*) from profiles where papel='aluno'", 0)
val('professor não lê tentativas de outra turma', 'prof1', f"select count(*) from tentativas where aluno_id='{U['alunoB']}'", 0)
val('professor não lê redação de outra turma', 'prof1', f"select count(*) from redacoes where id='{RED_B}'", 0)
val('professor não lê dúvida de outra turma', 'prof1', f"select count(*) from duvidas where id='{DUV_B}'", 0)
val('professor não lê XP de aluno de outra turma', 'prof1', f"select count(*) from xp_eventos where aluno_id='{U['alunoB']}'", 0)
val('professor não lê progresso de outra turma', 'prof1', f"select count(*) from progresso p join profiles a on a.id=p.aluno_id where a.turma_id='{TB}'", 0)
val('professor não lê flashcards de aluno (são pessoais)', 'prof1', 'select count(*) from flashcards', 0)
nega('professor não responde dúvida de outra turma', 'prof1', f"update duvidas set resposta='x', status='respondida', respondida_por='{U['prof1']}' where id='{DUV_B}'; select 1/(case when (select count(*) from duvidas where id='{DUV_B}' and status='respondida')=0 then 0 else 1 end)")
igual_depois('professor não corrige redação de outra turma', 'prof1', f"update redacoes set status='corrigida', c1=200 where id='{RED_B}'", f"select status::text from redacoes where id='{RED_B}'", 'enviada')
igual_depois('professor não vira gestão', 'prof1', f"update profiles set papel='gestao' where id='{U['prof1']}'", f"select papel::text from profiles where id='{U['prof1']}'", 'professor')
igual_depois('professor não aprova cadastro', 'prof1', f"update profiles set status='ativo' where id='{U['pend']}'", f"select status::text from profiles where id='{U['pend']}'", 'pendente')
igual_depois('professor não muda aluno de turma', 'prof1', f"update profiles set turma_id='{TB}' where id='{U['aluno1']}'", f"select turma_id::text from profiles where id='{U['aluno1']}'", TA)
igual_depois('professor não define tempo extra', 'prof1', f"update profiles set tempo_extra_pct=100 where id='{U['aluno1']}'", f"select tempo_extra_pct from profiles where id='{U['aluno1']}'", 0)
nega('professor não cria turma', 'prof1', "insert into turmas(nome) values ('Hack')")
igual_depois('professor não apaga aluno', 'prof1', f"delete from profiles where id='{U['aluno1']}'", f"select count(*) from profiles where id='{U['aluno1']}'", 1)
nega('professor não publica item em turma que não é dele', 'prof1', f"insert into item_turmas values ('{I['A']}','{TB}')")
nega('professor não publica simulado em turma alheia', 'prof1', f"insert into simulado_turmas values ('{S1}','{TB}',null)")
nega('professor não cria vínculo de professor (só gestão)', 'prof1', f"insert into professor_turmas values ('{U['prof1']}','{TB}')")
n_rows('professor vê gabarito de aluno da própria turma', 'prof1', f"select * from gabarito_da_tentativa('{TENT_FIM}')", 2)
n_rows('professor não vê gabarito de aluno de outra turma', 'prof2', f"select * from gabarito_da_tentativa('{TENT_FIM}')", 0)
nega('professor não publica aviso para a escola toda', 'prof1', f"insert into avisos(titulo,texto,criado_por) values ('x','x','{U['prof1']}')")
nega('professor não publica aviso para turma alheia', 'prof1', f"insert into avisos(titulo,texto,turma_id,criado_por) values ('x','x','{TB}','{U['prof1']}')")
nega('professor não publica aviso em nome de outro', 'prof1', f"insert into avisos(titulo,texto,turma_id,criado_por) values ('x','x','{TA}','{U['prof2']}')")
n_rows('professor publica aviso para a própria turma', 'prof1', f"insert into avisos(titulo,texto,turma_id,criado_por) values ('ok','x','{TA}','{U['prof1']}') returning id", 1)
igual_depois('professor não apaga aviso de outro professor', 'prof1', "delete from avisos where titulo='So 3B'", "select count(*) from avisos where titulo='So 3B'", 1)
val('professor não executa mvp de turma alheia', 'prof1', f"select count(*) from mvp_da_semana('{TB}')", 0)
nega('professor não grava XP', 'prof1', f"insert into xp_eventos(aluno_id,tipo,ref,xp) values ('{U['aluno1']}','aula','hack',200)")

print('\n== Gestão')
val('gestão vê todos os alunos', 'gestao', "select count(*) from profiles where papel='aluno'", 4)
igual_depois('gestão define tempo extra', 'gestao', f"update profiles set tempo_extra_pct=25 where id='{U['aluno1']}'", f"select tempo_extra_pct from profiles where id='{U['aluno1']}'", 25)
igual_depois('gestão aprova cadastro', 'gestao', f"update profiles set status='ativo' where id='{U['pend']}'", f"select status::text from profiles where id='{U['pend']}'", 'ativo')
n_rows('gestão publica aviso para a escola toda', 'gestao', f"insert into avisos(titulo,texto,criado_por) values ('geral','x','{U['gestao']}') returning id", 1)
igual_depois('gestão apaga qualquer aviso', 'gestao', "delete from avisos where titulo='So 3B'", "select count(*) from avisos where titulo='So 3B'", 0)
nega('gestão também não grava XP direto', 'gestao', f"insert into xp_eventos(aluno_id,tipo,ref,xp) values ('{U['aluno1']}','aula','hack',200)")

print('\n== Freios contra abuso e registro de atividades')
nega('aluno não manda mais de 20 dúvidas por dia', 'aluno1', f"insert into duvidas(aluno_id,mensagem) select '{U['aluno1']}', 'duvida numero ' || g from generate_series(1,21) g", 'limite')
igual_depois('aluno consegue mandar até 20 dúvidas/dia', 'aluno1', f"insert into duvidas(aluno_id,mensagem) select '{U['aluno1']}', 'duvida numero ' || g from generate_series(1,19) g", f"select count(*) from duvidas where aluno_id='{U['aluno1']}'", 20)
nega('treinos: máximo de 40 por dia por aluno (via iniciar_tentativa/gatilho)', None, f"insert into tentativas(aluno_id,simulado_id,treino) select '{U['aluno1']}','{S1}',true from generate_series(1,41)", 'limite')
nega('aluno não escreve na auditoria', 'aluno1', "insert into auditoria(acao) values ('fraude')")
igual_depois('aluno chamando registrar_auditoria não grava nada', 'aluno1', "select registrar_auditoria('fraude','x','y')", "select count(*) from auditoria", 0)
igual_depois('professor não grava auditoria (só a gestão)', 'prof1', "select registrar_auditoria('teste','alvo','detalhe')", "select count(*) from auditoria", 0)
igual_depois('gestão grava auditoria em seu próprio nome', 'gestao', "select registrar_auditoria('teste','alvo','detalhe')", f"select count(*) from auditoria where ator='{U['gestao']}'", 1)
val('professor não lê a auditoria', 'prof1', "select count(*) from auditoria", 0)
val('gestão lê a auditoria', 'gestao', "select count(*) from auditoria", 0)
igual_depois('gestão não consegue editar nem apagar a auditoria', 'gestao', "select registrar_auditoria('a','b','c'); update auditoria set acao='x'; delete from auditoria", "select count(*) from auditoria where acao='a'", 1)

print('\n== Correções da revisão independente')
T_A = '80000000-0000-0000-0000-000000000001'
val('redação nova com nota forjada nasce sem nota', 'aluno2', f"insert into redacoes(tema_id,aluno_id,status,c1,c2,c3,c4,c5,comentario,corretor_id) values ('{T_A}','{U['aluno2']}','enviada',200,200,200,200,200,'ótima','{U['prof1']}') returning nota", 0)
val('redação nova sem corretor nem comentário forjado', 'aluno2', f"insert into redacoes(tema_id,aluno_id,status,comentario,corretor_id,corrigida_em) values ('{T_A}','{U['aluno2']}','enviada','ótima','{U['prof1']}',now()) returning (comentario is null and corretor_id is null and corrigida_em is null)", 't')
val('redação nova em rascunho não ganha data de envio forjada', 'aluno2', f"insert into redacoes(tema_id,aluno_id,status,enviada_em) values ('{T_A}','{U['aluno2']}','rascunho','2020-01-01') returning enviada_em is null", 't')
igual_depois('aluno não adultera a data de envio depois', 'aluno1', f"update redacoes set enviada_em='2020-01-01' where id='{RED1}'", f"select enviada_em > '2021-01-01' from redacoes where id='{RED1}'", 't')
nega('treino não abre sem ter entregue o oficial (vazamento do gabarito)', 'alunoB', f"select iniciar_tentativa('20000000-0000-0000-0000-000000000002', true)", 'treino')
n_rows('treino abre depois do oficial entregue', 'aluno1', f"select iniciar_tentativa('{S1}', true)", 1)
igual_depois('treino em branco não rende XP', None, f"insert into tentativas(aluno_id,simulado_id,treino,finalizada_em,nota) values ('{U['aluno2']}','{S1}',true,now(),0)", f"select count(*) from xp_eventos where aluno_id='{U['aluno2']}' and tipo='treino'", 0)
igual_depois('treino com acerto rende XP', None, f"insert into tentativas(aluno_id,simulado_id,treino,finalizada_em,nota) values ('{U['aluno2']}','{S1}',true,now(),500)", f"select count(*) from xp_eventos where aluno_id='{U['aluno2']}' and tipo='treino'", 1)
igual_depois('treino rende no máximo 100 XP por dia', None, f"insert into tentativas(aluno_id,simulado_id,treino,finalizada_em,nota) select '{U['aluno2']}','{S1}',true,now(),500 from generate_series(1,10)", f"select coalesce(sum(xp),0) from xp_eventos where aluno_id='{U['aluno2']}' and tipo='treino'", 100)
igual_depois('professor não reescreve a pergunta do aluno', 'prof1', f"update duvidas set mensagem='adulterada', aluno_id='{U['aluno2']}' where id='{DUV1}'", f"select mensagem from duvidas where id='{DUV1}'", 'duvida do aluno 1')
igual_depois('professor consegue responder a dúvida', 'prof1', f"update duvidas set resposta='certo', status='respondida' where id='{DUV1}'", f"select resposta from duvidas where id='{DUV1}'", 'certo')

print('\n== Plano de estudos')
val('aluno salva o próprio plano', 'aluno1', f"insert into plano_estudos(aluno_id,horas_semana,dias) values ('{U['aluno1']}',10,'{{1,2,3}}') returning horas_semana", 10)
nega('aluno não salva plano em nome de outro', 'aluno1', f"insert into plano_estudos(aluno_id,horas_semana) values ('{U['aluno2']}',10)")
nega('horas fora do limite são recusadas', 'aluno1', f"insert into plano_estudos(aluno_id,horas_semana) values ('{U['aluno1']}',99)")
nega('dias inválidos são recusados', 'aluno1', f"insert into plano_estudos(aluno_id,dias) values ('{U['aluno1']}','{{1,9}}')")
nega('data de prova absurda é recusada', 'aluno1', f"insert into plano_estudos(aluno_id,data_prova) values ('{U['aluno1']}','2099-01-01')")
nega('aluno pendente não cria plano', 'pend', f"insert into plano_estudos(aluno_id) values ('{U['pend']}')")
igual_depois('plano de um aluno é invisível para outro', None, f"insert into plano_estudos(aluno_id) values ('{U['aluno1']}'); set local role authenticated; select set_config('request.jwt.claims','{{\"sub\":\"{U['aluno2']}\",\"role\":\"authenticated\"}}',true)", "select 0", 0)
igual_depois('prova que já passou não impede trocar as horas', None, f"insert into plano_estudos(aluno_id,data_prova) values ('{U['aluno1']}', current_date) on conflict (aluno_id) do update set data_prova=excluded.data_prova; alter table plano_estudos disable trigger proteger_plano; update plano_estudos set data_prova = current_date - 40 where aluno_id='{U['aluno1']}'; alter table plano_estudos enable trigger proteger_plano; update plano_estudos set horas_semana = 12 where aluno_id='{U['aluno1']}'", f"select horas_semana from plano_estudos where aluno_id='{U['aluno1']}'", 12)
nega('anônimo não lê planos', 'anon', "select count(*) from plano_estudos")

print('\n== Desempenho (0026): alunos_visiveis() tem de dar o mesmo resultado que pode_ver_aluno() (para perfis que existem; todas as tabelas ligam o aluno a profiles por chave estrangeira)')
for u in ['aluno1', 'aluno2', 'alunoB', 'pend', 'prof1', 'prof2', 'profX', 'gestao']:
    val(f'alunos_visiveis = pode_ver_aluno ({u})', u, "select count(*) from (select unnest(array[" + ','.join(f"'{v}'::uuid" for k, v in U.items() if k != '_') + "]) as id) x where pode_ver_aluno(x.id) <> (x.id in (select alunos_visiveis()))", 0)
nega('anônimo não executa alunos_visiveis', 'anon', "select alunos_visiveis()")

print('\n== Análise de desempenho (0027)')
val('aluno vê o próprio desempenho: 2 questões, 1 acerto', 'aluno1', "select (desempenho_do_aluno()->>'respondidas') || '/' || (desempenho_do_aluno()->>'acertos')", '2/1')
val('tentativa em andamento não entra na análise', 'aluno1', "select desempenho_do_aluno()->>'ainda_erradas'", '1')
val('prova entregue em branco conta como erro', 'aluno2', "select (desempenho_do_aluno()->>'respondidas') || '/' || (desempenho_do_aluno()->>'acertos')", '2/0')
val('aluno não vê o desempenho de outro aluno', 'alunoB', f"select desempenho_do_aluno('{U['aluno1']}') is null", 't')
val('professor da turma vê o desempenho do aluno', 'prof1', f"select desempenho_do_aluno('{U['aluno1']}')->>'respondidas'", '2')
val('professor de outra turma não vê', 'prof2', f"select desempenho_do_aluno('{U['aluno1']}') is null", 't')
val('gestão vê o desempenho de qualquer aluno', 'gestao', f"select desempenho_do_aluno('{U['aluno1']}')->>'respondidas'", '2')
val('cadastro pendente não tem análise', 'pend', "select desempenho_do_aluno() is null", 't')
nega('anônimo não executa desempenho_do_aluno', 'anon', "select desempenho_do_aluno()")
n_rows('meus_erros devolve só o que ainda está errado', 'aluno1', "select * from meus_erros()", 1)
n_rows('meus_erros: prova em branco devolve as duas questões', 'aluno2', "select * from meus_erros()", 2)
n_rows('professor não usa meus_erros', 'prof1', "select * from meus_erros()", 0)
nega('anônimo não executa meus_erros', 'anon', "select * from meus_erros()")

print('\n== Painel de alertas (0028)')
val('professor vê só sumidos da própria turma', 'prof1', "select alertas_equipe()->>'sumidos_total'", '1')
val('o sumido do professor 1 é o aluno1', 'prof1', "select alertas_equipe()->'sumidos'->0->>'nome' is not null and (alertas_equipe()->'sumidos'->0->>'id') = '" + U['aluno1'] + "'", 't')
val('professor 2 vê só o aluno da turma dele', 'prof2', "select alertas_equipe()->'sumidos'->0->>'id'", U['alunoB'])
val('gestão vê sumidos de todas as turmas', 'gestao', "select alertas_equipe()->>'sumidos_total'", '2')
val('aluno não recebe alertas', 'aluno1', "select alertas_equipe() is null", 't')
val('cadastro pendente não recebe alertas', 'pend', "select alertas_equipe() is null", 't')
nega('anônimo não executa alertas_equipe', 'anon', "select alertas_equipe()")
val('sem 5 respostas não há questão difícil', 'gestao', "select jsonb_array_length(alertas_equipe()->'questoes_dificeis')", '0')

print('\n== Treino inteligente (0029)')
Q3 = '30000000-0000-0000-0000-000000000003'
LIVRE = f"reset role; insert into questoes(id,disciplina_id,enunciado,alternativas,correta) values ('{Q3}','70000000-0000-0000-0000-000000000001','Q3 livre?','[\"a\",\"b\",\"c\"]',2); set local role authenticated;"
SID = "set_config('t.sid', (iniciar_treino_inteligente()->>'sessao'), true)"
val('aluno monta treino só com o que errou (Q2); Q1 acertada hoje não volta', 'aluno1', "select jsonb_array_length(iniciar_treino_inteligente()->'questoes')", 1)
val('o treino não vem com gabarito antes de responder', 'aluno1', "select jsonb_typeof(iniciar_treino_inteligente()->'questoes'->0->'resultado') = 'null' and not (iniciar_treino_inteligente()->'questoes'->0 ? 'correta')", 't')
val('questão do banco livre entra no treino', 'aluno1', LIVRE + " select jsonb_array_length(iniciar_treino_inteligente()->'questoes')", 2)
nega('quem não entregou simulado nenhum não tem questão liberada (sem vazar prova)', 'alunoB', "select iniciar_treino_inteligente()", 'simulado')
val('questão de simulado ainda não feito nunca aparece', 'alunoB', LIVRE + " select (iniciar_treino_inteligente()->'questoes'->0->>'id')", Q3)
vult('responder errado devolve correta=false', 'aluno1', f"select {SID}; select (responder_treino(current_setting('t.sid')::uuid, '{Q2}', 1::smallint))->>'correta'", 'false')
nega('não dá para responder a mesma questão duas vezes', 'aluno1', f"select {SID}; select responder_treino(current_setting('t.sid')::uuid, '{Q2}', 0::smallint); select responder_treino(current_setting('t.sid')::uuid, '{Q2}', 0::smallint)", 'já respondeu')
nega('questão fora do treino é recusada', 'aluno1', f"select {SID}; select responder_treino(current_setting('t.sid')::uuid, '{Q1}', 1::smallint)", 'não faz parte')
nega('alternativa inexistente é recusada', 'aluno1', f"select {SID}; select responder_treino(current_setting('t.sid')::uuid, '{Q2}', 5::smallint)", 'inválida')
vult('acertar e finalizar dá 25 XP', 'aluno1', f"select {SID}; select responder_treino(current_setting('t.sid')::uuid, '{Q2}', 0::smallint)->>'correta'; select finalizar_treino(current_setting('t.sid')::uuid)->>'xp'", 25)
vult('finalizar de novo não dá XP de novo', 'aluno1', f"select {SID}; select responder_treino(current_setting('t.sid')::uuid, '{Q2}', 0::smallint); select finalizar_treino(current_setting('t.sid')::uuid); select finalizar_treino(current_setting('t.sid')::uuid)->>'xp'", 0)
nega('depois de finalizado não responde mais', 'aluno1', f"select {SID}; select finalizar_treino(current_setting('t.sid')::uuid); select responder_treino(current_setting('t.sid')::uuid, '{Q2}', 0::smallint)", 'inválido')
vult('o que acertou no treino sai da lista de reforço (e o treino seguinte só tem o banco livre)', 'aluno1', LIVRE + f" select {SID}; select responder_treino(current_setting('t.sid')::uuid, '{Q2}', 0::smallint); select finalizar_treino(current_setting('t.sid')::uuid); select jsonb_array_length(iniciar_treino_inteligente()->'questoes')", 1)
nega('professor não faz treino', 'prof1', "select iniciar_treino_inteligente()", 'alunos')
nega('anônimo não inicia treino', 'anon', "select iniciar_treino_inteligente()")
nega('aluno não executa a função interna de escolha', 'aluno1', f"select * from treino_escolher('{U['aluno1']}', 5)")
nega('aluno não escreve direto no treino', 'aluno1', f"insert into treino_sessoes(aluno_id) values ('{U['aluno1']}')")
vult('aluno vê o próprio histórico de treinos', 'aluno1', f"select {SID}; select count(*) from treino_sessoes", 1)
val('outro aluno não vê o treino alheio', 'aluno2', f"reset role; insert into treino_sessoes(aluno_id,total) values ('{U['aluno1']}',1); set local role authenticated; select count(*) from treino_sessoes", 0)
val('professor da turma vê o treino do aluno', 'prof1', f"reset role; insert into treino_sessoes(aluno_id,total) values ('{U['aluno1']}',1); set local role authenticated; select count(*) from treino_sessoes", 1)
val('professor de outra turma não vê', 'prof2', f"reset role; insert into treino_sessoes(aluno_id,total) values ('{U['aluno1']}',1); set local role authenticated; select count(*) from treino_sessoes", 0)
nega('limite de 12 treinos por dia', 'aluno2', "reset role; insert into treino_sessoes(aluno_id,total,finalizada_em) select '" + U['aluno2'] + "', 1, now() from generate_series(1,12); set local role authenticated; select iniciar_treino_inteligente()", 'vários treinos')

print('\n== Endurecimento (0030) e ataques')
nega('aluno não consegue TRUNCATE em tabela', 'aluno1', "truncate table duvidas")
nega('anônimo não escreve em perfis', 'anon', "update profiles set nome='x'")
nega('anônimo não insere em dúvidas', 'anon', f"insert into duvidas(aluno_id) values ('{U['aluno1']}')")
val('anônimo ainda vê a lista de turmas (cadastro)', 'anon', "select count(*)>0 from turmas", 't')
nega('link de item com javascript: é recusado', 'prof1', "reset role; insert into modulos(disciplina_id,nome,ordem) select id,'m',1 from disciplinas limit 1; insert into itens(modulo_id,tipo,titulo,url) select id,'video','t','javascript:alert(1)' from modulos order by created_at desc limit 1")
val('aluno não vira gestão mudando o próprio perfil', 'aluno1', "update profiles set papel='gestao', status='ativo' where id=auth.uid(); select papel from profiles where id=auth.uid()", 'aluno')

print('\n== Tutorial de primeiro acesso (0031)')
vult('aluno marca o tutorial como visto', 'aluno1', "select marcar_tutorial(1::smallint); select tutorial_versao from profiles where id=auth.uid()", 1)
vult('versão nunca desce', 'aluno1', "select marcar_tutorial(3::smallint); select marcar_tutorial(1::smallint); select tutorial_versao from profiles where id=auth.uid()", 3)
vult('versão absurda é ignorada', 'aluno1', "select marcar_tutorial(9999::smallint); select marcar_tutorial(-5::smallint); select tutorial_versao from profiles where id=auth.uid()", 0)
val('marcar não mexe no perfil de outra pessoa', 'aluno2', "select marcar_tutorial(2::smallint); reset role; select tutorial_versao from profiles where id='" + U['aluno1'] + "'", 0)
nega('anônimo não marca tutorial', 'anon', "select marcar_tutorial(1::smallint)")

print('\n== Aviso por e-mail ao aluno sumido (0032)')
ANTIGOS = "update profiles set created_at = now() - interval '30 days' where papel='aluno'; "
SERV = "set local role service_role; "
vult('seleção: só alunos ativos que não estudaram (aluno2 estudou hoje, pend não está ativo)', None, ANTIGOS + SERV + "select count(*) from alunos_para_aviso(7, 7, 100)", 2)
vult('aluno com aviso recente não entra de novo', None, ANTIGOS + f"insert into avisos_enviados(aluno_id) values ('{U['aluno1']}'); " + SERV + "select count(*) from alunos_para_aviso(7, 7, 100)", 1)
vult('depois de 3 avisos sem estudo, para de avisar', None, ANTIGOS + f"insert into avisos_enviados(aluno_id,enviado_em) values ('{U['aluno1']}', now()-interval '8 days'),('{U['aluno1']}', now()-interval '15 days'),('{U['aluno1']}', now()-interval '22 days'); " + SERV + "select count(*) from alunos_para_aviso(7, 7, 100)", 1)
vult('aluno que desligou os avisos não entra', None, ANTIGOS + f"update profiles set avisos_email=false where id='{U['aluno1']}'; " + SERV + "select count(*) from alunos_para_aviso(7, 7, 100)", 1)
vult('limite de lote é respeitado', None, ANTIGOS + SERV + "select count(*) from alunos_para_aviso(7, 7, 1)", 1)
vult('prazo maior que o tempo parado: ninguém entra', None, ANTIGOS + SERV + "select count(*) from alunos_para_aviso(60, 7, 100)", 0)
nega('aluno não chama a seleção de avisos', 'aluno1', "select * from alunos_para_aviso(7,7,100)")
nega('gestão logada também não chama a seleção (só o servidor)', 'gestao', "select * from alunos_para_aviso(7,7,100)")
nega('anônimo não chama a seleção', 'anon', "select * from alunos_para_aviso(7,7,100)")
vult('aluno desliga os próprios avisos', 'aluno1', "select definir_avisos_email(false); select avisos_email from profiles where id=auth.uid()", 'f')
val('desligar não mexe no perfil de outra pessoa', 'aluno2', "select definir_avisos_email(false); reset role; select avisos_email from profiles where id='" + U['aluno1'] + "'", 't')
nega('anônimo não mexe nos avisos', 'anon', "select definir_avisos_email(false)")
nega('aluno não altera a configuração', 'aluno1', "select salvar_config_avisos(true, 7, 7)")
nega('professor não altera a configuração', 'prof1', "select salvar_config_avisos(true, 7, 7)")
vult('gestão liga os avisos', 'gestao', "select salvar_config_avisos(true, 10, 14); select ativo::text || dias_sem_estudar || intervalo_dias from config_avisos", 'true1014')
nega('gestão não passa de 30 dias', 'gestao', "select salvar_config_avisos(true, 99, 7)")
nega('gestão não usa intervalo menor que 3 dias', 'gestao', "select salvar_config_avisos(true, 7, 1)")
nega('gestão não escreve direto na configuração', 'gestao', "update config_avisos set ativo=true")
val('aluno não lê a configuração', 'aluno1', "select count(*) from config_avisos", 0)
nega('aluno não grava no registro de avisos', 'aluno1', f"insert into avisos_enviados(aluno_id) values ('{U['aluno1']}')")
val('configuração nasce desligada', None, "select ativo from config_avisos", 'f')

print('\n== Storage (apostilas e imagens)')
val('aluno lê apostila da própria turma', 'aluno1', "select count(*) from storage.objects where name='apostilas/a.pdf'", 1)
val('aluno NÃO lê apostila de outra turma', 'aluno1', "select count(*) from storage.objects where name='apostilas/b.pdf'", 0)
val('aluno NÃO lê arquivo solto no bucket', 'aluno1', "select count(*) from storage.objects where name='solto/segredo.pdf'", 0)
nega('aluno não envia arquivo ao bucket de conteúdo', 'aluno1', "insert into storage.objects(bucket_id,name) values ('conteudo','hack.pdf')")
igual_depois('aluno não apaga arquivo do bucket', 'aluno1', "delete from storage.objects where bucket_id in ('conteudo','questoes')", "select count(*) from storage.objects", 4)
nega('aluno não envia imagem ao bucket de questões', 'aluno1', "insert into storage.objects(bucket_id,name) values ('questoes','hack.png')")

print('\n== Funções expostas')
rows, _ = psql("select string_agg(proname, ',' order by proname) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and prosecdef and has_function_privilege('anon', p.oid, 'execute') and proname not in ('eh_equipe','eh_gestao','papel_atual','turma_atual','pode_turma','pode_ver_aluno')")
check('nenhuma função security definer sensível executável por anônimo', rows in ([], ['']) or not rows[0], rows)

print(f'\n{total - falhas} de {total} testes passaram' + (f' — {falhas} FALHA(S)' if falhas else ''))
sys.exit(1 if falhas else 0)
