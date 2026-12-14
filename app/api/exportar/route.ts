import { NextResponse, type NextRequest } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';
import { riscoDe } from '@/lib/risco';
import { gerarPdf, type RelatorioPdf } from '@/lib/pdf';
import { ESCOLA } from '@/lib/instituicao';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Exportação só para a gestão: ?tipo=alunos | simulados | estudo  e  &formato=pdf (padrão) | csv (abre no Excel)
const hm = (min: number) => { const m = Math.round(min); return m >= 60 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}` : `${m} min`; };
const mediaDe = (v: number[]) => (v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null);
const sp = (d: string | null) => (d ? new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '');
// Células que começam com = + - @ viram texto (evita fórmula maliciosa no Excel).
const cel = (v: unknown) => {
  let s = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
const csv = (cab: string[], linhas: unknown[][]) => '﻿' + [cab, ...linhas].map(l => l.map(cel).join(';')).join('\r\n') + '\r\n';

// O Supabase devolve no máximo 1000 linhas por pedido: busca em páginas.
async function todas(pagina: (de: number, ate: number) => PromiseLike<{ data: any[] | null; error: any }>, max = 40): Promise<any[]> {
  const out: any[] = [];
  for (let i = 0; i < max; i++) {
    const { data, error } = await pagina(i * 1000, i * 1000 + 999);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

export async function GET(req: NextRequest) {
  const db = await supabaseServer();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return new NextResponse('Entre na plataforma.', { status: 401 });
  const { data: eu } = await db.from('profiles').select('papel,status').eq('id', user.id).single();
  if (!eu || eu.status !== 'ativo' || eu.papel !== 'gestao') return new NextResponse('Apenas a gestão pode exportar.', { status: 403 });

  const tipo = req.nextUrl.searchParams.get('tipo') ?? '';
  if (!['alunos', 'simulados', 'estudo'].includes(tipo)) return new NextResponse('Pedido inválido.', { status: 400 });

  const formato = req.nextUrl.searchParams.get('formato') === 'csv' ? 'csv' : 'pdf';
  const geradoEm = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' });
  let pdf: RelatorioPdf | null = null;

  try {
    await db.rpc('registrar_auditoria', { p_acao: `Exportação de dados (${formato.toUpperCase()})`, p_alvo: tipo, p_detalhe: null });
    const { data: turmas } = await db.from('turmas').select('id,nome');
    const turma = new Map((turmas ?? []).map(t => [t.id, t.nome]));
    let corpo = '';

    if (tipo === 'alunos') {
      const [painel, perfis] = await Promise.all([
        todas((a, b) => db.from('painel_alunos').select('*').order('nome').range(a, b)),
        todas((a, b) => db.from('profiles').select('id,matricula').eq('papel', 'aluno').range(a, b)),
      ]);
      const mat = new Map(perfis.map((p: any) => [p.id, p.matricula]));
      const sit = painel.map((a: any) => riscoDe(a.ultimo_estudo, a.min_semana, a.meta_semanal_min).rotulo);
      const med = mediaDe(painel.map((a: any) => a.media).filter((m: any) => typeof m === 'number'));
      pdf = { titulo: 'Alunos e desempenho', escola: ESCOLA, geradoEm, subtitulo: 'Estudo na semana atual, média nos simulados oficiais e situação de cada aluno.',
        kpis: [{ rotulo: 'Alunos', valor: String(painel.length) }, { rotulo: 'Média nos simulados', valor: med === null ? '-' : String(med) }, { rotulo: 'No ritmo', valor: String(sit.filter(x => x === 'No ritmo').length) }, { rotulo: 'Atenção', valor: String(sit.filter(x => x === 'Atenção').length) }, { rotulo: 'Em risco', valor: String(sit.filter(x => x === 'Em risco').length) }],
        colunas: [{ t: 'Aluno', w: 26 }, { t: 'Turma', w: 10 }, { t: 'Estudo na semana', w: 12, al: 'r' }, { t: 'Meta semanal', w: 10, al: 'r' }, { t: 'Média simulados', w: 11, al: 'r' }, { t: 'Último estudo', w: 15 }, { t: 'Situação', w: 11, tom: true }],
        linhas: painel.map((a: any, i: number) => [a.nome ?? '', String(turma.get(a.turma_id) ?? 'Sem turma'), hm(a.min_semana ?? 0), hm(a.meta_semanal_min ?? 0), String(a.media ?? '-'), a.ultimo_estudo ? sp(a.ultimo_estudo).slice(0, 10) : 'Nunca', sit[i]]) };
      corpo = csv(['Nome', 'Turma', 'Matrícula', 'Estudo na semana (min)', 'Meta semanal (min)', 'Média nos simulados', 'Último estudo', 'Situação'],
        painel.map((a: any) => [a.nome, turma.get(a.turma_id) ?? 'Sem turma', mat.get(a.id) ?? '', a.min_semana, a.meta_semanal_min, a.media ?? '', sp(a.ultimo_estudo), riscoDe(a.ultimo_estudo, a.min_semana, a.meta_semanal_min).rotulo]));
    }

    if (tipo === 'simulados') {
      const perfis = await todas((a, b) => db.from('profiles').select('id,nome,turma_id').eq('papel', 'aluno').range(a, b));
      const quem = new Map(perfis.map((p: any) => [p.id, p]));
      const base = (cols: string) => todas((a, b) => db.from('tentativas').select(cols).not('finalizada_em', 'is', null).order('finalizada_em', { ascending: false }).range(a, b));
      let tent: any[]; let comSaidas = true;
      try { tent = await base('id,aluno_id,treino,nota,acertos,total,iniciada_em,finalizada_em,saidas,fora_seg,simulados(titulo)'); }
      catch { comSaidas = false; tent = await base('id,aluno_id,treino,nota,acertos,total,iniciada_em,finalizada_em,simulados(titulo)'); }
      const ofic = tent.filter((t: any) => !t.treino && typeof t.nota === 'number');
      const MAXP = 400;
      pdf = { titulo: 'Simulados feitos', escola: ESCOLA, geradoEm, subtitulo: 'Entregas mais recentes. Treinos livres não têm nota oficial.',
        kpis: [{ rotulo: 'Entregas oficiais', valor: String(tent.filter((t: any) => !t.treino).length) }, { rotulo: 'Média das notas', valor: String(mediaDe(ofic.map((t: any) => t.nota)) ?? '-') }, { rotulo: 'Treinos livres', valor: String(tent.filter((t: any) => t.treino).length) }, { rotulo: 'Alunos que fizeram', valor: String(new Set(tent.map((t: any) => t.aluno_id)).size) }],
        colunas: [{ t: 'Aluno', w: 22 }, { t: 'Turma', w: 9 }, { t: 'Simulado', w: 26 }, { t: 'Tipo', w: 8 }, { t: 'Nota', w: 7, al: 'r' }, { t: 'Acertos', w: 9, al: 'r' }, { t: 'Entrega', w: 16 }],
        linhas: tent.slice(0, MAXP).map((t: any) => { const q: any = quem.get(t.aluno_id); return [q?.nome ?? '', String(turma.get(q?.turma_id) ?? 'Sem turma'), t.simulados?.titulo ?? '', t.treino ? 'Treino' : 'Oficial', t.treino ? '-' : String(t.nota ?? '-'), `${t.acertos ?? 0}/${t.total ?? 0}`, sp(t.finalizada_em).replace(',', '')]; }),
        nota: tent.length > MAXP ? `Mostrando as ${MAXP} entregas mais recentes de ${tent.length}. A planilha (CSV) traz todas.` : undefined };
      const cab = ['Aluno', 'Turma', 'Simulado', 'Tipo', 'Nota (0-1000)', 'Acertos', 'Total de questões', 'Início', 'Entrega', ...(comSaidas ? ['Saídas da tela', 'Minutos fora da tela'] : [])];
      corpo = csv(cab, tent.map((t: any) => {
        const p: any = quem.get(t.aluno_id);
        return [p?.nome ?? '', turma.get(p?.turma_id) ?? 'Sem turma', t.simulados?.titulo ?? '', t.treino ? 'Treino' : 'Oficial', t.treino ? '' : t.nota ?? '', t.acertos ?? '', t.total ?? '', sp(t.iniciada_em), sp(t.finalizada_em),
          ...(comSaidas ? [t.saidas ?? 0, Math.round((t.fora_seg ?? 0) / 60)] : [])];
      }));
    }

    if (tipo === 'estudo') {
      const desde = new Date(Date.now() - 120 * 86400000).toISOString();
      const [perfis, sess] = await Promise.all([
        todas((a, b) => db.from('profiles').select('id,nome,turma_id').eq('papel', 'aluno').range(a, b)),
        todas((a, b) => db.from('sessoes_estudo').select('aluno_id,minutos,origem,feito_em').gte('feito_em', desde).order('feito_em', { ascending: false }).range(a, b)),
      ]);
      const quem = new Map(perfis.map((p: any) => [p.id, p]));
      const origem: Record<string, string> = { foco: 'Bloco de foco', simulado: 'Simulado', aula: 'Aula ou apostila' };
      const por = new Map<string, { total: number; d30: number; dias: Set<string>; n: number }>();
      const lim30 = Date.now() - 30 * 86400000;
      sess.forEach((x: any) => { const c = por.get(x.aluno_id) ?? { total: 0, d30: 0, dias: new Set<string>(), n: 0 }; c.total += x.minutos ?? 0; if (new Date(x.feito_em).getTime() >= lim30) c.d30 += x.minutos ?? 0; c.dias.add(String(x.feito_em).slice(0, 10)); c.n++; por.set(x.aluno_id, c); });
      const alunosL = perfis.map((q: any) => ({ q, c: por.get(q.id) })).sort((a: any, b: any) => (b.c?.total ?? 0) - (a.c?.total ?? 0));
      const totalMin = sess.reduce((n: number, x: any) => n + (x.minutos ?? 0), 0);
      pdf = { titulo: 'Tempo de estudo (120 dias)', escola: ESCOLA, geradoEm, subtitulo: 'Soma do tempo estudado por aluno nos últimos 120 dias, do maior para o menor.',
        kpis: [{ rotulo: 'Tempo total', valor: hm(totalMin) }, { rotulo: 'Alunos que estudaram', valor: `${por.size} de ${perfis.length}` }, { rotulo: 'Média por aluno', valor: hm(perfis.length ? totalMin / perfis.length : 0) }, { rotulo: 'Sessões', valor: String(sess.length) }],
        colunas: [{ t: 'Aluno', w: 28 }, { t: 'Turma', w: 12 }, { t: 'Total (120 dias)', w: 15, al: 'r' }, { t: 'Últimos 30 dias', w: 15, al: 'r' }, { t: 'Dias com estudo', w: 14, al: 'r' }, { t: 'Sessões', w: 10, al: 'r' }],
        linhas: alunosL.map(({ q, c }: any) => [q.nome ?? '', String(turma.get(q.turma_id) ?? 'Sem turma'), hm(c?.total ?? 0), hm(c?.d30 ?? 0), String(c?.dias.size ?? 0), String(c?.n ?? 0)]),
        nota: 'A planilha (CSV) traz cada sessão de estudo, com data e origem.' };
      corpo = csv(['Aluno', 'Turma', 'Origem', 'Minutos', 'Data'],
        sess.map((s: any) => { const p: any = quem.get(s.aluno_id); return [p?.nome ?? '', turma.get(p?.turma_id) ?? 'Sem turma', origem[s.origem] ?? s.origem, s.minutos, sp(s.feito_em)]; }));
    }

    const dia = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
    if (formato === 'pdf' && pdf) {
      const bytes = await gerarPdf(pdf);
      return new NextResponse(Buffer.from(bytes), { headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="avanca-enem-${tipo}-${dia}.pdf"`,
        'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
      } });
    }
    return new NextResponse(corpo, { headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="avanca-enem-${tipo}-${dia}.csv"`,
      'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
    } });
  } catch {
    return new NextResponse('Não foi possível gerar o arquivo agora. Tente de novo.', { status: 500 });
  }
}
