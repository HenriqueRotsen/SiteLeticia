// Envia o contrato por e-mail (Resend) com o PDF em anexo. Nunca quebra o fluxo principal:
// se o e-mail não sair, o contrato continua disponível na área do paciente.
import { contractEmail, sendEmail } from "@/lib/email/resend";
import { buildContractPdf, fetchLogoBytes } from "@/lib/contracts/pdf";

export async function emailContract({ supabase, contract, patient, kind, origin, siteUrl }) {
  try {
    if (!patient?.user_id) return { sent: false, reason: "no_account" };
    if (!process.env.RESEND_API_KEY) return { sent: false, reason: "no_resend" };
    const { data } = await supabase.auth.admin.getUserById(patient.user_id);
    const to = data?.user?.email;
    if (!to) return { sent: false, reason: "no_email" };
    const bytes = await buildContractPdf({
      title: contract.title,
      body: contract.body,
      contract,
      logoBytes: await fetchLogoBytes(origin),
      siteUrl: siteUrl || origin
    });
    await sendEmail({
      to,
      ...contractEmail({ kind, fullName: patient.full_name, title: contract.title, contractId: contract.id, siteUrl }),
      attachments: [
        { filename: `${contract.title.replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 80)}.pdf`, content: Buffer.from(bytes) }
      ]
    });
    return { sent: true };
  } catch (error) {
    console.error("Contract email failed:", error?.message || error);
    return { sent: false, reason: "error" };
  }
}
