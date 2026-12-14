import type { Metadata } from 'next';
import { Juridico } from '@/components/Juridico';
import { CONTATO_EMAIL, ESCOLA } from '@/lib/instituicao';

export const metadata: Metadata = { title: 'Termos de uso · Avança ENEM' };

export default function Termos() {
  return (
    <Juridico titulo="Termos de uso">
      <p>Estes termos explicam as regras para usar o Avança ENEM, plataforma de estudos para o ENEM da <b>{ESCOLA}</b>. Ao criar uma conta ou entrar, você declara que leu e concorda com eles e com a <a href="/privacidade">política de privacidade</a>.</p>

      <h2>Quem pode usar</h2>
      <p>Alunos, professores e gestão da escola. O cadastro do aluno só é liberado depois que a gestão aprova. Professores e gestão recebem o acesso da própria gestão.</p>

      <h2>Sua conta</h2>
      <ul>
        <li>A conta é pessoal. Não compartilhe sua senha nem entre na conta de outra pessoa.</li>
        <li>Informe dados verdadeiros no cadastro.</li>
        <li>Se achar que alguém acessou sua conta, troque a senha e avise a escola.</li>
      </ul>

      <h2>Uso correto</h2>
      <ul>
        <li>Use a plataforma para estudar. Não tente invadir, testar falhas, sobrecarregar o sistema ou acessar dados de outras pessoas. Se encontrar uma falha, avise a escola em vez de explorá-la.</li>
        <li>Nos simulados, siga as regras do professor. Consultar outras pessoas, outras páginas ou ferramentas de inteligência artificial pode ser considerado fraude pela escola. As saídas da tela durante o simulado são registradas e o professor pode ver.</li>
        <li>Redações, dúvidas e demais textos devem ser seus e respeitosos. Não publique conteúdo ofensivo, ilegal ou que exponha dados de outras pessoas.</li>
      </ul>

      <h2>Conteúdo da plataforma</h2>
      <p>Aulas, apostilas, questões e materiais são publicados pelos professores e pela gestão e servem apenas para uso de estudo dentro da plataforma. Não copie nem redistribua esse conteúdo sem autorização. Os textos que você escreve continuam sendo seus, e você permite que a escola os use para correção e acompanhamento.</p>

      <h2>Materiais e direitos autorais</h2>
      <p>Os professores e a gestão publicam aulas, apostilas e questões e são responsáveis por ter o direito de usá-los. As provas do ENEM são do Inep e são disponibilizadas publicamente por ele. Não copie, venda nem divulgue os materiais fora da escola. Se você achar algum conteúdo que não deveria estar aqui, avise a coordenação para que ele seja revisado ou retirado.</p>

      <h2>Custos</h2>
      <p>A plataforma é oferecida pela escola aos seus estudantes e não cobra nada deles. Por isso não há pagamentos nem reembolsos.</p>

      <h2>Medidas da escola</h2>
      <p>A gestão pode suspender ou excluir contas que descumpram estes termos ou as regras da escola. Quando uma conta é excluída, o histórico dela é apagado.</p>

      <h2>Disponibilidade</h2>
      <p>Trabalhamos para manter a plataforma no ar, mas ela pode ficar indisponível por manutenção ou por falhas dos serviços que a sustentam. Não garantimos funcionamento sem interrupções. Guarde seus compromissos importantes (como entregas de atividades) com margem de tempo.</p>

      <h2>Responsabilidade</h2>
      <p>A plataforma é um apoio aos estudos e não substitui as aulas nem garante resultado no ENEM. As notas dos simulados são estimativas de treino e não equivalem à nota oficial do exame.</p>

      <h2>Mudanças nos termos</h2>
      <p>Podemos atualizar estes termos. Mudanças relevantes serão avisadas na plataforma, e a data da última atualização fica no topo.</p>

      <h2>Contato</h2>
      <p>Dúvidas sobre estes termos: procure a coordenação da {ESCOLA}{CONTATO_EMAIL ? <> ou escreva para <b>{CONTATO_EMAIL}</b></> : null}.</p>
    </Juridico>
  );
}
