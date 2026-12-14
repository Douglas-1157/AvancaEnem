import type { Papel } from './tipos';

// Suba este número quando o tutorial mudar muito: todo mundo volta a ver uma vez.
export const TUTORIAL_VERSAO = 1;

export type PassoTutorial = { icone: string; titulo: string; texto: string; dica?: string };

const ALUNO: PassoTutorial[] = [
  { icone: 'star', titulo: 'Bem-vindo ao Avança ENEM', texto: 'Aqui você estuda com a sua turma até o ENEM: aulas, simulados, redação e dúvidas, tudo no mesmo lugar. Este guia rápido leva cerca de 1 minuto.', dica: 'Você pode pular agora e rever quando quiser, no menu do seu perfil (canto superior direito).' },
  { icone: 'home', titulo: 'Hoje: por onde começar', texto: 'A tela “Hoje” mostra o que fazer primeiro: próximas atividades, prazos e a sua meta da semana. Abra o Avança ENEM, olhe “Hoje” e siga a lista.' },
  { icone: 'route', titulo: 'Trilhas e aulas', texto: 'Em “Trilhas” ficam as aulas e apostilas que os professores publicaram para a sua turma, em ordem. Ao concluir uma etapa, a próxima é liberada.' },
  { icone: 'exam', titulo: 'Simulados e treino inteligente', texto: 'Nos “Simulados” você faz provas com cronômetro. O “Treino inteligente” monta sessões curtas com o que você mais precisa reforçar, usando os seus erros.', dica: 'Treinar um pouco todo dia rende mais do que muito de uma vez.' },
  { icone: 'chat', titulo: 'Redação e dúvidas', texto: 'Envie sua redação e receba a correção do professor. Ficou com dúvida em alguma questão ou aula? Pergunte em “Dúvidas” e acompanhe a resposta por lá.' },
  { icone: 'timer', titulo: 'Seu ritmo e seu conforto', texto: 'Use o “Foco” para estudar por blocos de tempo e acompanhe sua sequência na “Jornada”. No menu do seu perfil você ajusta o tamanho da letra, o alto contraste e o tema claro ou escuro.' },
];

const PROFESSOR: PassoTutorial[] = [
  { icone: 'star', titulo: 'Bem-vindo ao Avança ENEM', texto: 'Este guia rápido mostra onde ficam as principais tarefas do professor. Leva cerca de 1 minuto.', dica: 'Você pode rever quando quiser, no menu do seu perfil (canto superior direito).' },
  { icone: 'users', titulo: 'Turmas e alunos', texto: 'Na tela inicial você vê suas turmas e o andamento de cada aluno. Clique em um aluno para ver o desempenho dele. Você vê apenas as turmas vinculadas a você pela gestão.' },
  { icone: 'flag', titulo: 'Alertas', texto: 'Em “Alertas” aparecem os alunos que merecem atenção, por exemplo quem está há 7 dias ou mais sem estudar, turmas com pouca participação e questões com muitos erros.' },
  { icone: 'folder', titulo: 'Conteúdo e questões', texto: 'Em “Conteúdo” você publica vídeos e apostilas para as turmas, com prazo opcional. Em “Questões” fica o banco de questões, e daí você monta simulados.' },
  { icone: 'chat', titulo: 'Redações e dúvidas', texto: 'Corrija as redações enviadas e responda as dúvidas dos alunos. Os números no menu mostram o que está esperando por você.' },
  { icone: 'bell', titulo: 'Avisos e relatórios', texto: 'Use “Avisos” para comunicar a turma. Na lista de alunos da turma e na página de cada aluno há o botão de relatório, que dá para baixar como imagem ou salvar em PDF.' },
];

const GESTAO: PassoTutorial[] = [
  { icone: 'star', titulo: 'Bem-vindo ao Avança ENEM', texto: 'Este guia rápido mostra onde ficam as tarefas da gestão. Leva cerca de 1 minuto.', dica: 'Você pode rever quando quiser, no menu do seu perfil (canto superior direito).' },
  { icone: 'school', titulo: 'Cadastros', texto: 'Em “Cadastros” você aprova quem pediu acesso, cadastra professores, importa alunos por planilha e ajuda quem perdeu a senha.' },
  { icone: 'users', titulo: 'Turmas de cada professor', texto: 'Em “Turmas e equipe”, abra a aba “Equipe” e clique em “Gerenciar” no professor para escolher as turmas dele (ali também dá para mudar disciplina e cargo). Importante: professor sem turma vinculada não enxerga nenhum aluno.', dica: 'Faça esse vínculo logo depois de aprovar um professor.' },
  { icone: 'home', titulo: 'Visão da escola', texto: 'A tela “Escola” mostra o panorama geral e permite baixar relatórios em PDF e planilhas. Em “Turmas e equipe” você cria turmas e acompanha alunos, equipe e desempenho.' },
  { icone: 'folder', titulo: 'Tudo que o professor faz', texto: 'A gestão também acessa conteúdo, questões, redações, dúvidas e avisos, para acompanhar ou apoiar a equipe.' },
  { icone: 'lock', titulo: 'Registro de atividades', texto: 'Ações sensíveis (como mudar papéis e apagar dados) ficam registradas em “Registro de atividades”, no menu lateral (seção Administração).' },
];

export const passosDe = (p: Papel): PassoTutorial[] => (p === 'aluno' ? ALUNO : p === 'professor' ? PROFESSOR : GESTAO);
