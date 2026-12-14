import Link from 'next/link';
import { exigirPerfil } from '@/lib/sessao';
import { carregarTrilhas, fila, semanaAtual, iconeTipo } from '@/lib/trilha';
import { Icon } from '@/components/Icon';
import { Pb, Pill, fmtMin, fmtPrazo, saudacao, primeiroNome } from '@/components/ui';
import { LinhaItem, hrefItem, tituloItem } from '@/components/Linha';
import { carregarGamificacao } from '@/lib/gamificacao';
import { CartaoJornada } from '@/components/Gamificacao';

export const dynamic = 'force-dynamic';

export default async function Hoje() {
  const { perfil, db } = await exigirPerfil('aluno');
  const [{ disciplinas }, { data: sess }, { data: tent }, { data: reds }, { data: turma }] = await Promise.all([
    carregarTrilhas(db, perfil),
    db.from('sessoes_estudo').select('minutos,feito_em').eq('aluno_id', perfil.id).gte('feito_em', new Date(Date.now() - 8 * 86400000).toISOString()),
    db.from('tentativas').select('nota,simulados(disciplina_id)').eq('aluno_id', perfil.id).eq('treino', false).not('finalizada_em', 'is', null),
    db.from('redacoes').select('id,tema_id,status,nota,redacao_temas(titulo)').eq('aluno_id', perfil.id).eq('status', 'corrigida').order('corrigida_em', { ascending: false }).limit(1),
    perfil.turma_id ? db.from('turmas').select('nome').eq('id', perfil.turma_id).single() : Promise.resolve({ data: null }),
  ]);
  // Mural de avisos (tolerante: se a migração 0020 não foi rodada, a consulta falha e nada aparece).
  const { data: avs } = await db.from('avisos').select('id,titulo,texto,created_at').gte('created_at', new Date(Date.now() - 30 * 86400000).toISOString()).order('created_at', { ascending: false }).limit(3);
  const { resumo: xp, mvp } = await carregarGamificacao(db);   // null se a migração 0022 ainda não foi rodada
  const q = fila(disciplinas);
  const cur = q.find(x => x.pct && !x.concluido) ?? q[0];
  const simPend = q.find(x => x.tipo === 'sim');
  const sem = semanaAtual(sess ?? []);
  const meta = perfil.meta_semanal_min, pc = Math.min(100, Math.round((sem.total / meta) * 100));
  const hojeMin = sem.dias[sem.hoje] ?? 0;
  const grupos: [string, typeof q][] = [
    ['Para hoje', q.filter(x => !x.prazo || ['hoje', 'atrasada'].includes(fmtPrazo(x.prazo)))],
    ['Próximos dias', q.filter(x => x.prazo && !['hoje', 'atrasada'].includes(fmtPrazo(x.prazo)))],
  ];
  const dn = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
  const porDisc = new Map<string, number[]>();
  for (const t of (tent ?? []) as any[]) { const k = t.simulados?.disciplina_id; if (k) porDisc.set(k, [...(porDisc.get(k) ?? []), t.nota]); }
  const media = (id: string) => { const n = porDisc.get(id); return n ? Math.round(n.reduce((a, b) => a + b, 0) / n.length / 10) : null; };
  const desempenho = disciplinas.filter(d => porDisc.has(d.id)).map(d => [d.nome, media(d.id)!] as const);
  const nivel = (p: number) => (p >= 75 ? ['Forte', 'ok'] : p >= 60 ? ['Médio', 'wip'] : ['Revisar', 'warn']);
  const todos = disciplinas.flatMap(d => d.itens);
  const feitos = todos.filter(i => i.concluido).length;
  const geral = todos.length ? Math.round((feitos / todos.length) * 100) : 0;
  const atrasadas = q.filter(x => x.prazo && fmtPrazo(x.prazo) === 'atrasada').length;
  const mediaGeral = desempenho.length ? Math.round(desempenho.reduce((a, b) => a + b[1], 0) / desempenho.length) : null;
  const red = reds?.[0] as any;
  const cores = ['c1', 'c5', 'c3', 'c4', 'c2'];

  const dataHoje = new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <>
      {!perfil.turma_id && <div className="note">Você ainda não está em uma turma, por isso as trilhas, os simulados e as redações da sua turma não aparecem. Peça à gestão da escola para te incluir em uma; assim que isso acontecer, tudo é liberado aqui.</div>}

      <header className="hj-top">
        <div>
          <p className="eyebrow">{saudacao()} · {dataHoje}</p>
          <h1 className="h1">{primeiroNome(perfil.nome)}, bons estudos!</h1>
        </div>
        <div className="chips2">
          {turma?.nome && <span className="pill">{turma.nome}</span>}
          <span className={`pill ${atrasadas ? 'warn' : 'ok'}`}>{atrasadas ? `${atrasadas} atrasada${atrasadas > 1 ? 's' : ''}` : 'Em dia'}</span>
        </div>
      </header>

      {(avs ?? []).length > 0 && (
        <section className="hj-avisos" aria-label="Avisos da escola">
          {(avs as any[]).map(a => (
            <div key={a.id} className="hj-aviso">
              <span className="hj-aviso-ic"><Icon n="bell" s={16} /></span>
              <div><b>{a.titulo}</b> <small>{new Date(a.created_at).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: 'short' })}</small>
                <p>{a.texto}</p></div>
            </div>
          ))}
        </section>
      )}

      <div className="hj">
        <section className="hj-hero" aria-label="Próximo passo">
          <p className="hj-hero-k">{cur ? (cur.pct ? 'Continue de onde parou' : 'Seu próximo passo') : 'Tudo em dia'}</p>
          <h2 className="hj-hero-t">{cur ? tituloItem(cur) : 'Nada pendente por enquanto'}</h2>
          <p className="hj-hero-m">{cur ? `${cur.disciplina} · ${cur.minutos} min${cur.pct ? ` · ${cur.pct}% feito` : ''}` : 'Aproveite para revisar uma aula na biblioteca ou fazer um treino.'}</p>
          {cur && q.find(x => x.id !== cur.id) ? <p className="hj-hero-n"><Icon n="right" s={14} /> A seguir: {tituloItem(q.find(x => x.id !== cur.id)!)}</p> : null}
          <div className="hj-hero-pb"><div className="row sb"><span>Progresso geral nas trilhas</span><b>{geral}%</b></div><div className="hj-pb"><i style={{ width: `${geral}%` }} /></div></div>
          <div className="hj-hero-bt">
            {cur
              ? <Link href={hrefItem(cur)} className="btn hj-cta"><Icon n={iconeTipo[cur.tipo]} s={16} /> {cur.pct ? 'Continuar' : 'Começar'}</Link>
              : <Link href="/aluno/biblioteca" className="btn hj-cta"><Icon n="book" s={16} /> Abrir a biblioteca</Link>}
          </div>
        </section>

        <section className="card hj-sem" aria-label="Sua semana">
          <div className="row sb"><h2 className="h2">Sua semana</h2><Pill tone={pc >= 100 ? 'ok' : 'wip'}>{pc}% da meta</Pill></div>
          <div className="row sb" style={{ margin: '12px 0 8px', alignItems: 'baseline' }}><b style={{ fontSize: 24, fontWeight: 700 }}>{fmtMin(sem.total)}</b><span className="sub">{pc >= 100 ? 'Meta batida!' : `faltam ${fmtMin(Math.max(0, meta - sem.total))} de ${fmtMin(meta)}`}</span></div>
          <Pb p={pc} cls={pc >= 100 ? 'ok' : ''} />
          <div className="week">
            {sem.dias.map((m, i) => { const n = Math.min(4, Math.ceil(m / 15)); return (
              <div key={i} className={`wd${i === sem.hoje ? ' today' : ''}`}><div className="st" title={`${m} min`}>{[3, 2, 1, 0].map(k => <i key={k} className={k < n ? 'on' : ''} />)}</div><small>{dn[i]}</small></div>
            ); })}
          </div>
          <Link href="/aluno/foco" className="btn block"><Icon n="timer" s={16} /> Iniciar bloco de foco</Link>
        </section>

        <div className="hj-kpis">
          <div className="hj-kpi"><span className="hj-kpi-ic"><Icon n="timer" s={18} /></span><div><small>Estudo hoje</small><b>{fmtMin(hojeMin)}</b></div></div>
          <div className="hj-kpi"><span className="hj-kpi-ic"><Icon n="cal" s={18} /></span><div><small>Esta semana</small><b>{fmtMin(sem.total)}</b></div></div>
          <div className="hj-kpi"><span className="hj-kpi-ic"><Icon n="route" s={18} /></span><div><small>Etapas feitas</small><b>{feitos}<em> de {todos.length}</em></b></div></div>
          <div className="hj-kpi"><span className="hj-kpi-ic"><Icon n="trend" s={18} /></span><div><small>Média nos simulados</small><b>{mediaGeral === null ? '—' : `${mediaGeral}%`}</b></div></div>
        </div>

        <div className="stack hj-main">
          <div className="card">
            <div className="row sb"><h2 className="h2">Sua fila de estudo</h2><Link href="/aluno/trilhas" className="lnk">Ver trilhas</Link></div>
            {q.length === 0 && <div className="empty">Nada na fila por enquanto.</div>}
            {grupos.filter(g => g[1].length).map(g => (
              <div key={g[0]}><div className="gl">{g[0]}</div><div className="list">{g[1].map(x => <LinhaItem key={x.id} it={x} disc={disciplinas.find(d => d.id === x.disciplina_id)!} />)}</div></div>
            ))}
          </div>
          <div className="card">
            <div className="row sb"><h2 className="h2">Minhas disciplinas</h2><Link href="/aluno/trilhas" className="lnk">Ver todas</Link></div>
            {disciplinas.length === 0 && <div className="empty">Ainda não há disciplinas liberadas para a sua turma.</div>}
            <div className="dl">
              {disciplinas.map((d, i) => {
                const f = d.itens.filter(x => x.concluido).length, p = d.itens.length ? Math.round((f / d.itens.length) * 100) : 0, m = media(d.id), prox = d.itens.find(x => x.estado === 'now');
                return (
                  <Link key={d.id} href="/aluno/trilhas" className="dr">
                    <span className={`dl-av ${cores[i % 5]}`}>{d.nome[0]}</span>
                    <div className="dr-t"><b>{d.nome}</b><small>{prox ? `Próxima: ${prox.titulo}` : f === d.itens.length ? 'Disciplina concluída' : d.area}</small></div>
                    <div className="dr-s"><span><b>{f}/{d.itens.length}</b><small>etapas</small></span><span><b>{m === null ? '—' : `${m}%`}</b><small>média</small></span></div>
                    <div className="dr-p"><Pb p={p} cls={p >= 100 ? 'ok' : ''} /><small>{p}%</small></div>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>

        <aside className="stack hj-side">
          {xp && <CartaoJornada resumo={xp} mvp={mvp} nome={primeiroNome(perfil.nome)} aluno={perfil.id} />}
          <div className="card">
            <h2 className="h2">Para praticar</h2>
            <div className="hj-pr">
              <Link href={simPend ? hrefItem(simPend) : '/aluno/simulados'} className="hj-pr-i">
                <span className="hj-pr-ic"><Icon n="exam" s={18} /></span>
                <span className="hj-pr-t"><b>{simPend ? simPend.titulo : 'Simulados'}</b><small>{simPend ? `Liberado · ${simPend.disciplina} · ${simPend.minutos} min` : 'Veja os simulados da sua turma'}</small></span>
                <Icon n="right" s={16} />
              </Link>
              <Link href="/aluno/treino" className="hj-pr-i">
                <span className="hj-pr-ic"><Icon n="bolt" s={18} /></span>
                <span className="hj-pr-t"><b>Treino inteligente</b><small>Questões escolhidas pelo que você mais erra</small></span>
                <Icon n="right" s={16} />
              </Link>
              <Link href={red ? `/aluno/redacao/${red.tema_id}` : '/aluno/redacao'} className="hj-pr-i">
                <span className="hj-pr-ic"><Icon n="pen" s={18} /></span>
                <span className="hj-pr-t"><b>{red ? red.redacao_temas?.titulo : 'Redação'}</b><small>{red ? `Corrigida · nota ${red.nota} · ver correção` : 'Escolha um tema e envie para correção'}</small></span>
                <Icon n="right" s={16} />
              </Link>
            </div>
          </div>
          <div className="card">
            <div className="row sb"><h2 className="h2">Desempenho</h2><span className="sub" style={{ fontSize: 13 }}>nos simulados</span></div>
            {desempenho.length === 0 ? (
              <div className="vz"><span className="vz-ic"><Icon n="exam" s={26} /></span><b>Sem dados ainda</b><small>Faça seu primeiro simulado e veja aqui como você está em cada disciplina.</small><Link href="/aluno/simulados" className="btn sm">Ver simulados</Link></div>
            ) : (
              <div style={{ marginTop: 8 }}>{desempenho.map(([n, p]) => { const l = nivel(p); return <div key={n} className="perf"><span>{n}</span><Pb p={p} cls={l[1] === 'ok' ? 'ok' : ''} /><span className={`pill ${l[1]}`}>{l[0]}</span></div>; })}</div>
            )}
          </div>
        </aside>
      </div>
    </>
  );
}
