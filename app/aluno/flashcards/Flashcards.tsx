'use client';
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { apagarCartao, criarCartao, revisarCartao } from '@/lib/acoes/aluno';

export type Cartao = { id: string; materia: string | null; frente: string; verso: string; caixa: number; proxima: string };

const CAIXAS = ['Novo', '1 dia', '3 dias', '1 semana', 'Dominado'];
// Só tons que mantêm o texto branco legível (contraste mínimo 4,5:1) sobre o cartão.
const MATIZES = [220, 262, 300, 335, 355, 20, 175, 150];
const matiz = (m: string | null) => { let h = 0; for (const c of m ?? 'geral') h = (h * 31 + c.charCodeAt(0)) % 997; return MATIZES[h % MATIZES.length]; };

function Confete() {
  const pecas = useMemo(() => Array.from({ length: 36 }, (_, i) => ({ i, x: Math.random() * 100, d: 1.8 + Math.random() * 1.6, a: Math.random() * 0.6, r: Math.random() * 720 - 360, h: Math.floor(Math.random() * 360) })), []);
  return <div className="fc-confete" aria-hidden>{pecas.map(p => <i key={p.i} style={{ left: `${p.x}%`, animationDuration: `${p.d}s`, animationDelay: `${p.a}s`, background: `hsl(${p.h} 85% 60%)`, ['--r' as any]: `${p.r}deg` }} />)}</div>;
}

