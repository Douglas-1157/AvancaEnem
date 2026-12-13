import type { ItemMenu } from '@/components/Shell';
import type { Papel } from './tipos';

export function menuDe(papel: Papel, pendentes = { duvidas: 0, redacoes: 0, cadastros: 0 }): { menu: ItemMenu[]; extra: ItemMenu[] } {
  if (papel === 'aluno') {
    return {
      menu: [
        { href: '/aluno', label: 'Hoje', icon: 'home', exato: true },
        { href: '/aluno/trilhas', label: 'Trilhas', icon: 'route' },
        { href: '/aluno/simulados', label: 'Simulados', icon: 'exam' },
        { href: '/aluno/redacao', label: 'Redação', icon: 'file' },
        { href: '/aluno/duvidas', label: 'Dúvidas', icon: 'chat', badge: pendentes.duvidas },
        { href: '/aluno/jornada', label: 'Jornada', icon: 'star', mobile: false },
        { href: '/aluno/plano', label: 'Plano de estudos', icon: 'route', mobile: false },
        { href: '/aluno/calendario', label: 'Calendário', icon: 'cal', mobile: false },
        { href: '/aluno/desempenho', label: 'Meu desempenho', icon: 'exam', mobile: false },
        { href: '/aluno/treino', label: 'Treino inteligente', icon: 'exam', mobile: false },
        { href: '/aluno/erros', label: 'Erros', icon: 'flag', mobile: false },
        { href: '/aluno/flashcards', label: 'Flashcards', icon: 'file', mobile: false },
        { href: '/aluno/biblioteca', label: 'Biblioteca', icon: 'book', mobile: false },
        { href: '/aluno/foco', label: 'Foco', icon: 'timer', mobile: false },
      ],
      extra: [{ href: '/aluno/jornada', label: 'Minha jornada', icon: 'star' }, { href: '/aluno/plano', label: 'Plano de estudos', icon: 'route' }, { href: '/aluno/calendario', label: 'Calendário', icon: 'cal' }, { href: '/aluno/desempenho', label: 'Meu desempenho', icon: 'exam' }, { href: '/aluno/treino', label: 'Treino inteligente', icon: 'exam' }, { href: '/aluno/erros', label: 'Caderno de erros', icon: 'flag' }, { href: '/aluno/flashcards', label: 'Flashcards', icon: 'file' }, { href: '/aluno/biblioteca', label: 'Biblioteca', icon: 'book' }, { href: '/aluno/foco', label: 'Bloco de foco', icon: 'timer' }],
    };
  }
  const equipe: ItemMenu[] = [
    { href: papel === 'gestao' ? '/gestao' : '/professor', label: papel === 'gestao' ? 'Escola' : 'Turmas', icon: 'home', exato: true },
    ...(papel === 'gestao' ? [{ href: '/gestao/cadastros', label: 'Cadastros', icon: 'school', badge: pendentes.cadastros }, { href: '/gestao/turmas', label: 'Turmas', icon: 'users' }] : []),
    { href: '/professor/alertas', label: 'Alertas', icon: 'flag', mobile: false },
    { href: '/professor/conteudo', label: 'Conteúdo', icon: 'folder', mobile: papel !== 'gestao' },
    { href: '/professor/banco', label: 'Questões', icon: 'bank', mobile: papel !== 'gestao' },
    { href: '/professor/redacoes', label: 'Redações', icon: 'file', badge: pendentes.redacoes },
    { href: '/professor/duvidas', label: 'Dúvidas', icon: 'chat', badge: pendentes.duvidas },
    { href: '/professor/avisos', label: 'Avisos', icon: 'bell', mobile: false },
  ];
  const avisos: ItemMenu = { href: '/professor/avisos', label: 'Mural de avisos', icon: 'bell' };
  const auditoria: ItemMenu = { href: '/gestao/auditoria', label: 'Registro de atividades', icon: 'lock' };
  if (papel === 'professor') return { menu: equipe, extra: [avisos] };
  return { menu: equipe, extra: [{ href: '/professor/conteudo', label: 'Conteúdo', icon: 'folder' }, { href: '/professor/banco', label: 'Questões', icon: 'bank' }, avisos, auditoria] };
}
