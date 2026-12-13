import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

// Endpoint leve para um monitor externo (ex.: UptimeRobot) visitar a cada 5 min:
// mantém a função da Vercel acordada e evita o Supabase pausar por inatividade.
let ultimo = 0;   // no máximo 1 consulta ao banco por minuto por instância (evita abuso do endpoint público)
export async function GET() {
  const agora = Date.now();
  if (agora - ultimo < 60_000) return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  ultimo = agora;
  try { await supabaseAdmin().from('turmas').select('id').limit(1); } catch { /* sem chave: só acorda a função */ }
  return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
}
