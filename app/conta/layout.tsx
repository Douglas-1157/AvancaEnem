import { exigirPerfil } from '@/lib/sessao';
import { menuDe } from '@/lib/menus';
import { TUTORIAL_VERSAO } from '@/lib/tutorial';
import { Shell } from '@/components/Shell';

// "Minha conta" é igual para aluno, professor e gestão; só muda o menu em volta.
export default async function ContaLayout({ children }: { children: React.ReactNode }) {
  const { perfil } = await exigirPerfil();
  const { menu, extra } = menuDe(perfil.papel);
  const papel = perfil.papel === 'aluno' ? 'Aluno' : perfil.papel === 'gestao' ? 'Gestão' : 'Professor';
  return <Shell menu={menu} extra={extra} nome={perfil.nome} papel={papel} tutorial={{ papel: perfil.papel, visto: perfil.tutorial_versao === undefined || perfil.tutorial_versao >= TUTORIAL_VERSAO }}>{children}</Shell>;
}
