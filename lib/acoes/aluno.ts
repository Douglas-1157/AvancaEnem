'use server';
import { revalidatePath } from 'next/cache';
import { supabaseServer } from '../supabase/server';

type R = { ok: boolean; erro?: string };
// Mensagens que nós mesmos escrevemos no banco (em português, sem termos técnicos) aparecem como estão; erros técnicos viram um texto genérico.
const TECNICO = /violates|permission denied|relation |column |constraint|syntax|PGRST|JWT|schema|function |row-level|duplicate key|null value|invalid input|could not|does not exist/i;
const limpar = (m: string) => (TECNICO.test(m) ? 'Não foi possível concluir agora. Tente de novo.' : m);
const msg = (e: { message: string } | null): R => (e ? { ok: false, erro: limpar(e.message) } : { ok: true });

// `segundos` = tempo em que a pessoa ficou na aula (medido na tela). O banco limita ao tempo cadastrado do item.
export async function concluirItem(itemId: string, segundos = 0): Promise<R> {
  const db = await supabaseServer();
  const seg = Math.max(0, Math.min(36000, Math.round(Number(segundos) || 0)));
  let { error } = await db.rpc('registrar_progresso', { p_item: itemId, p_pct: 100, p_segundos: seg });
  // Banco ainda sem a migração 0015: usa a versão antiga da função.
  if (error && (error.code === 'PGRST202' || /could not find the function/i.test(error.message))) ({ error } = await db.rpc('registrar_progresso', { p_item: itemId, p_pct: 100 }));
  revalidatePath('/aluno', 'layout');
  return msg(error);
}
export async function salvarProgressoVideo(itemId: string, pct: number): Promise<R> {
  const db = await supabaseServer();
  const { error } = await db.rpc('registrar_progresso', { p_item: itemId, p_pct: Math.min(99, Math.max(1, Math.round(pct))) });
  return msg(error);
}
export async function registrarFoco(minutos: number): Promise<R> {
  const db = await supabaseServer();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return { ok: false, erro: 'Sessão expirada.' };
  const { error } = await db.from('sessoes_estudo').insert({ aluno_id: user.id, minutos: Math.max(1, Math.min(600, Math.round(minutos))), origem: 'foco' });
  revalidatePath('/aluno', 'layout');
  return msg(error);
}
export async function enviarDuvida(mensagem: string, contexto: string | null, itemId: string | null): Promise<R> {
  const db = await supabaseServer();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return { ok: false, erro: 'Sessão expirada.' };
  const { error } = await db.from('duvidas').insert({ aluno_id: user.id, mensagem: mensagem.trim(), contexto, item_id: itemId });
  revalidatePath('/aluno/duvidas');
  return msg(error);
}
export async function salvarMeta(minutos: number): Promise<R> {
  const db = await supabaseServer();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return { ok: false, erro: 'Sessão expirada.' };
  const { error } = await db.from('profiles').update({ meta_semanal_min: minutos }).eq('id', user.id);
  revalidatePath('/aluno');
  return msg(error);
}

export async function iniciarSimulado(simuladoId: string, treino: boolean): Promise<R & { tentativa?: string }> {
  const db = await supabaseServer();
  const { data, error } = await db.rpc('iniciar_tentativa', { p_simulado: simuladoId, p_treino: treino });
  if (error) return { ok: false, erro: limpar(error.message) };
  return { ok: true, tentativa: data as string };
}
export async function responderQuestao(tentativa: string, questao: string, marcada: number): Promise<R> {
  const db = await supabaseServer();
  const { error } = await db.rpc('responder_questao', { p_tentativa: tentativa, p_questao: questao, p_marcada: marcada });
  return msg(error);
}
// Registro das saídas da tela durante o simulado. É só informativo para o professor: qualquer falha (inclusive o banco
// ainda sem a migração 0017) é ignorada e nunca atrapalha a prova.
export async function registrarSaidas(tentativa: string, saidas: number, segundos: number): Promise<void> {
  try {
    const db = await supabaseServer();
    await db.rpc('registrar_saidas', { p_tentativa: tentativa, p_saidas: Math.round(Number(saidas) || 0), p_segundos: Math.round(Number(segundos) || 0) });
  } catch { /* ignora */ }
}

export async function finalizarSimulado(tentativa: string): Promise<R> {
  const db = await supabaseServer();
  const { error } = await db.rpc('finalizar_tentativa', { p_tentativa: tentativa });
  revalidatePath('/aluno', 'layout');
  return msg(error);
}

