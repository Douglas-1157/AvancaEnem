import Link from 'next/link';
import { notFound } from 'next/navigation';
import { exigirPerfil } from '@/lib/sessao';
import { riscoDe } from '@/lib/risco';
import { Icon } from '@/components/Icon';
import { Av, Pb, fmtMin } from '@/components/ui';
import { Painel, pct, type Analise } from '@/components/Desempenho';

export const dynamic = 'force-dynamic';

export default async function Aluno({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { perfil, db } = await exigirPerfil();
  const { data: a } = await db.from('painel_alunos').select('*').eq('id', id).maybeSingle();
  if (!a) notFound();
  const [{ data: prog }, { data: itens }, { data: tent }, { data: reds }, { data: turma }] = await Promise.all([
    db.from('progresso').select('item_id,concluido_em').eq('aluno_id', id),
    db.from('itens').select('id,item_turmas!inner(turma_id),modulos(disciplinas(nome))').eq('publicado', true).eq('item_turmas.turma_id', a.turma_id ?? ''),
    db.from('tentativas').select('id,nota,treino,finalizada_em,simulados(titulo)').eq('aluno_id', id).not('finalizada_em', 'is', null).order('finalizada_em', { ascending: false }).limit(8),
    db.from('redacoes').select('id,nota,status,redacao_temas(titulo)').eq('aluno_id', id).order('atualizado_em', { ascending: false }).limit(5),
    a.turma_id ? db.from('turmas').select('nome').eq('id', a.turma_id).single() : Promise.resolve({ data: null }),
  ]);
  // Saídas da tela nos simulados (coluna da migração 0017): consulta à parte para não quebrar a página se ainda não existir.
  const saidasDe = new Map<string, { saidas: number; fora_seg: number }>();
  if (tent?.length) {
    const { data: sd } = await db.from('tentativas').select('id,saidas,fora_seg').in('id', tent.map((t: any) => t.id));
    (sd ?? []).forEach((x: any) => saidasDe.set(x.id, x));
  }
  // Análise por questão/competência (migração 0027): tolerante, não quebra a página se ainda não existir.
  const { data: an } = await db.rpc('desempenho_do_aluno', { p_aluno: id });
  const analise = (an ?? null) as Analise | null;
  const feitos = new Set((prog ?? []).filter(p => p.concluido_em).map(p => p.item_id));
  const por = new Map<string, { t: number; f: number }>();
  (itens ?? []).forEach((i: any) => { const n = i.modulos?.disciplinas?.nome ?? '—'; const c = por.get(n) ?? { t: 0, f: 0 }; c.t++; if (feitos.has(i.id)) c.f++; por.set(n, c); });
  const r = riscoDe(a.ultimo_estudo, a.min_semana, a.meta_semanal_min);
  return (
    <>
      <div className="row sb"><Link href={perfil.papel === 'gestao' ? '/gestao/turmas?aba=acomp' : '/professor'} className="btn sm"><Icon n="left" s={14} /> Voltar</Link><span className="row"><a href={`/api/ficha?aluno=${a.id}`} className="btn sm pri" download>Ficha do aluno (PDF)</a><Link href={`/professor/relatorio?aluno=${a.id}`} className="btn sm">Relatório (PDF/imagem)</Link></span></div>
      <div className="row sb"><div className="row"><Av nome={a.nome} /><div><h1 className="h1">{a.nome}</h1><p className="sub">{(turma as any)?.nome ?? 'Sem turma'} · {r.motivo}</p></div></div><span className={`pill ${r.nivel}`}>{r.rotulo}</span></div>
      <div className="facts"><div className="fact"><small>Estudo na semana</small><b>{fmtMin(a.min_semana)}</b></div><div className="fact"><small>Meta semanal</small><b>{fmtMin(a.meta_semanal_min)}</b></div><div className="fact"><small>Média nos simulados</small><b>{a.media ?? '–'}</b></div></div>
      {analise && analise.respondidas > 0 && <><h2 className="h2" style={{ marginTop: 8 }}>Desempenho nas questões · acerto geral {pct(analise.acertos, analise.respondidas)}%</h2><Painel a={analise} /></>}
      <div className="cols">
        <div className="card"><h2 className="h2">Progresso por disciplina</h2>{por.size ? [...por.entries()].map(([n, c]) => <div key={n} style={{ marginTop: 14 }}><div className="row sb" style={{ marginBottom: 6 }}><span>{n}</span><span className="num sub">{c.f} de {c.t}</span></div><Pb p={(c.f / c.t) * 100} /></div>) : <div className="empty" style={{ marginTop: 10 }}>Sem conteúdo publicado para a turma.</div>}</div>
        <div className="stack">
          <div className="card"><h2 className="h2">Simulados</h2><div className="list" style={{ marginTop: 6 }}>{tent?.length ? tent.map((t: any) => <div key={t.id} className="li"><div className="tx"><b>{t.simulados?.titulo}{t.treino ? ' (treino)' : ''}</b><small>{new Date(t.finalizada_em).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}{(saidasDe.get(t.id)?.saidas ?? 0) > 0 ? ` · saiu da tela ${saidasDe.get(t.id)!.saidas}x (${Math.max(1, Math.round(saidasDe.get(t.id)!.fora_seg / 60))} min fora)` : ''}</small></div><b className="mono">{t.nota}</b></div>) : <div className="empty">Nenhum simulado feito.</div>}</div></div>
          <div className="card"><h2 className="h2">Redações</h2><div className="list" style={{ marginTop: 6 }}>{reds?.length ? reds.map((x: any) => <Link key={x.id} href={`/professor/redacoes/${x.id}`} className="li"><div className="tx"><b>{x.redacao_temas?.titulo}</b><small>{x.status}</small></div>{x.status === 'corrigida' && <b className="mono">{x.nota}</b>}</Link>) : <div className="empty">Nenhuma redação.</div>}</div></div>
        </div>
      </div>
    </>
  );
}
