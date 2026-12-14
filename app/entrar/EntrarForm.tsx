'use client';
import { CampoSenha } from '@/components/CampoSenha';
import { IlEstudante } from '@/components/Ilustracoes';
import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/client';
import { Logo } from '@/components/Logo';
import { Icon } from '@/components/Icon';
import { cadastrarAluno } from './actions';
import { Captcha } from '@/components/Captcha';

type Turma = { id: string; nome: string; turno: string | null };

export function EntrarForm({ turmas, inicial }: { turmas: Turma[]; inicial: 'entrar' | 'criar' }) {
  const [modo, setModo] = useState(inicial);
  const [erro, setErro] = useState(''); const [ocupado, setOcupado] = useState(false); const [enviado, setEnviado] = useState(false);
  const router = useRouter();

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setErro(''); setOcupado(true);
    const f = new FormData(e.currentTarget); const db = supabaseBrowser();
    const email = String(f.get('email')).trim(), senha = String(f.get('senha'));
    if (modo === 'entrar') {
      const captchaToken = String(f.get('cf-turnstile-response') ?? '') || undefined;
      const { error } = await db.auth.signInWithPassword({ email, password: senha, options: { captchaToken } });
      if (error) { setErro(/captcha/i.test(error.message) ? 'Confirme que você não é um robô (caixa acima do botão) e tente de novo.' : 'E-mail ou senha incorretos.'); setOcupado(false); return; }
      router.replace('/painel'); router.refresh(); return;
    }
    const res = await cadastrarAluno({
  nome: String(f.get('nome')),
  turma: String(f.get('turma')),
  email,
  senha,
  aceite: f.get('aceite') === 'on',
  captcha: String(f.get('cf-turnstile-response') ?? '') || undefined,
});
setOcupado(false);
if ('erro' in res) { setErro(res.erro); return; }
setEnviado(true);
  }

  return (
    <div className="login full-bleed">
      <div className="lform">
        <Link href="/" className="btn sm ghost" style={{ alignSelf: 'flex-start', paddingLeft: 0 }}><Icon n="left" s={14} /> Voltar ao início</Link>
        <div className="row"><Logo /><div><b style={{ fontWeight: 600 }}>Avança ENEM</b><div className="sub" style={{ fontSize: 13 }}>Plataforma de estudos</div></div></div>
        {enviado ? (
          <>
            <h1 className="h1">Cadastro enviado</h1>
            <p className="note">Pronto! Se a plataforma pedir, confirme seu e-mail pelo link que enviamos. Depois, a gestão da escola precisa aprovar o seu acesso.</p>
            <button className="btn" onClick={() => { setEnviado(false); setModo('entrar'); }}>Ir para o login</button>
          </>
        ) : (
          <>
            <h1 className="h1">{modo === 'entrar' ? 'Entrar na plataforma' : 'Criar conta de aluno'}</h1>
            <form className="form" onSubmit={enviar} style={modo === 'entrar' ? { gridTemplateColumns: '1fr' } : undefined}>
              {modo === 'criar' && <>
                <div className="field full"><label htmlFor="nome">Nome completo</label><input className="inp" id="nome" name="nome" required minLength={3} autoComplete="name" /></div>
                <div className="field full"><label htmlFor="turma">Turma</label>
                  <select className="inp" id="turma" name="turma" required defaultValue="">
                    <option value="" disabled>Escolha</option>{turmas.map(t => <option key={t.id} value={t.id}>{t.nome}{t.turno ? ` · ${t.turno}` : ''}</option>)}
                  </select></div>
              </>}
              <div className={`field${modo === 'criar' ? ' full' : ''}`}><label htmlFor="email">E-mail</label><input className="inp" id="email" name="email" type="email" required autoComplete="email" /></div>
              <div className={`field${modo === 'criar' ? ' full' : ''}`}><label htmlFor="senha">Senha</label><CampoSenha id="senha" name="senha" autoComplete={modo === 'entrar' ? 'current-password' : 'new-password'} /></div>
              {modo === 'criar' && <label className="full row" style={{ gap: 10, alignItems: 'flex-start', fontSize: 14 }} htmlFor="aceite">
                <input id="aceite" name="aceite" type="checkbox" required style={{ width: 20, height: 20, marginTop: 2, flexShrink: 0 }} />
                <span>Li e aceito os <Link href="/termos" target="_blank" style={{ textDecoration: 'underline' }}>termos de uso</Link> e a <Link href="/privacidade" target="_blank" style={{ textDecoration: 'underline' }}>política de privacidade</Link>.</span></label>}
              {modo === 'criar' && <p className="sub full" style={{ fontSize: 13 }}>Se você tem menos de 18 anos, converse com seu responsável sobre o cadastro. A escola trata seus dados só para a atividade escolar.</p>}
              {modo === 'criar' && <p className="note full">Seu cadastro fica pendente até a gestão da escola aprovar. Professores recebem o acesso direto da gestão.</p>}
              <Captcha key={modo} />
              {erro && <p className="erro full" role="alert">{erro}</p>}
              <div className="full row"><button className="btn pri lg" type="submit" disabled={ocupado}>{ocupado ? 'Aguarde…' : modo === 'entrar' ? 'Entrar' : 'Enviar cadastro'}</button></div>
              {modo === 'entrar' && <div className="full"><Link href="/recuperar" className="btn sm ghost" style={{ paddingLeft: 0 }}>Esqueci a senha</Link></div>}
            </form>
            <button className="btn ghost" onClick={() => { setErro(''); setModo(modo === 'entrar' ? 'criar' : 'entrar'); }} style={{ alignSelf: 'flex-start' }}>
              {modo === 'entrar' ? 'Primeiro acesso? Criar conta' : 'Já tenho conta'}
            </button>
          </>
        )}
      </div>
      <div className="lart">
        <IlEstudante className="lart-il" />
        <div className="hwave" aria-hidden="true">{Array.from({ length: 70 }, (_, k) => <i key={k} style={{ ['--c' as any]: k % 14, ['--r' as any]: Math.floor(k / 14) }} />)}</div>
        <h2>Trilhas, simulados e apostilas para estudar no seu ritmo.</h2>
        <p>Humanas, linguagens, matemática, natureza e redação em um só lugar, com acompanhamento do professor.</p>
      </div>
    </div>
  );
}
