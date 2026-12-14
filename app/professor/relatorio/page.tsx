import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { exigirPerfil } from '@/lib/sessao';
import { turmasVisiveis } from '@/lib/escopo';
import { riscoDe } from '@/lib/risco';
import { qs, normalizarSP } from '@/lib/consulta';
import { Icon } from '@/components/Icon';
import { Exportar, GraficoAluno, GraficoTurma, type LinhaAluno } from '@/components/RelatorioGrafico';

export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const dataHoje = () => new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: 'long', year: 'numeric' });
const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'relatorio';

// Relatório de desempenho para exportar: por turma (todos os alunos) ou por aluno. PDF pela impressão do navegador e PNG pelo botão.
export default async function Relatorio({ searchParams }: { searchParams: Promise<{ turma?: string; aluno?: string }> }) {
  const sp = normalizarSP(await searchParams);
  const { perfil, db } = await exigirPerfil();
  if (perfil.papel === 'aluno') redirect('/aluno');
  const { data: turmasV } = await turmasVisiveis(db, perfil);
  const turmas = turmasV ?? [];
  const permitida = (id: string | null | undefined) => !!id && turmas.some(t => t.id === id);
  const data = dataHoje();

  // ---- Relatório de um aluno ----
  if (sp.aluno) {
    if (!UUID.test(sp.aluno)) notFound();
    const { data: a } = await db.from('painel_alunos').select('*').eq('id', sp.aluno).maybeSingle();
    if (!a || !permitida(a.turma_id)) notFound();
    const [{ data: prog }, { data: itens }, { data: tent }, { data: reds }] = await Promise.all([
      db.from('progresso').select('item_id,concluido_em').eq('aluno_id', a.id),
      db.from('itens').select('id,item_turmas!inner(turma_id),modulos(disciplinas(nome))').eq('publicado', true).eq('item_turmas.turma_id', a.turma_id),
      db.from('tentativas').select('id,nota,treino,finalizada_em,simulados(titulo)').eq('aluno_id', a.id).not('finalizada_em', 'is', null).order('finalizada_em', { ascending: false }).limit(8),
      db.from('redacoes').select('id,nota,status,redacao_temas(titulo)').eq('aluno_id', a.id).order('atualizado_em', { ascending: false }).limit(5),
    ]);
    const feitos = new Set((prog ?? []).filter((p: any) => p.concluido_em).map((p: any) => p.item_id));
    const por = new Map<string, { t: number; f: number }>();
    (itens ?? []).forEach((i: any) => { const n = i.modulos?.disciplinas?.nome ?? 'Outros'; const c = por.get(n) ?? { t: 0, f: 0 }; c.t++; if (feitos.has(i.id)) c.f++; por.set(n, c); });
    const r = riscoDe(a.ultimo_estudo, a.min_semana, a.meta_semanal_min);
    const nomeTurma = turmas.find(t => t.id === a.turma_id)?.nome ?? 'Sem turma';
    const voltar = '/professor/relatorio' + qs({ turma: a.turma_id });
    return (
      <>
        <div className="row sb no-print"><Link href={voltar} className="btn sm"><Icon n="left" s={14} /> Relatório da turma</Link><a href={`/api/ficha?aluno=${a.id}`} className="btn sm pri" download>Ficha do aluno (PDF)</a></div>
        <div className="row sb no-print" style={{ flexWrap: 'wrap', gap: 12 }}>
          <div><h1 className="h1">Relatório de {a.nome}</h1><p className="sub">Baixe como imagem ou salve em PDF para enviar ou imprimir.</p></div>
          <Exportar alvo="grafico-relatorio" arquivo={`relatorio-${slug(a.nome)}`} />
        </div>
        <GraficoAluno id="grafico-relatorio" data={data} d={{
          nome: a.nome, turma: nomeTurma, min: a.min_semana, meta: a.meta_semanal_min, media: a.media, nivel: r.nivel, rotulo: r.rotulo, motivo: r.motivo,
          simulados: (tent ?? []).map((t: any) => ({ titulo: t.simulados?.titulo ?? 'Simulado', nota: t.nota ?? 0, treino: !!t.treino })),
          disciplinas: [...por.entries()].map(([nome, c]) => ({ nome, feitos: c.f, total: c.t })),
          redacoes: (reds ?? []).map((x: any) => ({ titulo: x.redacao_temas?.titulo ?? 'Redação', nota: x.status === 'corrigida' ? x.nota : null })),
        }} />
      </>
    );
  }

  // ---- Relatório de uma turma ----
  if (!turmas.length) {
    return (
      <>
        <div><h1 className="h1">Relatório de desempenho</h1><p className="sub">Você ainda não tem turmas vinculadas. Peça à gestão para vincular suas turmas.</p></div>
      </>
    );
  }
  const turma = turmas.find(t => t.id === sp.turma) ?? turmas[0];
  const { data: alunos } = await db.from('painel_alunos').select('*').eq('turma_id', turma.id).order('nome');
  const lista = (alunos ?? []) as any[];
  const linhas: LinhaAluno[] = lista.map(a => {
    const r = riscoDe(a.ultimo_estudo, a.min_semana, a.meta_semanal_min);
    return { nome: a.nome, min: a.min_semana, meta: a.meta_semanal_min, media: a.media, nivel: r.nivel, rotulo: r.rotulo };
  });
  return (
    <>
      <div className="row sb no-print" style={{ flexWrap: 'wrap', gap: 12 }}>
        <div><h1 className="h1">Relatório de desempenho</h1><p className="sub">Escolha a turma, confira o gráfico e exporte como imagem ou PDF.</p></div>
        <span className="row no-print"><a href={`/api/ficha?turma=${turma.id}`} className="btn sm" download>Fichas da turma (PDF)</a><Exportar alvo="grafico-relatorio" arquivo={`relatorio-${slug(turma.nome)}`} /></span>
      </div>
      <div className="tabs no-print" role="tablist">
        {turmas.map(t => <Link key={t.id} scroll={false} className={t.id === turma.id ? 'on' : ''} href={'/professor/relatorio' + qs({ turma: t.id })}>{t.nome}</Link>)}
      </div>
      <GraficoTurma id="grafico-relatorio" titulo={turma.nome} data={data} linhas={linhas} />
      {lista.length > 0 && (
        <div className="card no-print">
          <h2 className="h2">Relatório individual</h2>
          <p className="sub" style={{ margin: '4px 0 10px' }}>Escolha um aluno para gerar o relatório só dele.</p>
          <div className="tabs" role="list">
            {lista.map(a => <Link key={a.id} role="listitem" href={'/professor/relatorio' + qs({ aluno: a.id })}>{a.nome}</Link>)}
          </div>
        </div>
      )}
    </>
  );
}
