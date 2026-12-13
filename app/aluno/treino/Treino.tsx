'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { ContaAte, ConfeteUmaVez } from '@/components/Animados';
import { iniciarTreino, responderTreino, finalizarTreino, type TreinoSessao, type TreinoQ } from '@/lib/acoes/aluno';

const L = 'ABCDEF';
type Hist = { id: string; quando: string; total: number; acertos: number };
type Fim = { acertos: number; respondidas: number; total: number; xp: number };
const data = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

export function Treino({ historico }: { historico: Hist[] }) {
  const [s, setS] = useState<TreinoSessao | null>(null);
  const [qs, setQs] = useState<TreinoQ[]>([]);
  const [i, setI] = useState(0);
  const [env, setEnv] = useState(false);
  const [erro, setErro] = useState('');
  const [fim, setFim] = useState<Fim | null>(null);
  const topo = useRef<HTMLDivElement>(null);

  const comecar = async () => {
    if (env) return; setEnv(true); setErro('');
    const r = await iniciarTreino(10);
    setEnv(false);
    if (!r.ok || !r.sessao) { setErro(r.erro ?? 'Não foi possível montar o treino agora.'); return; }
    const lista = [...r.sessao.questoes].sort((a, b) => a.ordem - b.ordem);
    setS(r.sessao); setQs(lista); setFim(null);
    const prox = lista.findIndex(q => q.resultado === null); setI(prox < 0 ? 0 : prox);
  };

  const marcar = async (k: number) => {
    if (!s || env) return; const q = qs[i]; if (!q || q.resultado) return;
    setEnv(true); setErro('');
    const r = await responderTreino(s.sessao, q.id, k);
    setEnv(false);
    if (!r.ok || !r.resultado) { setErro(r.erro ?? 'Não foi possível registrar agora. Tente de novo.'); return; }
    setQs(qs.map((x, j) => (j === i ? { ...x, marcada: k, resultado: r.resultado! } : x)));
  };

  const concluir = async () => {
    if (!s || env) return; setEnv(true); setErro('');
    const r = await finalizarTreino(s.sessao);
    setEnv(false);
    if (!r.ok) { setErro(r.erro ?? 'Não foi possível concluir agora.'); return; }
    setFim({ acertos: r.acertos ?? 0, respondidas: r.respondidas ?? 0, total: r.total ?? qs.length, xp: r.xp ?? 0 });
  };

  const avancar = () => { if (i < qs.length - 1) setI(i + 1); else concluir(); };
  useEffect(() => { topo.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [i]);

  // Teclas 1 a 5 / A a E marcam; Enter ou → avança depois de responder.
  const teclas = useRef({ marcar, avancar, q: qs[i] });
  teclas.current = { marcar, avancar, q: qs[i] };
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const t = teclas.current; if (!t.q || e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.target as HTMLElement)?.closest?.('input,textarea,select')) return;
      const k = e.key.toLowerCase();
      if (!t.q.resultado) { const n = /^[1-6]$/.test(k) ? Number(k) - 1 : 'abcdef'.indexOf(k); if (n >= 0 && n < t.q.alternativas.length && k.length === 1) { t.marcar(n); e.preventDefault(); } }
      else if (k === 'enter' || k === 'arrowright') { t.avancar(); e.preventDefault(); }
    };
    document.addEventListener('keydown', f); return () => document.removeEventListener('keydown', f);
  }, []);

  if (fim && s) {
    const pct = fim.total ? Math.round(fim.acertos / fim.total * 100) : 0;
    return (
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'center', textAlign: 'center' }}>
        {pct >= 60 && <ConfeteUmaVez chave={`treino-${s.sessao}`} />}
        <h2 className="h2">{pct >= 80 ? 'Mandou muito bem!' : pct >= 50 ? 'Bom treino!' : 'Treino concluído'}</h2>
        <p style={{ fontSize: 32, fontWeight: 800 }} className="num"><ContaAte valor={fim.acertos} /> de {fim.total}</p>
        <p className="sub">{pct >= 80 ? 'Você domina bem esses assuntos.' : pct >= 50 ? 'Você está no caminho. Mais um treino fixa melhor.' : 'Errar faz parte. Revise o que errou e tente de novo, a gente reforça esses pontos.'}</p>
        {fim.xp > 0 ? <span className="pill">+{fim.xp} XP</span> : <p className="sub" style={{ fontSize: 13 }}>Responda pelo menos metade e acerte alguma questão para ganhar XP (limite diário de treino).</p>}
        <div className="row" style={{ flexWrap: 'wrap', justifyContent: 'center' }}>
          <button className="btn pri" onClick={() => { setS(null); setQs([]); setFim(null); comecar(); }} disabled={env}>Outro treino</button>
          <Link className="btn" href="/aluno/desempenho">Meu desempenho</Link>
          <Link className="btn" href="/aluno/erros">Caderno de erros</Link>
        </div>
        {erro && <p className="erro" role="alert">{erro}</p>}
      </div>
    );
  }

  if (!s) {
    return (
      <div className="stack">
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 className="h2">Como funciona</h2>
          <p className="sub">São 10 questões escolhidas pelo que você mais erra e pelo que ainda não viu. Você marca e já descobre se acertou, com a explicação. Nada aqui vale nota: é só para treinar.</p>
          <p className="sub" style={{ fontSize: 13 }}>Só entram questões que você já pode ver: as dos simulados que você já entregou e as do banco de treino. Atalhos: teclas 1 a 5 (ou A a E) marcam; Enter avança.</p>
          <div><button className="btn pri" onClick={comecar} disabled={env}>{env ? 'Montando seu treino…' : 'Começar treino'} <Icon n="right" s={14} /></button></div>
          {erro && <p className="erro" role="alert">{erro}</p>}
        </div>
        {historico.length > 0 && (
          <div className="card">
            <h2 className="h2">Seus últimos treinos</h2>
            <ul style={{ listStyle: 'none', padding: 0, margin: '10px 0 0', display: 'flex', flexDirection: 'column', gap: 8 }}>
              {historico.map(h => <li key={h.id} className="row sb"><span className="sub num">{data(h.quando)}</span><b className="num">{h.acertos} de {h.total}</b></li>)}
            </ul>
          </div>
        )}
      </div>
    );
  }

  const q = qs[i]; const resp = qs.filter(x => x.resultado).length; const r = q?.resultado;
  if (!q) return <div className="card"><div className="empty">Este treino não tem questões.</div></div>;
  return (
    <div ref={topo} className="stack">
      {s.foco.length > 0 && i === 0 && !r && <p className="note">Foco deste treino: {s.foco.map(f => f.nome).join(' · ')}.</p>}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="row sb"><span className="sub num">Questão {i + 1} de {qs.length}</span>{q.competencia && <span className="pill">{q.competencia}</span>}</div>
        <div className="pb" role="progressbar" aria-valuemin={0} aria-valuemax={qs.length} aria-valuenow={resp}><i style={{ width: `${resp / qs.length * 100}%` }} /></div>
        <p style={{ fontSize: 17, textWrap: 'pretty', lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>{q.enunciado}</p>
        {q.imagem_url && <img className="qimg" src={q.imagem_url} alt="Imagem da questão" />}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {q.alternativas.map((o, k) => {
            const cls = r ? (k === r.gabarito ? ' right' : k === q.marcada ? ' wrong' : '') : '';
            return <button key={k} className={`alt${cls}`} disabled={!!r || env} onClick={() => marcar(k)}><span className="lt">{L[k]}</span><span>{o}</span></button>;
          })}
        </div>
        {r && (
          <div className="note" role="status" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <b>{r.correta ? 'Certo!' : `Resposta certa: ${L[r.gabarito]}`}</b>
            {r.comentario && <span style={{ whiteSpace: 'pre-wrap' }}>{r.comentario}</span>}
            {r.comentario_imagem_url && <img className="qimg" src={r.comentario_imagem_url} alt="Imagem da explicação" />}
          </div>
        )}
        {erro && <p className="erro" role="alert">{erro}</p>}
        <div className="row sb">
          <span className="sub num">{resp} de {qs.length} respondidas</span>
          {r && <button className="btn pri" onClick={avancar} disabled={env}>{i < qs.length - 1 ? <>Próxima <Icon n="right" s={14} /></> : env ? 'Concluindo…' : 'Concluir treino'}</button>}
        </div>
      </div>
    </div>
  );
}
