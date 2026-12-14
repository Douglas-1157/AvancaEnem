import { NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

// Direito de acesso (LGPD): cada pessoa baixa uma cópia dos próprios dados em JSON.
// Só lê as linhas da própria pessoa; o RLS do banco garante isso mesmo se o filtro fosse esquecido.
const TABELAS: [string, string][] = [
  ['progresso', 'aluno_id'], ['sessoes_estudo', 'aluno_id'], ['tentativas', 'aluno_id'], ['redacoes', 'aluno_id'],
  ['duvidas', 'aluno_id'], ['flashcards', 'aluno_id'], ['xp_eventos', 'aluno_id'], ['plano_estudos', 'aluno_id'],
];

export async function GET() {
  const db = await supabaseServer();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return new NextResponse('Entre na sua conta para baixar seus dados.', { status: 401 });

  const { data: perfil } = await db.from('profiles').select('*').eq('id', user.id).single();
  const out: Record<string, unknown> = {
    gerado_em: new Date().toISOString(),
    aviso: 'Cópia dos seus dados na plataforma Avança ENEM. Guarde com cuidado.',
    conta: { email: user.email, criada_em: user.created_at },
    perfil,
  };
  for (const [tab, col] of TABELAS) {
    const { data, error } = await db.from(tab).select('*').eq(col, user.id).limit(5000);
    out[tab] = error ? [] : (data ?? []);   // tabela ainda não criada = lista vazia
  }
  const dia = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  return new NextResponse(JSON.stringify(out, null, 2), { headers: {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Disposition': `attachment; filename="meus-dados-avanca-enem-${dia}.json"`,
    'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
  } });
}
