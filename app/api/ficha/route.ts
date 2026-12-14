import { NextResponse, type NextRequest } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';
import { riscoDe } from '@/lib/risco';
import { gerarFichas, type Ficha } from '@/lib/ficha';
import { ESCOLA } from '@/lib/instituicao';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Ficha do aluno em PDF: ?aluno=<id> (um aluno) ou ?turma=<id> (uma ficha por aluno, em ordem alfabética).
// Só professor e gestão. Quem pode ver cada aluno é decidido pelo banco (RLS): o professor só enxerga alunos das suas turmas.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_ALUNOS = 80;
const DIA = 86400000;
const sp = (d: string | null) => (d ? new Date(d).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '');
const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'ficha';

// O Supabase devolve no máximo 1000 linhas por pedido: busca em páginas.
async function todas(pagina: (de: number, ate: number) => PromiseLike<{ data: any[] | null; error: any }>, max = 30): Promise<any[]> {
  const out: any[] = [];
  for (let i = 0; i < max; i++) {
    const { data, error } = await pagina(i * 1000, i * 1000 + 999);
    if (error) throw error;
    out.push(...(data ?? []));
    if ((data ?? []).length < 1000) break;
  }
  return out;
}

export async function GET(req: NextRequest) {
  const db = await supabaseServer();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return new NextResponse('Entre na plataforma.', { status: 401 });
  const { data: eu } = await db.from('profiles').select('papel,status').eq('id', user.id).single();
  if (!eu || eu.status !== 'ativo' || !['professor', 'gestao'].includes(eu.papel)) return new NextResponse('Apenas a equipe da escola pode gerar fichas.', { status: 403 });

  const aluno = req.nextUrl.searchParams.get('aluno'), turma = req.nextUrl.searchParams.get('turma');
  if ((aluno && !UUID.test(aluno)) || (turma && !UUID.test(turma)) || (!aluno && !turma)) return new NextResponse('Pedido inválido.', { status: 400 });

  try {
    const q = db.from('painel_alunos').select('*').order('nome').limit(MAX_ALUNOS);
    const { data: painel, error } = await (aluno ? q.eq('id', aluno) : q.eq('turma_id', turma!));
    if (error) throw error;
    if (!painel?.length) return new NextResponse(aluno ? 'Aluno não encontrado.' : 'Nenhum aluno nesta turma.', { status: 404 });
    const ids = painel.map((a: any) => a.id);

    const agora = Date.now(), desde = new Date(agora - 28 * DIA).toISOString();
    const [sess, tent, reds, { data: turmas }] = await Promise.all([
      todas((a, b) => db.from('sessoes_estudo').select('aluno_id,minutos,feito_em').in('aluno_id', ids).gte('feito_em', desde).range(a, b)),
      todas((a, b) => db.from('tentativas').select('aluno_id,nota,finalizada_em,simulados(titulo)').in('aluno_id', ids).eq('treino', false).not('finalizada_em', 'is', null).order('finalizada_em', { ascending: false }).range(a, b)),
      todas((a, b) => db.from('redacoes').select('aluno_id,nota,status,atualizado_em,redacao_temas(titulo)').in('aluno_id', ids).order('atualizado_em', { ascending: false }).range(a, b)),
      db.from('turmas').select('id,nome'),
    ]);
    const nomeTurma = new Map((turmas ?? []).map((t: any) => [t.id, t.nome]));

    // Análise de desempenho (migração 0027), em lotes pequenos
    const analises = new Map<string, any>(); let analiseOk = true;
    for (let i = 0; i < ids.length; i += 8) {
      await Promise.all(ids.slice(i, i + 8).map(async (id: string) => {
        const { data, error: e } = await db.rpc('desempenho_do_aluno', { p_aluno: id });
        if (e) analiseOk = false; else analises.set(id, data);
      }));
    }

    const fichas: Ficha[] = painel.map((a: any) => {
      const r = riscoDe(a.ultimo_estudo, a.min_semana, a.meta_semanal_min);
      const meus = sess.filter((s: any) => s.aluno_id === a.id);
      const semanas = [0, 0, 0, 0];
      meus.forEach((s: any) => { const k = Math.floor((agora - new Date(s.feito_em).getTime()) / (7 * DIA)); if (k >= 0 && k <= 3) semanas[3 - k] += s.minutos ?? 0; });
      const an = analises.get(a.id);
      const linhas = ((an?.por_disciplina ?? []) as any[]).map(d => ({ nome: d.nome, acertos: d.acertos, respondidas: d.respondidas }));
      const comp = ((an?.por_competencia ?? []) as any[]).filter(c => c.respondidas >= 3 && c.acertos / c.respondidas < 0.75).map(c => ({ nome: c.nome, acertos: c.acertos, respondidas: c.respondidas }));
      return {
        nome: a.nome, turma: String(nomeTurma.get(a.turma_id) ?? 'Sem turma'),
        situacao: { rotulo: r.rotulo, nivel: r.nivel, motivo: r.motivo },
        minSemana: a.min_semana ?? 0, meta: a.meta_semanal_min ?? 0, media: typeof a.media === 'number' ? a.media : null,
        acerto: an && an.respondidas > 0 ? Math.round((an.acertos / an.respondidas) * 100) : null, respondidas: an?.respondidas ?? 0,
        semanas, diasComEstudo: new Set(meus.map((s: any) => String(s.feito_em).slice(0, 10))).size,
        disciplinas: linhas, reforcar: comp,
        simulados: tent.filter((t: any) => t.aluno_id === a.id).slice(0, 5).map((t: any) => ({ titulo: t.simulados?.titulo ?? 'Simulado', data: sp(t.finalizada_em), nota: t.nota ?? 0 })),
        redacoes: reds.filter((x: any) => x.aluno_id === a.id).slice(0, 4).map((x: any) => ({ tema: x.redacao_temas?.titulo ?? 'Redação', situacao: x.status === 'corrigida' ? `Nota ${x.nota}` : x.status === 'enviada' ? 'Aguardando correção' : 'Rascunho' })),
        analise: analiseOk && !!an,
      };
    });

    await db.rpc('registrar_auditoria', { p_acao: 'Ficha do aluno (PDF)', p_alvo: aluno ? 'aluno' : 'turma', p_detalhe: `${fichas.length} ficha(s)` });
    const geradoEm = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' });
    const bytes = await gerarFichas(fichas, ESCOLA, geradoEm);
    const nome = aluno ? slug(fichas[0].nome) : slug(fichas[0].turma);
    return new NextResponse(Buffer.from(bytes), { headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="ficha-${aluno ? '' : 'turma-'}${nome}.pdf"`,
      'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
    } });
  } catch (e) {
    console.error('Erro ao gerar ficha:', e);
    return new NextResponse('Não foi possível gerar a ficha agora. Tente de novo em instantes.', { status: 500 });
  }
}