export async function salvarRedacao(temaId: string, texto: string, enviar: boolean): Promise<R> {
  const db = await supabaseServer();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return { ok: false, erro: 'Sessão expirada.' };
  if (texto.length > 20000) return { ok: false, erro: 'O texto está grande demais.' };
  if (enviar && texto.trim().split(/\s+/).length < 30) return { ok: false, erro: 'Escreva um pouco mais antes de enviar (mínimo de 30 palavras).' };
  const { data: ex } = await db.from('redacoes').select('id,status').eq('tema_id', temaId).eq('aluno_id', user.id).maybeSingle();
  // Salvar rascunho de uma redação já enviada não a tira da fila de correção do professor.
  const status = enviar || ex?.status === 'enviada' ? 'enviada' : 'rascunho';
  const { error } = ex
    ? await db.from('redacoes').update({ texto, status }).eq('id', ex.id)
    : await db.from('redacoes').insert({ tema_id: temaId, aluno_id: user.id, texto, status });
  revalidatePath('/aluno/redacao', 'layout');
  return msg(error);
}

// ---------- Flashcards (revisão espaçada) ----------
const DIAS_CAIXA = [0, 1, 3, 7, 15];
const hojeSP = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
const somaDias = (iso: string, d: number) => { const t = new Date(iso + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + d); return t.toISOString().slice(0, 10); };

export async function criarCartao(frente: string, verso: string, materia: string): Promise<R> {
  const f = String(frente ?? '').trim().slice(0, 400), v = String(verso ?? '').trim().slice(0, 800), m = String(materia ?? '').trim().slice(0, 40);
  if (!f || !v) return { ok: false, erro: 'Preencha a frente e o verso.' };
  const db = await supabaseServer();
  const { data: { user } } = await db.auth.getUser(); if (!user) return { ok: false, erro: 'Sessão expirada.' };
  const { error } = await db.from('flashcards').insert({ aluno_id: user.id, frente: f, verso: v, materia: m || null, proxima: hojeSP() });
  if (error) return { ok: false, erro: /flashcards/.test(error.message) && !/Limite/.test(error.message) ? 'Flashcards ainda não ativados (falta a migração 0021).' : limpar(error.message) };
  revalidatePath('/aluno/flashcards');
  return { ok: true };
}
// Transforma as questões que o aluno ainda erra em cartões (sem repetir os que já existem).
export async function errosParaCartoes(): Promise<R & { criados?: number }> {
  const db = await supabaseServer();
  const { data: { user } } = await db.auth.getUser(); if (!user) return { ok: false, erro: 'Sessão expirada.' };
  const { data: erros, error: e1 } = await db.rpc('meus_erros', { p_limite: 60 });
  if (e1) return { ok: false, erro: /meus_erros|schema cache|does not exist/i.test(e1.message) ? 'A análise de desempenho ainda não foi ativada (falta a migração 0027).' : 'Não foi possível buscar seus erros agora. Tente de novo.' };
  const lista = (erros ?? []) as any[];
  if (lista.length === 0) return { ok: true, criados: 0 };
  const { data: ja } = await db.from('flashcards').select('frente').eq('aluno_id', user.id).limit(300);
  const jaLista = (ja ?? []) as any[];
  const existentes = new Set(jaLista.map(c => c.frente));
  const vaga = Math.max(0, 300 - jaLista.length);
  if (vaga === 0) return { ok: false, erro: 'Você já tem 300 flashcards, o limite. Apague alguns para criar novos.' };
  const letra = (i: number) => String.fromCharCode(65 + i);
  const vistos = new Set<string>();
  const novos = lista.map(q => {
    const alts = (q.alternativas ?? []) as string[];
    const frente = String(q.enunciado ?? '').trim().slice(0, 400);
    const certa = alts[q.correta];
    if (certa == null) return null;
    const verso = (`Resposta: ${letra(q.correta)}) ${certa}` + (q.comentario ? `\n${q.comentario}` : '')).slice(0, 800);
    return { aluno_id: user.id, frente, verso, materia: String(q.disciplina ?? '').slice(0, 40) || null, proxima: hojeSP() };
  }).filter((c): c is NonNullable<typeof c> => !!c && !!c.frente && !existentes.has(c.frente) && !vistos.has(c.frente) && !!vistos.add(c.frente));
  if (novos.length === 0) return { ok: true, criados: 0 };
  novos.splice(vaga); // não passa do limite de 300: cria só o que cabe
  const { error } = await db.from('flashcards').insert(novos);
  if (error) return { ok: false, erro: /flashcards/.test(error.message) && !/Limite/.test(error.message) ? 'Flashcards ainda não ativados (falta a migração 0021).' : limpar(error.message) };
  revalidatePath('/aluno/flashcards');
  return { ok: true, criados: novos.length };
}
// Acertou: sobe uma caixa (volta mais tarde). Errou: volta para a caixa 0 e reaparece hoje.
export async function revisarCartao(id: string, acertou: boolean): Promise<R> {
  const db = await supabaseServer();
  const { data: c } = await db.from('flashcards').select('caixa').eq('id', id).maybeSingle();
  if (!c) return { ok: false, erro: 'Cartão não encontrado.' };
  const caixa = acertou ? Math.min(4, c.caixa + 1) : 0;
  const { error } = await db.from('flashcards').update({ caixa, proxima: somaDias(hojeSP(), DIAS_CAIXA[caixa]) }).eq('id', id);
  return msg(error);
}
export async function apagarCartao(id: string): Promise<R> {
  const db = await supabaseServer();
  const { error } = await db.from('flashcards').delete().eq('id', id);
  revalidatePath('/aluno/flashcards');
  return msg(error);
}

