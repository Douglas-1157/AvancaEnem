# Segurança do Avança ENEM

Este documento resume como o sistema se protege, o que precisa ser configurado fora do código e o que ainda é risco aceito.
Os alunos são menores de idade: na dúvida, a regra é mostrar menos dados e dar menos poder.

## Como o sistema se protege (camadas)

1. **Banco de dados (Supabase) é a barreira principal.** Todas as tabelas têm RLS (segurança por linha). O site nunca decide sozinho
   quem pode ver o quê: mesmo que alguém chame a API direto, o banco recusa.
   - Aluno vê só os próprios dados. Professor vê só alunos das turmas vinculadas. Gestão vê tudo.
   - O gabarito das questões não é legível pelo aluno; só aparece depois de entregar o simulado.
   - Papel, status, turma, matrícula, disciplina e tempo extra só a gestão altera (gatilho `proteger_perfil`).
   - Redação: nota, comentário e datas só a equipe define (também na criação). Treino só abre depois do simulado oficial entregue.
   - Pontos (XP), progresso, tentativas e respostas só entram por funções do banco, nunca por escrita direta.
   - Funções internas (gatilhos) e funções de consulta sensível não são executáveis por visitantes sem login.
2. **Servidor (Next.js).** Toda ação e rota privada confere login, papel e status ativo. Exportações são só da gestão.
   Uploads conferem tipo real do arquivo (assinatura), tamanho e usam nomes aleatórios. Links de e-mail usam um endereço fixo.
3. **Navegador.** Cabeçalhos de segurança (CSP, HSTS, anti-iframe, nosniff, COOP, Permissions-Policy). React escapa todo texto;
   não há `innerHTML` com dado de usuário. Links de vídeo viram só o código do YouTube.
4. **Abuso e fraude.** Limites no banco: foco 600 min/dia, XP de foco 60/dia, 20 dúvidas/dia, 40 treinos/dia (XP de treino só com acerto, até 100/dia), 300 flashcards, travas contra requisições simultâneas,
   cadastros em massa freados, senhas óbvias recusadas. Prova com prazo conferido no servidor.
5. **Rastreabilidade.** Ações sensíveis da gestão (redefinir senha, excluir pessoa, importar alunos, exportar dados, virada de ano…)
   ficam no *Registro de atividades* (menu da gestão), sem como editar ou apagar pelo site. Exclusões ficam também em `exclusoes`.

## OWASP Top 10 (2021) — situação

| Item | Situação |
|---|---|
| A01 Controle de acesso | RLS em todas as tabelas + 150+ testes automáticos (`supabase/testes`). Rotas e ações conferem papel. |
| A02 Falhas criptográficas | HTTPS + HSTS; senhas e sessões ficam com o Supabase Auth; chave `service_role` só no servidor (nunca `NEXT_PUBLIC_`). |
| A03 Injeção | Consultas parametrizadas (cliente Supabase); curingas do `ilike` escapados; sem SQL montado por texto; CSV protegido contra fórmula. |
| A04 Design inseguro | Limites diários no banco, XP só por gatilho, prazo de prova no servidor, cadastro pendente até aprovação. |
| A05 Configuração insegura | Cabeçalhos, sem arquivos expostos, sem `X-Powered-By`, erros técnicos não aparecem para o aluno. Ver checklist abaixo. |
| A06 Componentes vulneráveis | `npm audit` (ver "Riscos aceitos"). Next 15.5.29 já inclui as correções de segurança do React Server Components. |
| A07 Falhas de autenticação | Mensagem de login única, senha provisória aleatória + troca obrigatória, senha atual exigida para trocar e-mail/senha, senhas óbvias recusadas, CAPTCHA pronto (falta ligar). |
| A08 Integridade | Uploads validados; funções de pontuação e prova só no banco; nada de dados confiáveis vindos do navegador. |
| A09 Registro e monitoramento | Registro de atividades da gestão. **Falta** monitor de erros (Sentry) e alerta de queda (UptimeRobot já usa `/api/ping`). |
| A10 SSRF | O único acesso a outro site é o download do Inep, com endereço montado só de ano/dia/tipo de uma lista fixa. |

