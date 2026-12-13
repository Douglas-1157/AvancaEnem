import Link from 'next/link';
import { exigirPerfil } from '@/lib/sessao';
import { Cab } from '@/components/Painel';
import { Painel, pct, type Analise } from '@/components/Desempenho';
import { BotaoErros } from './BotaoErros';

export const dynamic = 'force-dynamic';

// Meu desempenho: o que o aluno domina e onde precisa focar, a partir dos simulados que ele já entregou.
export default async function Desempenho() {
  const { db } = await exigirPerfil('aluno');
  const { data, error } = await db.rpc('desempenho_do_aluno');
  const a = (data ?? null) as Analise | null;
  if (error) return (<><Cab titulo="Meu desempenho" /><div className="card"><p className="sub">A análise de desempenho ainda não foi ativada no banco de dados (migração 0027).</p></div></>);
  if (!a || a.respondidas === 0) return (
    <>
      <Cab titulo="Meu desempenho" sub="Veja onde você vai bem e onde precisa focar." />
      <div className="card"><div className="empty">Você ainda não entregou nenhum simulado. Depois do primeiro, sua análise aparece aqui.</div><Link className="btn pri" href="/aluno/simulados" style={{ marginTop: 12 }}>Ir para os simulados</Link></div>
    </>
  );
  return (
    <>
      <Cab titulo="Meu desempenho" sub="Considera a sua resposta mais recente em cada questão."
        info={[['Acerto geral', `${pct(a.acertos, a.respondidas)}%`], ['Questões', a.respondidas], ['Ainda erro', a.ainda_erradas], ['Erros repetidos', a.reincidentes]]}
        acao={<BotaoErros qtd={a.ainda_erradas} />} />
      <Painel a={a} />
      <div className="card"><p className="sub">Quer refazer as questões? Abra o <Link href="/aluno/erros">Caderno de erros</Link> ou faça um <Link href="/aluno/treino">treino inteligente</Link>, montado com o que você mais erra.</p></div>
    </>
  );
}
