"use client";

// Cartão de um material da área de membros (PDF, vídeo ou link).

import { useState } from "react";
import { ExternalLink, FileText, Link2, Pin, PlayCircle } from "lucide-react";
import { MATERIAL_KINDS, formatFileSize, videoEmbed } from "@/lib/members/content";

const KIND_STYLE = {
  pdf: { icon: FileText, cover: "from-rose-50 via-linen to-amber-50", accent: "text-rose-700", chip: "bg-rose-100 text-rose-800" },
  video: { icon: PlayCircle, cover: "from-olive-100 via-linen to-olive-50", accent: "text-olive-800", chip: "bg-olive-100 text-olive-900" },
  link: { icon: Link2, cover: "from-sky-50 via-linen to-indigo-50", accent: "text-sky-800", chip: "bg-sky-100 text-sky-900" }
};

export function materialFileHref(material) {
  return `/api/members/file/material/${material.id}`;
}

function hostname(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

/**
 * Abre o material: PDF numa aba nova, vídeo do YouTube/Vimeo no player, link numa aba nova.
 * `onPlayVideo(material, embed)` é chamado quando há player.
 */
export function openMaterial(material, onPlayVideo) {
  if (material.kind === "video") {
    const embed = videoEmbed(material.url);
    if (embed && onPlayVideo) return onPlayVideo(material, embed);
  }
  const href = material.kind === "pdf" ? materialFileHref(material) : material.url;
  window.open(href, "_blank", "noopener,noreferrer");
}

export default function MaterialCard({ material, onPlayVideo, actions = null, badges = null, muted = false }) {
  const [expanded, setExpanded] = useState(false);
  const [thumbFailed, setThumbFailed] = useState(false);
  const style = KIND_STYLE[material.kind] || KIND_STYLE.link;
  const Icon = style.icon;
  const embed = material.kind === "video" ? videoEmbed(material.url) : null;
  const description = material.description || "";
  const longText = description.length > 160;
  const meta =
    material.kind === "pdf"
      ? ["PDF", formatFileSize(material.file_size)].filter(Boolean).join(" · ")
      : material.kind === "video"
        ? embed
          ? embed.provider === "youtube"
            ? "YouTube"
            : "Vimeo"
          : hostname(material.url)
        : hostname(material.url);

  return (
    <article
      className={`group flex min-w-0 flex-col overflow-hidden rounded-3xl border border-olive-900/10 bg-porcelain/95 shadow-card transition hover:-translate-y-0.5 hover:shadow-lg ${
        muted ? "opacity-70" : ""
      }`}
    >
      <button
        type="button"
        onClick={() => openMaterial(material, onPlayVideo)}
        className={`relative block aspect-[16/9] w-full overflow-hidden bg-gradient-to-br ${style.cover}`}
        aria-label={`${MATERIAL_KINDS[material.kind]?.action || "Abrir"}: ${material.title}`}
      >
        {embed?.thumbnail && !thumbFailed ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={embed.thumbnail}
            alt=""
            loading="lazy"
            onError={() => setThumbFailed(true)}
            className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <span className="flex h-full w-full items-center justify-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/80 shadow-sm ring-1 ring-olive-900/5">
              <Icon className={`h-8 w-8 ${style.accent}`} strokeWidth={1.6} />
            </span>
          </span>
        )}
        {material.kind === "video" ? (
          <span className="absolute inset-0 flex items-center justify-center bg-graphite/0 transition group-hover:bg-graphite/10">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/90 shadow-lg">
              <PlayCircle className="h-8 w-8 text-olive-800" strokeWidth={1.6} />
            </span>
          </span>
        ) : null}
        <span className={`absolute left-3 top-3 rounded-full px-2.5 py-1 text-[11px] font-semibold ${style.chip}`}>
          {MATERIAL_KINDS[material.kind]?.label || "Material"}
        </span>
        {material.pinned ? (
          <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-olive-900">
            <Pin className="h-3 w-3" />
            Destaque
          </span>
        ) : null}
      </button>

      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-1.5">
          {material.category ? (
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-olive-800/80">
              {material.category}
            </span>
          ) : null}
          {badges}
        </div>
        <h3 className="mt-1 break-words text-base font-semibold leading-snug text-graphite">{material.title}</h3>
        {description ? (
          <div className="mt-2 text-sm leading-6 text-graphite/65">
            <p className={`whitespace-pre-line ${expanded ? "" : "line-clamp-3"}`}>{description}</p>
            {longText ? (
              <button
                type="button"
                onClick={() => setExpanded((value) => !value)}
                className="mt-1 text-xs font-semibold text-olive-800 hover:underline"
              >
                {expanded ? "Mostrar menos" : "Ler mais"}
              </button>
            ) : null}
          </div>
        ) : null}

        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4">
          <span className="min-w-0 truncate text-xs text-graphite/45">{meta}</span>
          <button
            type="button"
            onClick={() => openMaterial(material, onPlayVideo)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-olive-800 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-olive-900"
          >
            {MATERIAL_KINDS[material.kind]?.action || "Abrir"}
            {material.kind === "video" && embed ? null : <ExternalLink className="h-3.5 w-3.5" />}
          </button>
        </div>
        {actions ? <div className="mt-3 flex flex-wrap gap-2 border-t border-olive-900/10 pt-3">{actions}</div> : null}
      </div>
    </article>
  );
}
