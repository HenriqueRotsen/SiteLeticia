import { NextResponse } from "next/server";
import { requireNutritionist } from "@/lib/auth";
import { createSupabaseAdmin } from "@/lib/supabaseAdmin";
import { writeAuditLog, getClientIp } from "@/lib/audit";
import {
  MEMBERS_MIGRATION_MESSAGE,
  isMissingMembersTable,
  materialInputSchema,
  materialRow
} from "@/lib/members/content";

export async function GET() {
  const auth = await requireNutritionist();
  if (auth.error) return auth.error;

  const { data, error } = await createSupabaseAdmin()
    .from("member_materials")
    .select("*")
    .order("pinned", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) {
    if (isMissingMembersTable(error)) {
      return NextResponse.json({ materials: [], needsMigration: true, message: MEMBERS_MIGRATION_MESSAGE });
    }
    return NextResponse.json({ message: "Não foi possível carregar os materiais." }, { status: 500 });
  }
  return NextResponse.json({ materials: data || [] });
}

export async function POST(request) {
  const auth = await requireNutritionist();
  if (auth.error) return auth.error;

  let input;
  try {
    input = materialInputSchema.parse(await request.json());
  } catch {
    return NextResponse.json({ message: "Confira o título e o tipo do material." }, { status: 400 });
  }
  const { row, error: invalid } = materialRow(input);
  if (invalid) return NextResponse.json({ message: invalid }, { status: 400 });

  const { data, error } = await createSupabaseAdmin().from("member_materials").insert(row).select("*").single();
  if (error) {
    const missing = isMissingMembersTable(error);
    return NextResponse.json(
      { message: missing ? MEMBERS_MIGRATION_MESSAGE : "Não foi possível salvar o material." },
      { status: missing ? 503 : 500 }
    );
  }

  await writeAuditLog({
    actorId: auth.ctx.user.id,
    action: "member_material_create",
    resourceType: "member_material",
    resourceId: data.id,
    ip: getClientIp(request)
  });
  return NextResponse.json({ material: data });
}