export function Flashcards({ cartoes, hoje }: { cartoes: Cartao[]; hoje: string }) {
  const router = useRouter();
  const [pend, iniciar] = useTransition();
  const [fila, setFila] = useState<Cartao[] | null>(null);
  const [i, setI] = useState(0);
  const [virado, setVirado] = useState(false);
  const [acertos, setAcertos] = useState(0);
  const [seguidas, setSeguidas] = useState(0); const [melhor, setMelhor] = useState(0);
  const [errados, setErrados] = useState<Cartao[]>([]);
  const [erro, setErro] = useState('');
  const [erroSalvar, setErroSalvar] = useState('');
  const cartaRef = useRef<HTMLButtonElement>(null); const erreiRef = useRef<HTMLButtonElement>(null); const fimRef = useRef<HTMLHeadingElement>(null);
  const [aberto, setAberto] = useState(false);
  const [frente, setFrente] = useState(''); const [verso, setVerso] = useState(''); const [materia, setMateria] = useState('');
  const devidos = cartoes.filter(c => c.proxima <= hoje);
  const porCaixa = CAIXAS.map((_, k) => cartoes.filter(c => c.caixa === k).length);

  function comecar(lista: Cartao[]) {
    setErroSalvar(''); setFila([...lista].sort(() => Math.random() - 0.5)); setI(0); setVirado(false); setAcertos(0); setSeguidas(0); setMelhor(0); setErrados([]);
  }
  const responder = useCallback((ok: boolean) => {
    if (!fila || i >= fila.length) return; const c = fila[i];
    iniciar(async () => { const r: any = await revisarCartao(c.id, ok); if (r && r.ok === false) setErroSalvar(r.erro ?? 'Não foi possível salvar esta revisão. Confira sua conexão.'); });
    if (ok) { setAcertos(a => a + 1); setSeguidas(s => { const n = s + 1; setMelhor(m => Math.max(m, n)); return n; }); }
    else { setSeguidas(0); setErrados(e => [...e, c]); }
    setVirado(false); setI(n => n + 1);
  }, [fila, i]);

  // teclado: espaço/enter vira o cartão; ← ou 1 = errei; → ou 2 = acertei
  useEffect(() => {
    if (!fila || i >= fila.length) return;
    const h = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const t = e.target as HTMLElement; if (t && /INPUT|TEXTAREA|SELECT/.test(t.tagName)) return;
      // Espaço/Enter só viram o cartão quando nada está focado; em links e botões (inclusive o próprio cartão) vale o comportamento normal.
      if ((e.key === ' ' || e.key === 'Enter') && t === document.body) { e.preventDefault(); setVirado(v => !v); }
      else if (virado && (e.key === 'ArrowLeft' || e.key === '1')) responder(false);
      else if (virado && (e.key === 'ArrowRight' || e.key === '2')) responder(true);
    };
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  }, [fila, i, virado, responder]);

  function salvar(e: React.FormEvent) {
    e.preventDefault(); setErro('');
    iniciar(async () => {
      const r = await criarCartao(frente, verso, materia);
      if (!r.ok) { setErro(r.erro ?? 'Não foi possível salvar.'); return; }
      setFrente(''); setVerso(''); router.refresh();
    });
  }
  const sair = () => { setFila(null); router.refresh(); };
  // Foco: novo cartão -> o cartão; resposta revelada -> botão "Errei"; fim da sessão -> título do resultado.
  useEffect(() => { if (fila && i < fila.length) cartaRef.current?.focus({ preventScroll: true }); if (fila && i >= fila.length) fimRef.current?.focus(); }, [fila, i]);
  useEffect(() => { if (virado) erreiRef.current?.focus({ preventScroll: true }); }, [virado]);

  if (fila) {
    const fim = i >= fila.length; const c = fila[i];
    const pct = fila.length ? Math.round((Math.min(i, fila.length) / fila.length) * 100) : 0;
    if (fim) {
      const taxa = fila.length ? Math.round((acertos / fila.length) * 100) : 0;
      return (
        <div className="card fc-fim">
          {taxa >= 60 && <Confete />}
          <h2 className="h2" tabIndex={-1} ref={fimRef}>{taxa >= 80 ? 'Sessão incrível!' : taxa >= 50 ? 'Boa sessão!' : 'Sessão concluída!'}</h2>
          <div className="fc-stats">
            <div><b>{acertos}/{fila.length}</b><small>acertos</small></div>
            <div><b>{taxa}%</b><small>de aproveitamento</small></div>
            <div><b>{melhor}</b><small>{melhor === 1 ? 'seguida' : 'seguidas'} (recorde)</small></div>
          </div>
          {erroSalvar && <p className="erro" role="alert">{erroSalvar}</p>}
          <p className="sub">Os que você errou voltam hoje; os que acertou voltam mais para frente.</p>
          <div className="row" style={{ gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
            {errados.length > 0 && <button className="btn pri" onClick={() => comecar(errados)}>Rever os {errados.length} que errei</button>}
            <button className={'btn' + (errados.length ? '' : ' pri')} onClick={sair}>Voltar</button>
          </div>
        </div>
      );
    }
    return (
      <div className="fc-estudo" style={{ ['--h' as any]: matiz(c.materia) }}>
        <div className="fc-topo">
          <div className="fc-prog" role="progressbar" aria-valuemin={0} aria-valuemax={fila.length} aria-valuenow={i} aria-label="Progresso da sessão"><i style={{ width: `${pct}%` }} /></div>
          <small>{i + 1} de {fila.length}</small>
          {seguidas >= 2 && <span className="fc-seq" aria-live="polite">{seguidas} seguidas</span>}
          <button className="btn sm" onClick={sair}>Sair</button>
        </div>
        <div className="fc-palco">
          <div className="fc-cena">
            <button type="button" ref={cartaRef} className={'fc-carta' + (virado ? ' virado' : '')} onClick={() => setVirado(v => !v)} aria-label={virado ? 'Ver a pergunta' : 'Mostrar a resposta'}>
              <span className="fc-face fc-frente" aria-hidden={virado}>
                <small className="fc-mat">{c.materia ?? 'Pergunta'}</small>
                <span className="fc-txt">{c.frente}</span>
                <small className="fc-dica">Toque para virar</small>
              </span>
              <span className="fc-face fc-verso" aria-hidden={!virado}>
                <small className="fc-mat">Resposta</small>
                <span className="fc-txt">{c.verso}</span>
              </span>
            </button>
            <p className="sr-only" aria-live="polite">{virado ? `Resposta: ${c.verso}` : `Pergunta: ${c.frente}`}</p>
          </div>
        </div>
        <div className="fc-acoes">
          {!virado
            ? <button className="btn pri lg" onClick={() => setVirado(true)}>Mostrar resposta</button>
            : <>
                <button ref={erreiRef} className="btn lg fc-errei" disabled={pend} onClick={() => responder(false)}>Errei</button>
                <button className="btn pri lg fc-acertei" disabled={pend} onClick={() => responder(true)}>Acertei</button>
              </>}
        </div>
        {erroSalvar && <p className="erro" role="alert">{erroSalvar}</p>}
        <small className="fc-atalhos">Atalhos: espaço vira · ← errei · → acertei</small>
      </div>
    );
  }

  const fala = devidos.length ? `Tem ${devidos.length} ${devidos.length === 1 ? 'cartão' : 'cartões'} esperando por você. Bora?` : cartoes.length ? 'Tudo em dia por hoje! Você pode estudar todos mesmo assim.' : 'Crie seu primeiro cartão. Revisar um pouco todo dia fixa o conteúdo.';
  return (
    <div className="split">
      <div className="stack">
        <div className="card fc-hero">
          <div className="fc-hero-txt">
            <div className="gm-balao">{fala}</div>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <button className="btn pri lg" disabled={!devidos.length} onClick={() => comecar(devidos)}>Revisar hoje{devidos.length ? ` (${devidos.length})` : ''}</button>
              <button className="btn" disabled={!cartoes.length} onClick={() => comecar(cartoes)}>Estudar todos</button>
            </div>
          </div>
        </div>
        {cartoes.length > 0 && (
          <div className="card">
            <h2 className="h2" style={{ marginBottom: 10 }}>Seus cartões por etapa</h2>
            <div className="fc-caixas">
              {CAIXAS.map((n, k) => (
                <div key={n} className="fc-caixa" style={{ ['--n' as any]: k }}>
                  <b>{porCaixa[k]}</b><small>{n}</small>
                  <i style={{ height: `${cartoes.length ? Math.max(6, (porCaixa[k] / cartoes.length) * 100) : 6}%` }} />
                </div>
              ))}
            </div>
          </div>
        )}
        <div className="card">
          <h2 className="h2" style={{ marginBottom: 6 }}>Meus cartões</h2>
          <div className="list">
            {cartoes.length ? cartoes.map(c => (
              <div key={c.id} className="li" style={{ alignItems: 'flex-start' }}>
                <div className="tx"><b>{c.frente}</b><small>{c.materia ? <span className="fc-tag" style={{ ['--h' as any]: matiz(c.materia) }}>{c.materia}</span> : null} {CAIXAS[c.caixa] ?? ''}{c.proxima <= hoje ? ' · revisar hoje' : ''}</small></div>
                <button className="btn sm" disabled={pend} aria-label={`Apagar cartão ${c.frente.slice(0, 30)}`} onClick={() => iniciar(async () => { await apagarCartao(c.id); router.refresh(); })}>Apagar</button>
              </div>
            )) : <div className="empty">Nenhum cartão ainda.</div>}
          </div>
        </div>
      </div>
      <div className="card">
        <div className="row sb"><h2 className="h2">Novo cartão</h2><button className="btn sm fc-so-mobile" onClick={() => setAberto(a => !a)} aria-expanded={aberto}>{aberto ? 'Fechar' : 'Abrir'}</button></div>
        <form onSubmit={salvar} className={'form fc-form' + (aberto ? ' aberto' : '')}>
          <div className="field full"><label htmlFor="fm">Matéria (opcional)</label><input id="fm" className="inp" maxLength={40} value={materia} onChange={e => setMateria(e.target.value)} placeholder="Ex.: História" /></div>
          <div className="field full"><label htmlFor="ff">Frente (pergunta)</label><textarea id="ff" className="inp" maxLength={400} required value={frente} onChange={e => setFrente(e.target.value)} /></div>
          <div className="field full"><label htmlFor="fv">Verso (resposta)</label><textarea id="fv" className="inp" maxLength={800} required value={verso} onChange={e => setVerso(e.target.value)} /></div>
          <div className="full row"><button className="btn pri" type="submit" disabled={pend}>{pend ? 'Aguarde…' : 'Salvar cartão'}</button>{erro && <span className="erro" role="alert">{erro}</span>}</div>
        </form>
      </div>
    </div>
  );
}