// Plano de estudos: data da prova (opcional), horas por semana e dias da semana em que o aluno estuda.
export async function salvarPlano(dataProva: string, horas: number, dias: number[]): Promise<R> {
  const h = Math.round(Number(horas));
  const d = [...new Set((Array.isArray(dias) ? dias : []).map(Number).filter(x => Number.isInteger(x) && x >= 0 && x <= 6))];
  const prova = String(dataProva ?? '').trim();
  if (!(h >= 1 && h <= 40)) return { ok: false, erro: 'Escolha entre 1 e 40 horas por semana.' };
  if (!d.length) return { ok: false, erro: 'Marque pelo menos um dia da semana.' };
  if (prova) {
    const t = new Date(prova + 'T12:00:00Z'); const hojeMs = Date.now();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(prova) || isNaN(+t) || t.toISOString().slice(0, 10) !== prova || +t < hojeMs - 2 * 86400000 || +t > hojeMs + 1100 * 86400000) return { ok: false, erro: 'Escolha uma data de prova a partir de hoje.' };
  }
  const db = await supabaseServer();
  const { data: { user } } = await db.auth.getUser(); if (!user) return { ok: false, erro: 'Sessão expirada.' };
  const { error } = await db.from('plano_estudos').upsert({ aluno_id: user.id, data_prova: prova || null, horas_semana: h, dias: d });
  if (error) return { ok: false, erro: /plano_estudos/.test(error.message) ? 'O plano de estudos ainda não foi ativado (falta a migração 0024).' : limpar(error.message) };
  revalidatePath('/aluno/plano');
  return { ok: true };
}

// ---- Treino inteligente (migração 0029) ----
export type TreinoQ = {
  id: string; ordem: number; enunciado: string; alternativas: string[]; competencia: string | null; imagem_url: string | null; marcada: number | null;
  resultado: null | { correta: boolean; gabarito: number; comentario: string | null; comentario_imagem_url: string | null };
};
export type TreinoSessao = { sessao: string; total: number; respondidas: number; foco: { nome: string; qtd: number }[]; questoes: TreinoQ[] };
const SEM_TREINO = 'O treino inteligente ainda não está disponível. Avise a coordenação.';
const msgTreino = (e: { message: string }) => (/could not find the function|schema cache|treino_/i.test(e.message) ? SEM_TREINO : limpar(e.message));

export async function iniciarTreino(qtd = 10): Promise<R & { sessao?: TreinoSessao }> {
  const db = await supabaseServer();
  const { data, error } = await db.rpc('iniciar_treino_inteligente', { p_qtd: Math.max(5, Math.min(20, Math.round(qtd) || 10)) });
  if (error) return { ok: false, erro: msgTreino(error) };
  if (!data || !Array.isArray((data as any).questoes)) return { ok: false, erro: 'Não foi possível montar o treino agora. Tente de novo.' };
  return { ok: true, sessao: data as TreinoSessao };
}
export async function responderTreino(sessao: string, questao: string, marcada: number): Promise<R & { resultado?: NonNullable<TreinoQ['resultado']> }> {
  const db = await supabaseServer();
  const { data, error } = await db.rpc('responder_treino', { p_sessao: sessao, p_questao: questao, p_marcada: marcada });
  if (error) return { ok: false, erro: msgTreino(error) };
  return { ok: true, resultado: data as NonNullable<TreinoQ['resultado']> };
}
export async function finalizarTreino(sessao: string): Promise<R & { acertos?: number; respondidas?: number; total?: number; xp?: number }> {
  const db = await supabaseServer();
  const { data, error } = await db.rpc('finalizar_treino', { p_sessao: sessao });
  if (error) return { ok: false, erro: msgTreino(error) };
  revalidatePath('/aluno', 'layout');
  const d = (data ?? {}) as any;
  return { ok: true, acertos: Number(d.acertos) || 0, respondidas: Number(d.respondidas) || 0, total: Number(d.total) || 0, xp: Number(d.xp) || 0 };
}
