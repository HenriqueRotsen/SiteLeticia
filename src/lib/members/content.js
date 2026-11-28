// Área de membros: regras puras (sem banco), usadas no servidor e nas telas.

import { z } from "zod";

export const MEMBERS_BUCKET = "member-content";
export const MAX_MEMBER_PDF_BYTES = 50 * 1024 * 1024;

export const MEMBERS_MIGRATION_MESSAGE =
  "Para usar a área de membros é preciso rodar o SQL migrate-area-membros.sql no Supabase.";

export const MATERIAL_KINDS = {
  pdf: { label: "PDF", action: "Abrir PDF" },
  video: { label: "Vídeo", action: "Assistir" },
  link: { label: "Link", action: "Abrir link" }
};

export function materialKindLabel(kind) {
  return MATERIAL_KINDS[kind]?.label || "Material";
}

/** Só https (ou http, que vira https). Devolve null se não for um link válido. */
export function normalizeMemberUrl(raw) {
  const text = String(raw || "").trim();
  if (!text) return null;
  try {
    const url = new URL(/^[a-z]+:\/\//i.test(text) ? text : `https://${text}`);
    if (url.protocol === "http:") url.protocol = "https:";
    if (url.protocol !== "https:" || !url.hostname.includes(".")) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/**
 * Vídeo incorporável (YouTube ou Vimeo): endereço do player e capa.
 * Outros sites (Instagram, TikTok, Drive…) abrem numa aba nova.
 */
export function videoEmbed(rawUrl) {
  const href = normalizeMemberUrl(rawUrl);
  if (!href) return null;
  const url = new URL(href);
  const host = url.hostname.replace(/^www\.|^m\./, "");

  let youtubeId = null;
  if (host === "youtu.be") youtubeId = url.pathname.slice(1).split("/")[0];
  if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (url.pathname === "/watch") youtubeId = url.searchParams.get("v");
    const match = url.pathname.match(/^\/(?:shorts|embed|live)\/([^/?#]+)/);
    if (match) youtubeId = match[1];
  }
  if (youtubeId && /^[\w-]{6,20}$/.test(youtubeId)) {
    return {
      provider: "youtube",
      id: youtubeId,
      embedUrl: `https://www.youtube-nocookie.com/embed/${youtubeId}?rel=0`,
      thumbnail: `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`
    };
  }

  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const match = url.pathname.match(/(\d{6,})/);
    if (match) {
      return { provider: "vimeo", id: match[1], embedUrl: `https://player.vimeo.com/video/${match[1]}`, thumbnail: null };
    }
  }
  return null;
}

/** Acesso liberado depois de uma consulta ou pacote pago (ou consulta isenta). */
export function hasMemberAccess({ appointments = [], packages = [] } = {}) {
  return (
    appointments.some((item) => ["paid", "waived"].includes(item.payment_status)) ||
    packages.some((item) => item.payment_status === "paid")
  );
}

/** Recados publicados depois da última visita ao mural. */
export function unreadPostCount(posts = [], seenAt = null) {
  const seen = seenAt ? new Date(seenAt).getTime() : 0;
  return posts.filter((post) => new Date(post.created_at).getTime() > seen).length;
}

export function formatFileSize(bytes) {
  const n = Number(bytes) || 0;
  if (!n) return "";
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${(n / (1024 * 1024)).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;
}

/** Caminho no bucket para um PDF novo (nome limpo, sem acentos). */
export function memberFilePath(folder, fileName, id) {
  const base = String(fileName || "arquivo.pdf")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9.]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(-80);
  const name = base.endsWith(".pdf") ? base : `${base || "arquivo"}.pdf`;
  return `${folder}/${id}-${name}`;
}

/** O caminho veio do nosso próprio upload (pasta certa, sem "..")? */
export function isMemberFilePath(path, folder) {
  const text = String(path || "");
  return text.startsWith(`${folder}/`) && !text.includes("..") && text.endsWith(".pdf");
}

const fileSchema = z
  .object({
    path: z.string().min(3).max(300),
    name: z.string().max(200).optional(),
    size: z.number().int().min(0).max(MAX_MEMBER_PDF_BYTES).optional()
  })
  .nullable()
  .optional();

export const materialInputSchema = z.object({
  kind: z.enum(["pdf", "video", "link"]),
  title: z.string().trim().min(2).max(140),
  description: z.string().trim().max(2000).optional().default(""),
  category: z.string().trim().max(60).optional().default(""),
  url: z.string().trim().max(600).nullable().optional(),
  file: fileSchema,
  published: z.boolean().optional().default(true),
  pinned: z.boolean().optional().default(false)
});

export const postInputSchema = z.object({
  body: z.string().trim().min(1).max(4000),
  linkUrl: z.string().trim().max(600).nullable().optional(),
  linkLabel: z.string().trim().max(80).nullable().optional(),
  file: fileSchema,
  pinned: z.boolean().optional().default(false)
});

/**
 * Valida o material e monta a linha do banco. `keepFile` é o arquivo atual
 * (na edição, quando não vem um PDF novo).
 */
export function materialRow(input, { keepFile = null } = {}) {
  const base = {
    kind: input.kind,
    title: input.title,
    description: input.description || null,
    category: input.category || null,
    published: input.published !== false,
    pinned: Boolean(input.pinned),
    updated_at: new Date().toISOString()
  };
  if (input.kind === "pdf") {
    const file = input.file || keepFile;
    if (!file?.path || !isMemberFilePath(file.path, "materiais")) return { error: "Envie o PDF do material." };
    return {
      row: { ...base, url: null, storage_path: file.path, file_name: file.name || null, file_size: file.size ?? null }
    };
  }
  const url = normalizeMemberUrl(input.url);
  if (!url) return { error: input.kind === "video" ? "Cole o link do vídeo." : "Cole o link." };
  return { row: { ...base, url, storage_path: null, file_name: null, file_size: null } };
}

export function postRow(input, { keepFile = null, removeFile = false } = {}) {
  const linkUrl = input.linkUrl ? normalizeMemberUrl(input.linkUrl) : null;
  if (input.linkUrl && !linkUrl) return { error: "O link do recado não é válido." };
  const file = removeFile ? null : input.file || keepFile;
  if (file?.path && !isMemberFilePath(file.path, "mural")) return { error: "Arquivo inválido." };
  return {
    row: {
      body: input.body,
      link_url: linkUrl,
      link_label: linkUrl ? input.linkLabel || null : null,
      storage_path: file?.path || null,
      file_name: file?.path ? file.name || null : null,
      file_size: file?.path ? file.size ?? null : null,
      pinned: Boolean(input.pinned),
      updated_at: new Date().toISOString()
    }
  };
}

export function isMissingMembersTable(error) {
  const text = `${error?.code || ""} ${error?.message || ""}`;
  return /42P01|PGRST205|member_materials|member_posts|members_seen_at/.test(text);
}