## Checklist fora do código (faça uma vez)

**Supabase → Authentication**
- [ ] *Sign In / Providers → Email*: **senha mínima 10** (o site exige 8; o painel manda mais) e, se o plano permitir, **Leaked password protection**.
- [ ] *URL Configuration*: `Site URL` = `https://www.avancaenem.com.br`; em *Redirect URLs* deixe **só** o domínio do site (e o `.vercel.app` se usar).
- [ ] *Rate Limits*: conferir limites de login, cadastro e e-mails (os padrões são razoáveis; reduza se houver abuso).
- [ ] *Sessions*: tempo máximo de sessão (ex.: 7 dias) e *inactivity timeout*, se o plano permitir.
- [ ] *Email*: ligar **Secure email change** e **Confirm email**.
- [ ] Rodar as migrações **0016 a 0029**, uma por vez, em ordem. (A 0026 exige que a 0008 já esteja aplicada: se der "function pode_turma does not exist", rode antes o `supabase/0008b_funcoes_escopo.sql`.)
- [ ] Treino inteligente (0029): só entram questões de simulados que o aluno já entregou e do banco que não está em nenhum simulado. Questão rascunho cadastrada no banco e ainda fora de simulado pode aparecer no treino; monte o simulado antes de cadastrar as questões, ou mantenha o rascunho fora do banco.

**CAPTCHA (Cloudflare Turnstile)** — o código já está pronto, falta a chave. **Siga esta ordem** para não travar o login:
1. Crie um site Turnstile (gratuito) em dash.cloudflare.com → Turnstile, com os domínios do site. Guarde *Site key* e *Secret key*.
2. Na Vercel (*Settings → Environment Variables*) crie `NEXT_PUBLIC_TURNSTILE_SITE_KEY` com a *Site key* e faça um novo deploy.
3. Só então, no Supabase → *Authentication → Attack Protection*, ligue **CAPTCHA protection**, escolha Turnstile e cole a *Secret key*.
Se ligar o passo 3 antes do 2, ninguém consegue entrar. Para desligar: faça o caminho inverso.

**Vercel**
- [ ] Variáveis: `SUPABASE_SERVICE_ROLE_KEY` apenas como variável de servidor (sem `NEXT_PUBLIC_`). Nunca coloque no GitHub.
- [ ] `NEXT_PUBLIC_SITE_URL` = `https://www.avancaenem.com.br` (fixa o endereço usado nos e-mails).
- [ ] Ativar 2FA nas contas do GitHub, Vercel, Supabase e Cloudflare de quem administra.
- [ ] Branch `main` protegida (sem push direto de contas sem 2FA).

## Riscos aceitos (conscientes)

- **CSP com `'unsafe-inline'` em scripts.** É o padrão do Next sem nonce. O risco é baixo porque não há ponto onde texto de usuário vire HTML,
  mas um nonce por requisição seria o próximo endurecimento (exige páginas dinâmicas).
- **`npm audit` aponta `postcss` dentro do Next.** O problema só acontece ao processar CSS não confiável durante a compilação; o site não
  faz isso. Não há versão 15.x com correção; revisar a cada atualização do Next.
- **Nesta etapa a carga do banco foi medida** com 50 conexões simultâneas (ver `supabase/testes/README.md`): painel de alertas é o mais pesado (~0,6 s), usado só por professores e gestão.
- **Tempo de estudo e conclusão de aula são "na confiança".** Não dá para provar que alguém assistiu a um vídeo. Por isso o XP de
  foco tem teto diário. O MVP da semana vale como incentivo, não como nota.
- **Professores compartilham o banco de questões e o conteúdo.** Um professor pode apagar item de outro. A gestão consegue recriar; se
  isso virar problema, o próximo passo é "arquivar" em vez de apagar.
- **Detecção de saída da tela na prova** não pega segundo aparelho.
- **Senha provisória** (importação/redefinição) vale até a pessoa trocar; até lá, quem a conhece entra como ela. Entregue em mãos e peça troca imediata.

## Testes automáticos do banco

