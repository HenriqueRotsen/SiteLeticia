"use client";

// Mural da Letícia em formato de conversa: só ela escreve. Separadores por dia,
// marcação de "novos", recados fixados no topo, link (com player de vídeo) e PDF.

import { Fragment, useEffect, useRef } from "react";
import { ExternalLink, FileText, MessageCircle, Pin, PlayCircle } from "lucide-react";
import { TIMEZONE } from "@/lib/constants";
import { formatFileSize, videoEmbed } from "@/lib/members/content";

const AVATAR = "/leticia-portrait.jpg";

function dayKey(iso) {
  return new Date(iso).toLocaleDateString("en-CA", { timeZone: TIMEZONE });
}

function dayLabel(iso) {
  const key = dayKey(iso);
  const today = dayKey(new Date().toISOString());
  const yesterday = dayKey(new Date(Date.now() - 86_400_000).toISOString());
  if (key === today) return "Hoje";
  if (key === yesterday) return "Ontem";
  return new Date(iso).toLocaleDateString("pt-BR", { timeZone: TIMEZONE, day: "numeric", month: "long", year: "numeric" });
}

function timeLabel(iso) {
  return new Date(iso).toLocaleTimeString("pt-BR", { timeZone: TIMEZONE, hour: "2-digit", minute: "2-digit" });
}

// Deixa endereços do texto clicáveis.
function Linkified({ text }) {
  const parts = String(text || "").split(/(https?:\/\/[^\s]+)/g);
  return parts.map((part, index) =>
    /^https?:\/\//.test(part) ? (
      <a key={index} href={part} target="_blank" rel="noopener noreferrer" className="break-all font-medium text-olive-800 underline">
        {part}
      </a>
    ) : (
      <Fragment key={index}>{part}</Fragment>
    )
  );
}

export function postFileHref(post) {
  return `/api/members/file/post/${post.id}`;
}

function PostAttachments({ post, onPlayVideo }) {
  const embed = post.link_url ? videoEmbed(post.link_url) : null;
  const hasFile = post.has_file ?? Boolean(post.storage_path);

  return (
    <>
      {post.link_url && embed ? (
        <button
          type="button"
          onClick={() => onPlayVideo?.({ title: post.link_label || "Vídeo", url: post.link_url, ...embed })}
          className="group mt-3 block w-full overflow-hidden rounded-xl border border-olive-900/10 bg-white text-left"
        >
          <span className="relative block aspect-video bg-linen">
            {embed.thumbnail ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={embed.thumbnail}
                alt=""
                loading="lazy"
                onError={(event) => {
                  event.currentTarget.style.display = "none";
                }}
                className="h-full w-full object-cover"
              />
            ) : null}
            <span className="absolute inset-0 flex items-center justify-center bg-graphite/10 transition group-hover:bg-graphite/20">
              <PlayCircle className="h-12 w-12 text-white drop-shadow" strokeWidth={1.5} />
            </span>
          </span>
          <span className="block px-3 py-2 text-sm font-semibold text-graphite">{post.link_label || "Assistir vídeo"}</span>
        </button>
      ) : post.link_url ? (
        <a
          href={post.link_url}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-olive-900/10 bg-white px-3 py-2.5 text-sm font-semibold text-olive-900 hover:bg-olive-50"
        >
          <span className="min-w-0 truncate">{post.link_label || post.link_url}</span>
          <ExternalLink className="h-4 w-4 shrink-0" />
        </a>
      ) : null}

      {hasFile ? (
        <a
          href={postFileHref(post)}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 flex items-center gap-3 rounded-xl border border-rose-200/70 bg-white px-3 py-2.5 hover:bg-rose-50/60"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-100 text-rose-700">
            <FileText className="h-5 w-5" strokeWidth={1.6} />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-graphite">{post.file_name || "Arquivo PDF"}</span>
            <span className="block text-xs text-graphite/50">{["PDF", formatFileSize(post.file_size)].filter(Boolean).join(" · ")}</span>
          </span>
        </a>
      ) : null}
    </>
  );
}

