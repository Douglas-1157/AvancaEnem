'use server';
import { revalidatePath } from 'next/cache';
import { exigirPerfil } from '../sessao';
import type { Estado } from '@/components/Form';

// Gestão liga/desliga e ajusta os prazos dos avisos por e-mail.
export async function salvarConfigAvisos(_: Estado, fd: FormData): Promise<Estado> {
  const { db } = await exigirPerfil('gestao');
  const ativo = fd.get('ativo') === 'on';
  const dias = Number(fd.get('dias')), intervalo = Number(fd.get('intervalo'));
  if (!Number.isInteger(dias) || dias < 3 || dias > 30) return { ok: false, msg: 'Informe de 3 a 30 dias sem estudar.' };
  if (!Number.isInteger(intervalo) || intervalo < 3 || intervalo > 60) return { ok: false, msg: 'O intervalo entre avisos deve ficar entre 3 e 60 dias.' };
  const { error } = await db.rpc('salvar_config_avisos', { p_ativo: ativo, p_dias: dias, p_intervalo: intervalo });
  if (error) return { ok: false, msg: 'Não foi possível salvar. Tente de novo.' };
  revalidatePath('/gestao');
  return { ok: true, msg: ativo ? 'Avisos ligados.' : 'Avisos desligados.' };
}

// Cada pessoa liga/desliga o recebimento na própria conta.
export async function salvarAvisosConta(_: Estado, fd: FormData): Promise<Estado> {
  const { db } = await exigirPerfil();
  const receber = fd.get('receber') === 'on';
  const { error } = await db.rpc('definir_avisos_email', { p_receber: receber });
  if (error) return { ok: false, msg: 'Não foi possível salvar. Tente de novo.' };
  revalidatePath('/conta');
  return { ok: true, msg: receber ? 'Você vai receber os avisos.' : 'Pronto, você não receberá mais avisos por e-mail.' };
}
