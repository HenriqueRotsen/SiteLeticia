"use client";

// Envia um PDF da área de membros direto para o Storage (sem passar pelo servidor,
// que limita o tamanho do corpo). O servidor só autoriza e devolve o caminho.

import { createClient } from "@/lib/supabase/client";
import { MAX_MEMBER_PDF_BYTES } from "@/lib/members/content";

export async function uploadMemberPdf(file, folder) {
  if (!file) throw new Error("Escolha um PDF.");
  const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
  if (!isPdf) throw new Error("Só PDFs.");
  if (file.size > MAX_MEMBER_PDF_BYTES) throw new Error("O PDF pode ter até 50 MB.");

  const res = await fetch("/api/admin/members/upload", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ folder, fileName: file.name, size: file.size })
  });
  const target = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(target.message || "Não foi possível enviar o PDF.");

  if (!target.demo) {
    const supabase = createClient();
    const { error } = await supabase.storage
      .from(target.bucket)
      .uploadToSignedUrl(target.path, target.token, file, { contentType: "application/pdf" });
    if (error) throw new Error("O envio do PDF falhou. Tente de novo.");
  }

  return { path: target.path, name: file.name, size: file.size };
}