```bash
cd supabase/testes && export PGHOST=... PGUSER=postgres && ./run.sh
```
Recria um banco de teste, aplica todas as migrações e confere o que anônimo, aluno, aluno pendente, professor e gestão
conseguem (ou não) fazer. **Rode de novo sempre que criar ou alterar uma migração.** Detalhes em `supabase/testes/README.md`.

## Se houver suspeita de invasão

1. Supabase → *Project Settings → API*: gere novas chaves (anon e service_role) e atualize na Vercel; faça novo deploy.
2. Supabase → *Authentication → Users*: desconecte todos os usuários ou redefina as senhas das contas suspeitas.
3. Consulte o *Registro de atividades* da gestão para ver o que foi feito e por quem.
4. Avise a direção da escola: dados de alunos menores podem exigir comunicação (LGPD).

## Endurecimento 0030 (dezembro/2026)
- Ninguém (visitante ou aluno) tem mais TRUNCATE/REFERENCES/TRIGGER nas tabelas; visitante só lê a lista de turmas.
- Link de item de conteúdo só aceita http(s) (também no banco). Nome ≤120 e matrícula ≤40 no cadastro.
- /api/ping limitado a 1 consulta/minuto; /api/enem com timeout de 20 s.

## Tutorial de primeiro acesso (migration 0031)
- Coluna `profiles.tutorial_versao` + função `marcar_tutorial` (só altera a própria linha, só sobe, aceita 1–100, anônimo sem acesso). Sem a migration, o app simplesmente não mostra o tutorial.

## Menu e relatórios (dezembro/2026)
- Menu lateral agrupado por seções (aluno, professor, gestão) e botão “Mais” no celular. Só muda a navegação: quem pode ver cada página continua sendo decidido no servidor e no banco.
- Exportações da gestão agora saem em PDF (padrão) ou planilha (`/api/exportar?tipo=...&formato=pdf|csv`). Continua só para a gestão, com registro na auditoria. O PDF é gerado no servidor com `pdf-lib` (sem arquivos externos); caracteres fora do alfabeto latino viram “?”.
- `npm audit`: restam avisos do PostCSS embutido no Next (só afeta o processo de build com CSS de terceiros, que o projeto não usa). A correção exige Next 16 (mudança grande); fica para uma atualização planejada.

## Privacidade e LGPD (dezembro/2026)
- `/api/meus-dados`: cada pessoa baixa uma cópia dos próprios dados (JSON), só com login e só das próprias linhas (RLS). Botão em Minha conta → Seus dados.
- Política de privacidade ganhou a seção de cookies (só essenciais, sem rastreamento de terceiros); termos ganharam direitos autorais e custos. Versão dos termos: 2026-12-13.
- Pendências que dependem da escola: definir o e-mail de contato (`NEXT_PUBLIC_CONTATO_EMAIL` na Vercel), indicar quem é o encarregado de dados (LGPD art. 41) e revisar com a secretaria/jurídico a base legal para tratar dados de menores (LGPD art. 14).

## Ficha PDF e avisos por e-mail (migration 0032)
- `/api/ficha?aluno=|turma=`: só professor/gestão ativos; os dados vêm pelo banco com RLS (professor só vê alunos das suas turmas), id validado como UUID, máximo 80 alunos por arquivo, sem cache. Ação registrada na auditoria (a função só grava quando quem pede é da gestão).
- Aviso ao aluno sumido: vem **desligado**. Gestão liga em Gestão → início → “Avisos por e-mail”. Regras no banco: 1 aviso por aluno a cada N dias, para após 3 avisos sem estudo no meio, aluno desliga em Minha conta. E-mail só vai para endereço confirmado e não traz nota nenhuma.
- `/api/cron/avisos` roda 1x/dia (vercel.json, 11h UTC = 8h em Brasília). Exige `CRON_SECRET` (16+ caracteres) na Vercel; sem ele responde 503, com segredo errado 401 (comparação em tempo constante). A seleção `alunos_para_aviso` só executa com a chave de serviço (nem a gestão logada chama). O aviso é gravado antes do envio para duas execuções simultâneas não repetirem.
