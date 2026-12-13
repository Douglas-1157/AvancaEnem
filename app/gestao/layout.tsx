import { exigirPerfil } from '@/lib/sessao';
import { menuDe } from '@/lib/menus';
import { TUTORIAL_VERSAO } from '@/lib/tutorial';
import { Shell } from '@/components/Shell';
import { rotuloDoPapel } from '@/lib/rotulo';

export default async function GestaoLayout({ children }: { children: React.ReactNode }) {
  const { perfil, db } = await exigirPerfil('gestao');
  const [d, r, c, rotulo] = await Promise.all([
    db.from('duvidas').select('id', { count: 'exact', head: true }).eq('status', 'pendente'),
    db.from('redacoes').select('id', { count: 'exact', head: true }).eq('status', 'enviada'),
    db.from('profiles').select('id', { count: 'exact', head: true }).eq('status', 'pendente'),
    rotuloDoPapel(db, perfil),
  ]);
  const { menu, extra } = menuDe('gestao', { duvidas: d.count ?? 0, redacoes: r.count ?? 0, cadastros: c.count ?? 0 });
  return <Shell menu={menu} extra={extra} nome={perfil.nome} papel={rotulo} tutorial={{ papel: 'gestao', visto: perfil.tutorial_versao === undefined || perfil.tutorial_versao >= TUTORIAL_VERSAO }}>{children}</Shell>;
}
