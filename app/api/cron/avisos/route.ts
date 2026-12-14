import { NextResponse, type NextRequest } from 'next/server';
import { timingSafeEqual } from 'crypto';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { enviarEmail } from '@/lib/emails';
import { emailAvisoAluno } from '@/lib/avisos';
import { origemSite } from '@/lib/site';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const LOTE = 60;           // por execução; o resto fica para o dia seguinte
const LIMITE_MS = 45_000;  // para antes de a função estourar o tempo

function autorizado(req: NextRequest) {
  const segredo = process.env.CRON_SECRET;
  if (!segredo || segredo.length < 16) return false;
  const recebido = req.headers.get('authorization') ?? '';
  const esperado = `Bearer ${segredo}`;
  const a = Buffer.from(recebido), b = Buffer.from(esperado);
  return a.length === b.length && timingSafeEqual(a, b);
}

// Chamado todo dia pela Vercel (vercel.json). Só envia se a gestão ligou os avisos.
export async function GET(req: NextRequest) {
  const sem = { 'Cache-Control': 'no-store' };
  if (!process.env.CRON_SECRET) return NextResponse.json({ ok: false, erro: 'CRON_SECRET não configurado' }, { status: 503, headers: sem });
  if (!autorizado(req)) return NextResponse.json({ ok: false }, { status: 401, headers: sem });

  const admin = supabaseAdmin();
  const { data: cfg } = await admin.from('config_avisos').select('ativo,dias_sem_estudar,intervalo_dias').eq('id', true).maybeSingle();
  if (!cfg?.ativo) return NextResponse.json({ ok: true, ativo: false, enviados: 0 }, { headers: sem });
  if (!process.env.RESEND_API_KEY) return NextResponse.json({ ok: false, erro: 'RESEND_API_KEY não configurada' }, { status: 503, headers: sem });

  const { data: alvos, error } = await admin.rpc('alunos_para_aviso', { p_dias: cfg.dias_sem_estudar, p_intervalo: cfg.intervalo_dias, p_limite: LOTE });
  if (error) { console.error('avisos: seleção falhou', error.message); return NextResponse.json({ ok: false }, { status: 500, headers: sem }); }

  const origem = await origemSite();
  const inicio = Date.now();
  let enviados = 0, ignorados = 0, falhas = 0;
  for (const a of (alvos ?? []) as { id: string; nome: string; dias: number }[]) {
    if (Date.now() - inicio > LIMITE_MS) break;
    try {
      const { data } = await admin.auth.admin.getUserById(a.id);
      const u = data.user;
      // só e-mail confirmado: nunca escreve para um endereço que ninguém provou ser do aluno
      if (!u?.email || !u.email_confirmed_at) { ignorados++; continue; }
      // grava ANTES de enviar: se duas execuções se cruzarem, a segunda não repete o aviso
      const { data: reg, error: e1 } = await admin.from('avisos_enviados').insert({ aluno_id: a.id, dias_sem_estudar: Math.min(a.dias, 32000) }).select('id').single();
      if (e1 || !reg) { falhas++; continue; }
      const { assunto, html } = emailAvisoAluno(a.nome, a.dias, origem);
      const ok = await enviarEmail({ to: u.email, subject: assunto, html });
      if (ok) enviados++; else { falhas++; await admin.from('avisos_enviados').delete().eq('id', reg.id); }
    } catch (e) { falhas++; console.error('avisos: erro com um aluno', e instanceof Error ? e.message : e); }
  }
  return NextResponse.json({ ok: true, ativo: true, enviados, ignorados, falhas }, { headers: sem });
}
