import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';

// Gera PDFs de relatório (A4 deitado) sem depender de arquivos externos: só fontes padrão embutidas.
export type ColunaPdf = { t: string; w: number; al?: 'l' | 'r' | 'c'; tom?: boolean };
export type RelatorioPdf = {
  titulo: string; escola: string; subtitulo?: string; geradoEm: string;
  kpis?: { rotulo: string; valor: string }[];
  colunas: ColunaPdf[]; linhas: string[][];
  nota?: string; vazio?: string;
};

const W = 842, H = 595, MX = 36, ROW = 20;
const ROXO = rgb(0.271, 0.153, 0.851), TINTA = rgb(0.1, 0.1, 0.18), MUDO = rgb(0.42, 0.44, 0.52), LINHA = rgb(0.9, 0.91, 0.95), ZEBRA = rgb(0.972, 0.974, 0.99);
const TOM: Record<string, ReturnType<typeof rgb>> = { 'Em risco': rgb(0.75, 0.12, 0.17), 'Atenção': rgb(0.7, 0.45, 0.02), 'No ritmo': rgb(0.08, 0.5, 0.27) };

// Mantém só caracteres que a fonte padrão sabe desenhar (acentos do português ficam).
export function limpar(s: string, f: PDFFont) {
  const ok = new Set(f.getCharacterSet());
  return s.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\s+/g, ' ').split('').map(c => (ok.has(c.codePointAt(0)!) ? c : '?')).join('').trim();
}
export function caber(s: string, f: PDFFont, size: number, max: number) {
  if (f.widthOfTextAtSize(s, size) <= max) return s;
  let t = s; while (t.length > 1 && f.widthOfTextAtSize(t + '…', size) > max) t = t.slice(0, -1);
  return t.trimEnd() + '...';
}

export async function gerarPdf(r: RelatorioPdf): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(r.titulo); doc.setAuthor('Avança ENEM'); doc.setCreator('Avança ENEM');
  const reg = await doc.embedFont(StandardFonts.Helvetica), neg = await doc.embedFont(StandardFonts.HelveticaBold);
  const txt = (p: PDFPage, s: string, x: number, y: number, size: number, f: PDFFont, cor = TINTA, max?: number, al: 'l' | 'r' | 'c' = 'l') => {
    let t = limpar(String(s ?? ''), f); if (max) t = caber(t, f, size, max);
    const w = f.widthOfTextAtSize(t, size);
    p.drawText(t, { x: al === 'r' && max ? x + max - w : al === 'c' && max ? x + (max - w) / 2 : x, y, size, font: f, color: cor });
  };

  const util = W - 2 * MX, soma = r.colunas.reduce((a, c) => a + c.w, 0);
  const cols = r.colunas.map(c => ({ ...c, pw: (c.w / soma) * util }));
  let p = doc.addPage([W, H]); let y = H;

  // Faixa de cabeçalho (só na primeira página)
  p.drawRectangle({ x: 0, y: H - 78, width: W, height: 78, color: ROXO });
  txt(p, 'AVANÇA ENEM', MX, H - 26, 9, neg, rgb(0.85, 0.82, 1));
  txt(p, r.titulo, MX, H - 50, 20, neg, rgb(1, 1, 1), util - 190);
  txt(p, r.escola, MX, H - 67, 10, reg, rgb(0.92, 0.9, 1), util - 190);
  txt(p, 'Gerado em', W - MX - 160, H - 38, 8.5, reg, rgb(0.85, 0.82, 1), 160, 'r');
  txt(p, r.geradoEm, W - MX - 160, H - 52, 11, neg, rgb(1, 1, 1), 160, 'r');
  y = H - 78 - 18;
  if (r.subtitulo) { txt(p, r.subtitulo, MX, y - 8, 10, reg, MUDO, util); y -= 22; }

  // Cartões de resumo
  if (r.kpis?.length) {
    const n = r.kpis.length, gap = 10, cw = (util - gap * (n - 1)) / n;
    r.kpis.forEach((k, i) => {
      const x = MX + i * (cw + gap);
      p.drawRectangle({ x, y: y - 46, width: cw, height: 46, color: ZEBRA, borderColor: LINHA, borderWidth: 1 });
      txt(p, k.rotulo.toUpperCase(), x + 10, y - 16, 7.5, neg, MUDO, cw - 20);
      txt(p, k.valor, x + 10, y - 37, 16, neg, TINTA, cw - 20);
    });
    y -= 46 + 16;
  }

  const cab = (pg: PDFPage, yy: number) => {
    pg.drawRectangle({ x: MX, y: yy - ROW + 4, width: util, height: ROW, color: rgb(0.93, 0.92, 0.99) });
    let x = MX;
    cols.forEach(c => { txt(pg, c.t, x + 6, yy - ROW + 10, 8, neg, ROXO, c.pw - 12, c.al ?? 'l'); x += c.pw; });
    return yy - ROW;
  };
  y = cab(p, y);

  if (!r.linhas.length) txt(p, r.vazio ?? 'Nenhum registro para mostrar.', MX + 6, y - 18, 10, reg, MUDO);
  r.linhas.forEach((l, i) => {
    if (y - ROW < 46) { p = doc.addPage([W, H]); y = cab(p, H - 40); }
    if (i % 2 === 1) p.drawRectangle({ x: MX, y: y - ROW + 4, width: util, height: ROW, color: ZEBRA });
    let x = MX;
    cols.forEach((c, k) => {
      const v = l[k] ?? '';
      txt(p, v, x + 6, y - ROW + 10, 8.5, c.tom ? neg : reg, c.tom ? (TOM[v] ?? TINTA) : TINTA, c.pw - 12, c.al ?? 'l');
      x += c.pw;
    });
    y -= ROW;
  });
  p.drawLine({ start: { x: MX, y: y + 4 }, end: { x: MX + util, y: y + 4 }, thickness: 0.8, color: LINHA });
  if (r.nota) { y -= 14; txt(p, r.nota, MX, y, 8.5, reg, MUDO, util); }

  // Rodapé com numeração e aviso de privacidade em todas as páginas
  const pgs = doc.getPages();
  pgs.forEach((pg, i) => {
    pg.drawLine({ start: { x: MX, y: 32 }, end: { x: W - MX, y: 32 }, thickness: 0.6, color: LINHA });
    txt(pg, 'Contém dados pessoais de estudantes. Uso interno da escola; não compartilhe.', MX, 18, 7.5, reg, MUDO, util - 120);
    txt(pg, `Página ${i + 1} de ${pgs.length}`, W - MX - 100, 18, 8, reg, MUDO, 100, 'r');
  });
  return doc.save();
}
