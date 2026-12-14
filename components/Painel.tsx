import Link from 'next/link';
import type { ReactNode } from 'react';
import { Icon } from './Icon';

// Blocos do painel (usados na tela inicial do professor e da gestão)
const iconeDe = (l: string) => (/professor/i.test(l) ? 'school' : /aluno/i.test(l) ? 'users' : /estudo|tempo/i.test(l) ? 'timer' : /risco/i.test(l) ? 'flag' : /pend/i.test(l) ? 'bell' : 'star');

// Cabeçalho das telas iniciais da equipe: saudação, título, selos e números em destaque
export function Boas({ saudacao, titulo, chips, info, acao }: {
  nome?: string; saudacao: string; titulo: string; chips: ReactNode; info: [string, ReactNode][]; acao?: ReactNode;
}) {
  return (
    <>
      <header className="hj-top">
        <div><p className="eyebrow">{saudacao}</p><h1 className="h1">{titulo}</h1></div>
        <div className="chips2">{chips}{acao}</div>
      </header>
      <div className="hj-kpis auto">{info.map(([l, v]) => (
        <div key={l} className="hj-kpi"><span className="hj-kpi-ic"><Icon n={iconeDe(l)} s={18} /></span><div><small>{l}</small><b>{v}</b></div></div>
      ))}</div>
    </>
  );
}
export type SugItem = { href: string; cls?: 's1' | 's2' | 's3'; ic: string; rot: string; tit: string; meta: string };
// Lista do que precisa de atenção agora: uma linha por assunto, com seta
export const Sugs = ({ itens, titulo }: { itens: SugItem[]; titulo: string }) => (
  <section className="card" aria-label={titulo}>
    <h2 className="h2">{titulo}</h2>
    <div className="hj-pr">{itens.map(s => (
      <Link key={s.href + s.rot} href={s.href} className="hj-pr-i">
        <span className="hj-pr-ic"><Icon n={s.ic} s={18} /></span>
        <span className="hj-pr-t"><b>{s.tit}</b><small>{s.rot} · {s.meta}</small></span>
        <Icon n="right" s={16} />
      </Link>))}</div>
  </section>
);
export type Atalho = { href: string; ic: string; t: string; d: string; n?: number };
export const Atalhos = ({ itens, titulo }: { itens: Atalho[]; titulo: string }) => (
  <section><h2 className="h2 sec">{titulo}</h2>
    <div className={`rot${itens.length === 4 ? " rot4" : ""}`}>{itens.map((r, i) => (
      <Link key={r.href + r.t} href={r.href} className={`rt r${i % 6}`}>
        <span className="rt-ic"><Icon n={r.ic} s={22} />{r.n ? <i className="rt-b">{r.n}</i> : null}</span><b>{r.t}</b><small>{r.d}</small>
      </Link>))}</div></section>
);

// Cabeçalho de página: título, subtítulo, números em destaque e uma ação opcional
export function Cab({ titulo, sub, info, acao }: { titulo: string; sub?: string; info?: [string, ReactNode][]; acao?: ReactNode }) {
  return (
    <section className="cab">
      <div className="cab-t"><div><h1 className="h1">{titulo}</h1>{sub && <p className="sub">{sub}</p>}</div>{acao}</div>
      {info && info.length > 0 && <div className="info4">{info.map(([l, v]) => <div key={l}><small>{l}</small><b>{v}</b></div>)}</div>}
    </section>
  );
}

// Bloco de formulário/seção com ícone e título
export function Bloco({ ic, titulo, sub, children, className = '' }: { ic: string; titulo: string; sub?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={`card bloco ${className}`}>
      <div className="fh"><span className="fh-i"><Icon n={ic} s={20} /></span><div><h2 className="h2">{titulo}</h2>{sub && <p className="sub">{sub}</p>}</div></div>
      {children}
    </div>
  );
}
