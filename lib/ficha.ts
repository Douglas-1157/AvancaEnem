import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { limpar, caber } from './pdf';

// Ficha individual do aluno em PDF (A4 em pé, uma página por aluno): para reunião de pais, conselho de classe e acompanhamento.
export type Ficha = {
  nome: string; turma: string; situacao: { rotulo: string; nivel: 'ok' | 'warn' | 'bad'; motivo: string };
  minSemana: number; meta: number; media: number | null; acerto: number | null; respondidas: number;
  semanas: number[];                                   // minutos nas últimas 4 janelas de 7 dias (da mais antiga para a mais recente)
  diasComEstudo: number;
  disciplinas: { nome: string; acertos: number; respondidas: number }[];
  reforcar: { nome: string; acertos: number; respondidas: number }[];
  simulados: { titulo: string; data: string; nota: number }[];
  redacoes: { tema: string; situacao: string }[];
  analise: boolean;                                    // false se a análise de desempenho (migração 0027) não está disponível
};

const W = 595, H = 842, MX = 40, U = W - 2 * MX;
const ROXO = rgb(0.271, 0.153, 0.851), TINTA = rgb(0.1, 0.1, 0.18), MUDO = rgb(0.42, 0.44, 0.52), LINHA = rgb(0.9, 0.91, 0.95), FUNDO = rgb(0.972, 0.974, 0.99);
const OK = rgb(0.08, 0.5, 0.27), AT = rgb(0.7, 0.45, 0.02), RS = rgb(0.75, 0.12, 0.17), CINZA = rgb(0.78, 0.8, 0.86);
const corNivel = (n: string) => (n === 'ok' ? OK : n === 'warn' ? AT : RS);
export const hm = (min: number) => { const m = Math.round(min); return m >= 60 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}` : `${m} min`; };
const pct = (a: number, t: number) => (t > 0 ? Math.round((a / t) * 100) : 0);

export async function gerarFichas(fichas: Ficha[], escola: string, geradoEm: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle('Ficha do aluno'); doc.setAuthor('Avança ENEM'); doc.setCreator('Avança ENEM');
  const reg = await doc.embedFont(StandardFonts.Helvetica), neg = await doc.embedFont(StandardFonts.HelveticaBold);
  const txt = (p: PDFPage, s: string, x: number, y: number, size: number, f: PDFFont, cor = TINTA, max?: number, al: 'l' | 'r' | 'c' = 'l') => {
    let t = limpar(String(s ?? ''), f); if (max) t = caber(t, f, size, max);
    const w = f.widthOfTextAtSize(t, size);
    p.drawText(t, { x: al === 'r' && max ? x + max - w : al === 'c' && max ? x + (max - w) / 2 : x, y, size, font: f, color: cor });
  };
  const titulo = (p: PDFPage, s: string, y: number) => { txt(p, s.toUpperCase(), MX, y, 8.5, neg, ROXO); p.drawLine({ start: { x: MX, y: y - 5 }, end: { x: W - MX, y: y - 5 }, thickness: 0.7, color: LINHA }); return y - 20; };

  if (!fichas.length) fichas = [];
  fichas.forEach(f => {
    const p = doc.addPage([W, H]);
    // Faixa de cabeçalho
    p.drawRectangle({ x: 0, y: H - 92, width: W, height: 92, color: ROXO });
    txt(p, 'AVANÇA ENEM · FICHA DO ALUNO', MX, H - 28, 8.5, neg, rgb(0.85, 0.82, 1));
    txt(p, f.nome, MX, H - 56, 22, neg, rgb(1, 1, 1), U);
    txt(p, `${f.turma}  ·  ${escola}`, MX, H - 76, 10, reg, rgb(0.92, 0.9, 1), U);
    let y = H - 92 - 26;

    // Situação
    p.drawCircle({ x: MX + 5, y: y + 3, size: 5, color: corNivel(f.situacao.nivel) });
    txt(p, f.situacao.rotulo, MX + 16, y, 12, neg, corNivel(f.situacao.nivel));
    txt(p, f.situacao.motivo, MX + 16 + neg.widthOfTextAtSize(limpar(f.situacao.rotulo, neg), 12) + 10, y, 10, reg, MUDO, U - 120);
    y -= 22;

    // Cartões de resumo
    const cartoes: [string, string, string?][] = [
      ['Estudo na semana', hm(f.minSemana), `meta ${hm(f.meta)}`],
      ['Média nos simulados', f.media === null ? '-' : String(f.media), 'de 0 a 1000'],
      ['Acerto nas questões', f.acerto === null ? '-' : `${f.acerto}%`, f.respondidas ? `${f.respondidas} questões` : 'sem dados'],
      ['Dias com estudo', String(f.diasComEstudo), 'nas últimas 4 semanas'],
    ];
    const gap = 8, cw = (U - gap * 3) / 4;
    cartoes.forEach(([r, v, s], i) => {
      const x = MX + i * (cw + gap);
      p.drawRectangle({ x, y: y - 58, width: cw, height: 58, color: FUNDO, borderColor: LINHA, borderWidth: 1 });
      txt(p, r.toUpperCase(), x + 9, y - 16, 6.8, neg, MUDO, cw - 18);
      txt(p, v, x + 9, y - 38, 17, neg, TINTA, cw - 18);
      if (s) txt(p, s, x + 9, y - 51, 7.5, reg, MUDO, cw - 18);
    });
    y -= 58 + 26;

    // Estudo nas últimas 4 semanas
    y = titulo(p, 'Estudo nas últimas 4 semanas', y);
    const rot = ['3 semanas atrás', '2 semanas atrás', 'Semana passada', 'Últimos 7 dias'];
    const maxS = Math.max(f.meta, ...f.semanas, 1);
    f.semanas.forEach((m, i) => {
      const yy = y - i * 18, bx = MX + 112, bw = U - 112 - 70;
      txt(p, rot[i], MX, yy - 8, 8.5, reg, MUDO, 105);
      p.drawRectangle({ x: bx, y: yy - 11, width: bw, height: 11, color: FUNDO });
      if (m > 0) p.drawRectangle({ x: bx, y: yy - 11, width: Math.max(2, (m / maxS) * bw), height: 11, color: m >= f.meta ? OK : ROXO });
      txt(p, hm(m), bx + bw + 8, yy - 9, 8.5, neg, TINTA, 62);
    });
    const lx = MX + 112 + (f.meta / maxS) * (U - 112 - 70);
    p.drawLine({ start: { x: lx, y: y + 2 }, end: { x: lx, y: y - 4 * 18 + 6 }, thickness: 0.8, color: MUDO, dashArray: [2, 2] });
    txt(p, `meta semanal: ${hm(f.meta)}`, MX, y - 4 * 18 - 4, 7.5, reg, MUDO);
    y -= 4 * 18 + 24;

    // Aproveitamento por disciplina e pontos a reforçar
    y = titulo(p, 'Aproveitamento por disciplina (questões respondidas)', y);
    if (!f.analise) { txt(p, 'Análise de desempenho ainda não disponível.', MX, y, 9, reg, MUDO); y -= 20; }
    else if (!f.disciplinas.length) { txt(p, 'O aluno ainda não entregou simulados.', MX, y, 9, reg, MUDO); y -= 20; }
    else f.disciplinas.slice(0, 8).forEach((d, i) => {
      const yy = y - i * 17, bx = MX + 150, bw = U - 150 - 120, pc = pct(d.acertos, d.respondidas), pouco = d.respondidas < 3;
      txt(p, d.nome, MX, yy - 8, 9, reg, TINTA, 142);
      p.drawRectangle({ x: bx, y: yy - 11, width: bw, height: 10, color: FUNDO });
      if (!pouco && pc > 0) p.drawRectangle({ x: bx, y: yy - 11, width: Math.max(2, (pc / 100) * bw), height: 10, color: pc >= 75 ? OK : pc >= 50 ? AT : RS });
      txt(p, pouco ? `poucos dados (${d.respondidas})` : `${pc}%  (${d.acertos}/${d.respondidas})`, bx + bw + 8, yy - 9, 8.5, pouco ? reg : neg, pouco ? MUDO : TINTA, 110);
    });
    if (f.analise && f.disciplinas.length) y -= Math.min(8, f.disciplinas.length) * 17 + 14;

    y = titulo(p, 'Pontos a reforçar', y);
    if (!f.analise || !f.disciplinas.length) { txt(p, 'Aparecem depois dos primeiros simulados entregues.', MX, y, 9, reg, MUDO); y -= 20; }
    else if (!f.reforcar.length) { txt(p, 'Nenhuma competência abaixo de 75% de acerto com dados suficientes.', MX, y, 9, reg, OK); y -= 20; }
    else { f.reforcar.slice(0, 3).forEach((c, i) => txt(p, `•  ${c.nome}: ${pct(c.acertos, c.respondidas)}% de acerto (${c.acertos} de ${c.respondidas})`, MX, y - i * 15, 9.5, reg, TINTA, U)); y -= Math.min(3, f.reforcar.length) * 15 + 12; }

    // Simulados oficiais
    y = titulo(p, 'Simulados oficiais mais recentes', y);
    if (!f.simulados.length) { txt(p, 'Nenhum simulado oficial entregue ainda.', MX, y, 9, reg, MUDO); y -= 20; }
    else { f.simulados.slice(0, 5).forEach((s, i) => { const yy = y - i * 15; txt(p, s.titulo, MX, yy, 9.5, reg, TINTA, U - 160); txt(p, s.data, MX + U - 150, yy, 9, reg, MUDO, 80); txt(p, String(s.nota), MX + U - 60, yy, 10, neg, TINTA, 60, 'r'); }); y -= Math.min(5, f.simulados.length) * 15 + 12; }

    // Redações
    y = titulo(p, 'Redações', y);
    if (!f.redacoes.length) txt(p, 'Nenhuma redação enviada ainda.', MX, y, 9, reg, MUDO);
    else f.redacoes.slice(0, 4).forEach((r, i) => { const yy = y - i * 15; txt(p, r.tema, MX, yy, 9.5, reg, TINTA, U - 170); txt(p, r.situacao, MX + U - 160, yy, 9.5, neg, TINTA, 160, 'r'); });

    // Rodapé
    p.drawLine({ start: { x: MX, y: 40 }, end: { x: W - MX, y: 40 }, thickness: 0.6, color: LINHA });
    txt(p, `Gerado em ${geradoEm}. Documento com dados pessoais de estudante: uso interno da escola, não compartilhe.`, MX, 26, 7.5, reg, MUDO, U);
  });
  return doc.save();
}
