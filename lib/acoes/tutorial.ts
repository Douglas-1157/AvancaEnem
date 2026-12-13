'use server';
import { exigirPerfil } from '../sessao';
import { TUTORIAL_VERSAO } from '../tutorial';

// Marca o tutorial como visto para quem está logado. Falha em silêncio: no pior caso ele aparece de novo no próximo acesso.
export async function concluirTutorial(): Promise<void> {
  try {
    const { db } = await exigirPerfil();
    await db.rpc('marcar_tutorial', { p_versao: TUTORIAL_VERSAO });
  } catch { /* ignore */ }
}