function Bubble({ post, onPlayVideo, actions, highlight = false }) {
  return (
    <div>
      <div className="flex items-end gap-2.5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={AVATAR} alt="" className="h-8 w-8 shrink-0 rounded-full object-cover ring-2 ring-white" />
        <div

          className={`min-w-0 max-w-[min(36rem,100%)] flex-1 rounded-2xl rounded-bl-md border px-4 py-3 shadow-xs ${
            highlight ? "border-olive-300 bg-olive-50" : "border-olive-900/10 bg-white/90"
          }`}
        >
          <p className="whitespace-pre-line break-words text-[15px] leading-6 text-graphite">
            <Linkified text={post.body} />
          </p>
          <PostAttachments post={post} onPlayVideo={onPlayVideo} />
          <p className="mt-2 flex items-center justify-end gap-1.5 text-[11px] text-graphite/40">
            {post.pinned ? <Pin className="h-3 w-3" /> : null}
            {timeLabel(post.created_at)}
            {post.updated_at && new Date(post.updated_at) - new Date(post.created_at) > 60_000 ? " · editado" : ""}
          </p>
        </div>
      </div>
      {actions ? <div className="mt-1 flex flex-wrap gap-1 pl-10">{actions}</div> : null}
    </div>
  );
}

/**
 * posts: em ordem cronológica. seenAt: última visita (marca a partir de onde são novos).
 * renderActions(post): botões da Letícia (editar, fixar, excluir).
 */
export default function MuralFeed({ posts, seenAt = null, onPlayVideo, renderActions, emptyText, autoScroll = true }) {
  const endRef = useRef(null);
  const pinned = posts.filter((post) => post.pinned);
  const seen = seenAt ? new Date(seenAt).getTime() : null;
  const firstNewId = seen != null ? posts.find((post) => new Date(post.created_at).getTime() > seen)?.id : null;

  useEffect(() => {
    if (autoScroll && posts.length) endRef.current?.scrollIntoView({ block: "end" });
  }, [autoScroll, posts.length]);

  if (!posts.length) {
    return (
      <div className="flex flex-col items-center rounded-3xl border border-dashed border-olive-900/15 bg-porcelain/60 px-6 py-14 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-olive-100 text-olive-800">
          <MessageCircle className="h-7 w-7" strokeWidth={1.6} />
        </span>
        <p className="mt-4 max-w-sm text-sm leading-6 text-graphite/60">
          {emptyText || "Os recados da Letícia vão aparecer aqui."}
        </p>
      </div>
    );
  }

  let lastDay = null;
  return (
    <div>
      {pinned.length ? (
        <div className="mb-5 space-y-2">
          {pinned.map((post) => (
            <div key={`pin-${post.id}`} className="flex items-start gap-3 rounded-2xl border border-olive-200 bg-olive-50/80 px-4 py-3">
              <Pin className="mt-0.5 h-4 w-4 shrink-0 text-olive-800" />
              <p className="line-clamp-2 min-w-0 text-sm leading-6 text-olive-950">{post.body}</p>
            </div>
          ))}
        </div>
      ) : null}

      <div className="space-y-4 rounded-3xl bg-gradient-to-b from-linen/60 to-porcelain/40 px-3 py-5 sm:px-5">
        {posts.map((post) => {
          const day = dayKey(post.created_at);
          const showDay = day !== lastDay;
          lastDay = day;
          return (
            <Fragment key={post.id}>
              {showDay ? (
                <div className="flex justify-center">
                  <span className="rounded-full bg-white/80 px-3 py-1 text-[11px] font-semibold text-graphite/50 shadow-xs">
                    {dayLabel(post.created_at)}
                  </span>
                </div>
              ) : null}
              {post.id === firstNewId ? (
                <div className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-wide text-rose-700">
                  <span className="h-px flex-1 bg-rose-200" />
                  Novos
                  <span className="h-px flex-1 bg-rose-200" />
                </div>
              ) : null}
              <Bubble post={post} onPlayVideo={onPlayVideo} actions={renderActions?.(post)} highlight={post.id === firstNewId} />
            </Fragment>
          );
        })}
        <div ref={endRef} />
      </div>
    </div>
  );
}
