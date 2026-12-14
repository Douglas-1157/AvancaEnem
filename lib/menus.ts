import type { ItemMenu } from '@/components/Shell';
import type { Papel } from './tipos';

export function menuDe(papel: Papel, pendentes = { duvidas: 0, redacoes: 0, cadastros: 0 }): { menu: ItemMenu[]; extra: ItemMenu[] } {
  if (papel === 'aluno') {
    return {
      menu: [
        { href: '/aluno', label: 'Hoje', icon: 'home', exato: true },
        { href: '/aluno/trilhas', label: 'Trilhas', icon: 'route', grupo: 'Estudar' },
        { href: '/aluno/plano', label: 'Plano de estudos', icon: 'plan', mobile: false, grupo: 'Estudar' },
        { href: '/aluno/calendario', label: 'Calendário', icon: 'cal', mobile: false, grupo: 'Estudar' },
        { href: '/aluno/foco', label: 'Foco', icon: 'timer', mobile: false, grupo: 'Estudar' },
        { href: '/aluno/simulados', label: 'Simulados', icon: 'exam', grupo: 'Praticar' },
        { href: '/aluno/treino', label: 'Treino inteligente', icon: 'bolt', mobile: false, grupo: 'Praticar' },
        { href: '/aluno/flashcards', label: 'Flashcards', icon: 'cards', mobile: false, grupo: 'Praticar' },
        { href: '/aluno/erros', label: 'Caderno de erros', icon: 'flag', mobile: false, grupo: 'Praticar' },
        { href: '/aluno/redacao', label: 'Redação', icon: 'pen', grupo: 'Praticar' },
        { href: '/aluno/desempenho', label: 'Meu desempenho', icon: 'trend', mobile: false, grupo: 'Acompanhar' },
        { href: '/aluno/jornada', label: 'Jornada', icon: 'star', mobile: false, grupo: 'Acompanhar' },
        { href: '/aluno/duvidas', label: 'Dúvidas', icon: 'chat', badge: pendentes.duvidas, mobile: false, grupo: 'Apoio' },
        { href: '/aluno/biblioteca', label: 'Biblioteca', icon: 'book', mobile: false, grupo: 'Apoio' },
      ],
      extra: [],
    };
  }
  const g = papel === 'gestao';
  const equipe: ItemMenu[] = [
    { href: g ? '/gestao' : '/professor', label: g ? 'Escola' : 'Turmas', icon: 'home', exato: true },
    ...(g ? [
      { href: '/gestao/cadastros', label: 'Cadastros', icon: 'school', badge: pendentes.cadastros, grupo: 'Administração' },
      { href: '/gestao/turmas', label: 'Turmas e equipe', icon: 'users', grupo: 'Administração' },
      { href: '/gestao/auditoria', label: 'Registro de atividades', icon: 'lock', mobile: false, grupo: 'Administração' },
    ] : []),
    { href: '/professor/alertas', label: 'Alertas', icon: 'flag', mobile: false, grupo: 'Acompanhar' },
    { href: '/professor/conteudo', label: 'Conteúdo', icon: 'folder', mobile: !g, grupo: 'Material' },
    { href: '/professor/banco', label: 'Questões', icon: 'bank', mobile: false, grupo: 'Material' },
    { href: '/professor/redacoes', label: 'Redações', icon: 'pen', badge: pendentes.redacoes, grupo: 'Atendimento' },
    { href: '/professor/duvidas', label: 'Dúvidas', icon: 'chat', badge: pendentes.duvidas, grupo: 'Atendimento' },
    { href: '/professor/avisos', label: 'Avisos', icon: 'bell', mobile: false, grupo: 'Atendimento' },
  ];
  return { menu: equipe, extra: [] };
}
