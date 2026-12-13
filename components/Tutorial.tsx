'use client';
import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icon';
import { passosDe } from '@/lib/tutorial';
import type { Papel } from '@/lib/tipos';

// Guia de primeiro acesso: caixa de diálogo com poucos passos, que pode ser pulada a qualquer momento.
export function Tutorial({ papel, onFechar }: { papel: Papel; onFechar: () => void }) {
  const passos = passosDe(papel);
  const [i, setI] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const p = passos[i], ultimo = i === passos.length - 1;

  // Foco entra na caixa; Esc pula; setas navegam; Tab fica dentro da caixa; devolve o foco ao fechar.
  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null;
    const raiz = ref.current;
    raiz?.querySelector<HTMLElement>('[data-prim]')?.focus();
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onFechar(); return; }
      if (e.key === 'ArrowRight') setI(v => Math.min(v + 1, passos.length - 1));
      if (e.key === 'ArrowLeft') setI(v => Math.max(v - 1, 0));
      if (e.key === 'Tab' && raiz) {
        const f = Array.from(raiz.querySelectorAll<HTMLElement>('button:not([disabled])'));
        if (!f.length) return;
        const a = f[0], z = f[f.length - 1];
        if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
        else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
      }
    };
    document.addEventListener('keydown', tecla);
    const overflow = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', tecla); document.body.style.overflow = overflow; anterior?.focus?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="tut-back" onMouseDown={e => { if (e.target === e.currentTarget) onFechar(); }}>
      <div className="tut" ref={ref} role="dialog" aria-modal="true" aria-labelledby="tut-t" aria-describedby="tut-d">
        <button type="button" className="tut-x" onClick={onFechar} aria-label="Fechar o guia"><Icon n="x" s={18} /></button>
        <div className="tut-ic" aria-hidden="true"><Icon n={p.icone} s={34} /></div>
        <p className="tut-n" aria-live="polite">Passo {i + 1} de {passos.length}</p>
        <h2 id="tut-t" className="tut-h">{p.titulo}</h2>
        <p id="tut-d" className="tut-p">{p.texto}</p>
        {p.dica ? <p className="tut-dica"><b>Dica:</b> {p.dica}</p> : null}
        <div className="tut-dots" aria-hidden="true">{passos.map((_, k) => <i key={k} className={k === i ? 'on' : k < i ? 'ok' : ''} />)}</div>
        <div className="tut-bt">
          {!ultimo ? <button type="button" className="btn ghost" onClick={onFechar}>Pular guia</button> : <span />}
          <span className="tut-nav">
            {i > 0 && <button type="button" className="btn" onClick={() => setI(i - 1)}>Voltar</button>}
            {ultimo
              ? <button type="button" className="btn pri" data-prim onClick={onFechar}>Começar</button>
              : <button type="button" className="btn pri" data-prim onClick={() => setI(i + 1)}>Próximo</button>}
          </span>
        </div>
      </div>
    </div>
  );
}
