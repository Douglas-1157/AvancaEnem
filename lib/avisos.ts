import { esc } from '@/lib/emails';
import { ESCOLA } from '@/lib/instituicao';

// Texto do aviso ao aluno que parou de estudar. De propósito: curto, acolhedor, sem notas nem comparações.
export function emailAvisoAluno(nome: string, dias: number, origem: string) {
  const primeiro = esc((nome.trim().split(/\s+/)[0] || 'estudante').slice(0, 40));
  const quando = dias >= 2 ? `há ${dias} dias` : 'há alguns dias';
  const assunto = 'Que tal voltar a estudar hoje?';
  const html = `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f5f4fb;font-family:Arial,Helvetica,sans-serif;color:#1c1b33">
<div style="max-width:520px;margin:0 auto;padding:24px 16px">
 <div style="background:#fff;border:1px solid #e3e1f0;border-radius:14px;padding:28px">
  <p style="margin:0 0 4px;font-size:12px;letter-spacing:.06em;color:#4b2ee0;font-weight:700">AVANÇA ENEM</p>
  <h1 style="margin:0 0 14px;font-size:21px;line-height:1.3">Oi, ${primeiro}! Sentimos sua falta.</h1>
  <p style="margin:0 0 14px;font-size:15px;line-height:1.6">Você não estuda na plataforma ${quando}. Sem pressão: até 15 minutos hoje já ajudam a manter o ritmo até o ENEM.</p>
  <p style="margin:22px 0"><a href="${esc(origem)}/aluno" style="background:#4b2ee0;color:#fff;text-decoration:none;padding:12px 22px;border-radius:10px;font-weight:700;font-size:15px;display:inline-block">Continuar de onde parei</a></p>
  <p style="margin:0;font-size:13px;line-height:1.6;color:#5d5b78">Se precisar de ajuda com algum conteúdo, é só mandar uma dúvida pela plataforma.</p>
 </div>
 <p style="margin:14px 8px 0;font-size:12px;line-height:1.6;color:#6b6985">Você recebeu este aviso porque tem cadastro no Avança ENEM, da ${esc(ESCOLA)}. Para não receber mais, entre em <a href="${esc(origem)}/conta" style="color:#4b2ee0">Minha conta</a> e desligue “Avisos por e-mail”.</p>
</div></body></html>`;
  return { assunto, html };
}
