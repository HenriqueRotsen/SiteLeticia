import { NextResponse } from "next/server";
import { requireNutritionist } from "@/lib/auth";
import { createSupabaseAdmin } from "@/lib/supabaseAdmin";
import { writeAuditLog, getClientIp } from "@/lib/audit";
import { MEMBERS_MIGRATION_MESSAGE, isMissingMembersTable, postInputSchema, postRow } from "@/lib/members/content";

export async function GET() {
  const auth = await requireNutritionist();
  if (auth.error) return auth.error;

  const { data, error } = await createSupabaseAdmin()
    .from("member_posts")
    .select("*")
    .order("created_at", { ascending: true });
  if (error) {
    if (isMissingMembersTable(error)) {
      return NextResponse.json({ posts: [], needsMigration: true, message: MEMBERS_MIGRATION_MESSAGE });
    }
    return NextResponse.json({ message: "Não foi possível carregar o mural." }, { status: 500 });
  }
  return NextResponse.json({ posts: data || [] });
}

export async function POST(request) {
  const auth = await requireNutritionist();
  if (auth.error) return auth.error;

  let input;
  try {
    input = postInputSchema.parse(await request.json());
  } catch {
    return NextResponse.json({ message: "Escreva o recado." }, { status: 400 });
  }
  const { row, error: invalid } = postRow(input);
  if (invalid) return NextResponse.json({ message: invalid }, { status: 400 });

  const { data, error } = await createSupabaseAdmin().from("member_posts").insert(row).select("*").single();
  if (error) {
    const missing = isMissingMembersTable(error);
    return NextResponse.json(
      { message: missing ? MEMBERS_MIGRATION_MESSAGE : "Não foi possível publicar o recado." },
      { status: missing ? 503 : 500 }
    );
  }

  await writeAuditLog({
    actorId: auth.ctx.user.id,
    action: "member_post_create",
    resourceType: "member_post",
    resourceId: data.id,
    ip: getClientIp(request)
  });
  return NextResponse.json({ post: data });
}
