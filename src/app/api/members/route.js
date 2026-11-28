import { NextResponse } from "next/server";
import { requirePatient } from "@/lib/auth";
import { createSupabaseAdmin } from "@/lib/supabaseAdmin";
import { isMissingMembersTable, unreadPostCount } from "@/lib/members/content";
import { getMemberAccess } from "@/lib/members/server";

// Campos que o paciente vê (os PDFs abrem por /api/members/file, com link temporário).
const MATERIAL_FIELDS = "id, kind, title, description, category, url, file_name, file_size, pinned, created_at";
const POST_FIELDS = "id, body, link_url, link_label, file_name, file_size, storage_path, pinned, created_at, updated_at";

export async function GET() {
  const auth = await requirePatient();
  if (auth.error) return auth.error;
  const patient = auth.ctx.patient;

  const access = await getMemberAccess(patient.id);
  if (!access) return NextResponse.json({ access: false, materials: [], posts: [], unread: 0 });

  const supabase = createSupabaseAdmin();
  const [materialsRes, postsRes, seenRes] = await Promise.all([
    supabase
      .from("member_materials")
      .select(MATERIAL_FIELDS)
      .eq("published", true)
      .order("pinned", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase.from("member_posts").select(POST_FIELDS).order("created_at", { ascending: true }),
    supabase.from("patients").select("members_seen_at").eq("id", patient.id).maybeSingle()
  ]);

  if (materialsRes.error || postsRes.error) {
    const missing = isMissingMembersTable(materialsRes.error) || isMissingMembersTable(postsRes.error);
    if (missing) return NextResponse.json({ access: true, materials: [], posts: [], unread: 0 });
    return NextResponse.json({ message: "Não foi possível carregar a área de membros." }, { status: 500 });
  }

  const seenAt = seenRes.data?.members_seen_at || null;
  const posts = (postsRes.data || []).map(({ storage_path, ...post }) => ({ ...post, has_file: Boolean(storage_path) }));
  return NextResponse.json({
    access: true,
    materials: materialsRes.data || [],
    posts,
    seenAt,
    unread: unreadPostCount(posts, seenAt)
  });
}
