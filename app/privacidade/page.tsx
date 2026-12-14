import type { Metadata } from 'next';
import { Juridico } from '@/components/Juridico';
import { CONTATO_EMAIL, ESCOLA } from '@/lib/instituicao';

export const metadata: Metadata = { title: 'Política de privacidade · Avança ENEM' };

export default function Privacidade() {
  return (
    <Juridico titulo="Política de privacidade">
      <p>O Avança ENEM é uma plataforma de estudos para o ENEM usada por alunos, professores e pela gestão da <b>{ESCOLA}</b>. Esta página explica, em linguagem simples, quais dados a plataforma guarda, para quê, quem pode ver e como pedir ajuda. Ela segue a Lei Geral de Proteção de Dados (LGPD, Lei 13.709/2018).</p>

      <h2>Quem cuida dos dados</h2>
      <p>A escola é a responsável pelas decisões sobre os dados dos seus alunos e professores. A equipe do projeto Avança ENEM mantém a plataforma em nome da escola.</p>

      <h2>Quais dados guardamos</h2>
      <ul>
        <li><b>Cadastro:</b> nome, e-mail, turma, matrícula (quando a escola informa) e senha. A senha é guardada de forma protegida (criptografada) e ninguém consegue ler.</li>
        <li><b>Estudo:</b> aulas concluídas, tempo de estudo, metas, respostas e notas dos simulados, redações e correções, dúvidas e respostas dos professores.</li>
        <li><b>Segurança dos simulados:</b> durante o simulado, registramos quantas vezes a pessoa saiu da tela e por quanto tempo. Isso é mostrado ao professor como informação, e não é uma punição automática.</li>
        <li><b>Apoios de acessibilidade:</b> a gestão pode registrar tempo extra nos simulados para um aluno. Essa informação é restrita à equipe da escola. As preferências de letra e contraste ficam só no próprio aparelho.</li>
        <li><b>Avisos por e-mail:</b> se a escola ligar essa função, quem ficar vários dias sem estudar pode receber um lembrete curto no e-mail cadastrado. O aviso não traz notas, e cada aluno pode desligá-lo em “Minha conta”.</li>
        <li><b>Uso técnico:</b> dados mínimos de funcionamento e segurança, como registros de acesso dos serviços de hospedagem.</li>
      </ul>

      <h2>Para que usamos</h2>
      <p>Apenas para fins educacionais: oferecer as trilhas de estudo, corrigir atividades, acompanhar o desempenho, ajudar a escola a identificar quem precisa de apoio e manter a plataforma segura. Não usamos os dados para propaganda e não vendemos dados.</p>

      <h2>Quem pode ver</h2>
      <ul>
        <li><b>O próprio aluno</b> vê os seus dados e resultados.</li>
        <li><b>Professores</b> veem o desempenho dos alunos das suas turmas.</li>
        <li><b>A gestão da escola</b> vê os dados de todos os alunos e gerencia os cadastros.</li>
        <li><b>Os colegas não veem</b> notas, redações nem dúvidas uns dos outros, e não há ranking entre alunos.</li>
      </ul>

      <h2>Serviços que ajudam a plataforma a funcionar</h2>
      <p>Usamos serviços de terceiros para guardar os dados e o login (Supabase), hospedar o site (Vercel) e enviar e-mails (Resend). Eles tratam os dados apenas para fazer a plataforma funcionar. Esses serviços podem usar servidores fora do Brasil, com medidas de segurança e contratos próprios.</p>

      <h2>Crianças e adolescentes</h2>
      <p>Muitos usuários são menores de 18 anos. Tratamos os dados no melhor interesse do estudante, apenas para a atividade escolar. Responsáveis podem pedir informações sobre os dados do estudante à escola.</p>

      <h2>Cookies e rastreamento</h2>
      <p>Usamos apenas o que é necessário para a plataforma funcionar: um cookie de sessão para manter você conectado e, no seu navegador, as suas preferências (tema claro ou escuro, tamanho da letra, contraste e configurações do bloco de foco). Não usamos cookies de publicidade, não vendemos dados e não colocamos ferramentas de rastreamento de terceiros (como Google Analytics ou pixels de redes sociais). Os vídeos do YouTube são abertos no modo de privacidade aprimorado.</p>

      <h2>Por quanto tempo guardamos</h2>
      <p>Enquanto o aluno ou professor tiver vínculo com a escola e usar a plataforma. Quando uma conta é excluída, o histórico de estudo dela é apagado. A gestão registra um histórico das exclusões (nome, papel, turma e motivo) para controle interno da escola.</p>

      <h2>Seus direitos</h2>
      <p>Você pode pedir à escola: confirmação de que tratamos seus dados, acesso a eles, correção de dados errados, exclusão da conta e informação sobre com quem os dados são compartilhados. Basta procurar a coordenação ou a gestão da escola. Você também pode baixar uma cópia dos seus dados a qualquer momento em <b>Minha conta → Seus dados</b>.</p>

      <h2>Segurança</h2>
      <p>A conexão com o site é protegida (HTTPS), cada perfil só acessa o que precisa, e a gestão só consegue excluir contas informando um motivo. Nenhum sistema é totalmente imune a falhas: se algum problema de segurança afetar seus dados, a escola será avisada.</p>

      <h2>Contato</h2>
      <p>Para qualquer pedido ou dúvida sobre seus dados, procure a coordenação da {ESCOLA}{CONTATO_EMAIL ? <> ou escreva para <b>{CONTATO_EMAIL}</b></> : null}.</p>

      <h2>Mudanças</h2>
      <p>Podemos atualizar esta página quando a plataforma mudar. A data da última atualização fica no topo.</p>
    </Juridico>
  );
}
