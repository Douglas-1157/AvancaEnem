import { exigirPerfil } from '@/lib/sessao';
import { Cab } from '@/components/Painel';
import { Treino } from './Treino';

export const dynamic = 'force-dynamic';

// Treino inteligente: um treino curto montado com as competências em que o aluno mais erra, com a resposta na hora.
export default async function TreinoPage() {
  const { perfil, db } = await exigirPerfil('aluno');
  // Histórico: se a migração 0029 ainda não foi aplicada, a tela continua funcionando (sem histórico).
  const { data } = await db.from('treino_sessoes').select('id,criada_em,total,acertos').eq('aluno_id', perfil.id)
    .not('finalizada_em', 'is', null).order('criada_em', { ascending: false }).limit(5);
  const hist = ((data ?? []) as any[]).map(s => ({ id: s.id as string, quando: s.criada_em as string, total: Number(s.total) || 0, acertos: Number(s.acertos) || 0 }));
  return (
    <>
      <Cab titulo="Treino inteligente" sub="Questões escolhidas para você, com a resposta na hora."
        info={[['Treinos feitos', hist.length ? `${hist.length}+` : 0]]} />
      <Treino historico={hist} />
    </>
  );
}
