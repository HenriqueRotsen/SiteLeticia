import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import { requireNutritionist } from "@/lib/auth";
import { createSupabaseAdmin } from "@/lib/supabaseAdmin";
import { MAX_MEMBER_PDF_BYTES, memberFilePath } from "@/lib/members/content";
import { membersBucket } from "@/lib/members/server";

const schema = z.object({
  folder: z.enum(["materiais", "mural"]),
  fileName: z.string().min(1).max(200),
  size: z.number().int().min(1).max(MAX_MEMBER_PDF_BYTES)
});

// Autoriza o envio de um PDF direto para o Storage (o arquivo não passa pelo servidor,
// então PDFs grandes funcionam). Devolve o caminho e o token de upload.
export async function POST(request) {
  const auth = await requireNutritionist();
  if (auth.error) return auth.error;

  let body;
  try {
    body = schema.parse(await request.json());
  } catch {
    return NextResponse.json({ message: "Envie um PDF de até 50 MB." }, { status: 400 });
  }
  if (!/\.pdf$/i.test(body.fileName)) {
    return NextResponse.json({ message: "Só PDFs." }, { status: 400 });
  }

  const path = memberFilePath(body.folder, body.fileName, randomUUID().slice(0, 8));
  const supabase = createSupabaseAdmin();
  const { data, error } = await supabase.storage.from(membersBucket()).createSignedUploadUrl(path);
  if (error || !data) {
    console.error("Member upload url failed:", error);
    const missingBucket = /bucket/i.test(String(error?.message || ""));
    return NextResponse.json(
      {
        message: missingBucket
          ? "Para enviar PDFs é preciso rodar o SQL migrate-area-membros.sql no Supabase."
          : "Não foi possível preparar o envio."
      },
      { status: missingBucket ? 503 : 500 }
    );
  }

  return NextResponse.json({ bucket: membersBucket(), path: data.path || path, token: data.token });
}
