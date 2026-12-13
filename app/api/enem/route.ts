import { NextResponse, type NextRequest } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const BASE = 'https://download.inep.gov.br/enem/provas_e_gabaritos/';
// Caderno padrão (azul) de cada dia. Se o Inep mudar o código em algum ano, tenta os alternativos.
const CADERNOS: Record<string, string[]> = { '1': ['CD1', 'CD2'], '2': ['CD7', 'CD5', 'CD6'] };

// Baixa a prova ou o gabarito oficial do Inep já como arquivo (o navegador não consegue forçar download de outro site).
// Só aceita ano/dia/tipo da lista: o endereço nunca vem pronto do usuário.
export async function GET(req: NextRequest) {
  const db = await supabaseServer();
  const { data } = await db.auth.getClaims();
  if (!data?.claims?.sub) return new NextResponse('Entre na plataforma para baixar.', { status: 401 });
  const { data: eu } = await db.from('profiles').select('status').eq('id', data.claims.sub).maybeSingle();
  if (eu?.status !== 'ativo') return new NextResponse('Conta ainda não liberada.', { status: 403 });

  const q = req.nextUrl.searchParams;
  const ano = Number(q.get('ano')), dia = q.get('dia') ?? '', tipo = q.get('tipo') ?? '';
  if (!Number.isInteger(ano) || ano < 2020 || ano > 2025 || !(dia in CADERNOS) || !['prova', 'gabarito'].includes(tipo))
    return new NextResponse('Pedido inválido.', { status: 400 });

  for (const cd of CADERNOS[dia]) {
    const url = `${BASE}${ano}_${tipo === 'prova' ? 'PV' : 'GB'}_impresso_D${dia}_${cd}.pdf`;
    try {
      const r = await fetch(url, { redirect: 'follow', cache: 'no-store', signal: AbortSignal.timeout(20000), headers: { 'User-Agent': UA, Accept: 'application/pdf,*/*', 'Accept-Language': 'pt-BR,pt;q=0.9' } });
      if (r.ok && r.body && !(r.headers.get('content-type') ?? '').includes('html')) {
        const h: Record<string, string> = {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="ENEM-${ano}-${tipo}-dia${dia}.pdf"`,
          'Cache-Control': 'private, max-age=3600',
        };
        const len = r.headers.get('content-length'); if (len) h['Content-Length'] = len;
        return new Response(r.body, { headers: h });
      }
      await r.body?.cancel();
    } catch { /* tenta o próximo */ }
  }
  // O servidor não conseguiu buscar (o Inep às vezes bloqueia servidores): manda o navegador direto ao arquivo oficial.
  const cd = CADERNOS[dia][0];
  return NextResponse.redirect(`${BASE}${ano}_${tipo === 'prova' ? 'PV' : 'GB'}_impresso_D${dia}_${cd}.pdf`);
}
