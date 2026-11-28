"use client";

// Biblioteca de materiais: busca, filtro por tipo e por categoria, destaques primeiro.

import { useMemo, useState } from "react";
import { BookOpen, Search } from "lucide-react";
import MaterialCard from "@/components/members/MaterialCard";
import { inputClassName } from "@/components/layout/AppShell";
import { normalizeText } from "@/lib/table/smart-table";

const TYPE_FILTERS = [
  { id: "all", label: "Todos" },
  { id: "pdf", label: "PDFs" },
  { id: "video", label: "Vídeos" },
  { id: "link", label: "Links" }
];

function Chip({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
        active ? "bg-olive-800 text-white shadow-xs" : "border border-olive-900/10 bg-white/70 text-graphite/70 hover:bg-white"
      }`}
    >
      {children}
    </button>
  );
}

export default function MaterialsLibrary({ materials, onPlayVideo, renderActions, renderBadges, isMuted, emptyText }) {
  const [query, setQuery] = useState("");
  const [type, setType] = useState("all");
  const [category, setCategory] = useState("");

  const categories = useMemo(
    () => [...new Set(materials.map((item) => item.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR")),
    [materials]
  );
  const typesPresent = new Set(materials.map((item) => item.kind));

  const filtered = useMemo(() => {
    const q = normalizeText(query);
    return materials.filter((item) => {
      if (type !== "all" && item.kind !== type) return false;
      if (category && item.category !== category) return false;
      if (!q) return true;
      return normalizeText(`${item.title} ${item.description || ""} ${item.category || ""}`).includes(q);
    });
  }, [materials, query, type, category]);

  if (!materials.length) {
    return (
      <div className="flex flex-col items-center rounded-3xl border border-dashed border-olive-900/15 bg-porcelain/60 px-6 py-14 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-olive-100 text-olive-800">
          <BookOpen className="h-7 w-7" strokeWidth={1.6} />
        </span>
        <p className="mt-4 max-w-sm text-sm leading-6 text-graphite/60">
          {emptyText || "Os materiais da Letícia vão aparecer aqui."}
        </p>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-5 space-y-3">
        <label className="relative block">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-graphite/40" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar por título, assunto ou categoria"
            className={inputClassName("!pl-10")}
          />
        </label>
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {TYPE_FILTERS.filter((item) => item.id === "all" || typesPresent.has(item.id)).map((item) => (
            <Chip key={item.id} active={type === item.id} onClick={() => setType(item.id)}>
              {item.label}
            </Chip>
          ))}
          {categories.length > 1 ? <span className="mx-1 w-px shrink-0 bg-olive-900/10" aria-hidden /> : null}
          {categories.length > 1
            ? categories.map((name) => (
                <Chip key={name} active={category === name} onClick={() => setCategory(category === name ? "" : name)}>
                  {name}
                </Chip>
              ))
            : null}
        </div>
      </div>

      {filtered.length ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((material) => (
            <MaterialCard
              key={material.id}
              material={material}
              onPlayVideo={onPlayVideo}
              actions={renderActions?.(material)}
              badges={renderBadges?.(material)}
              muted={isMuted?.(material)}
            />
          ))}
        </div>
      ) : (
        <p className="rounded-2xl bg-white/60 px-4 py-8 text-center text-sm text-graphite/55">
          Nenhum material encontrado com esse filtro.
        </p>
      )}
    </div>
  );
}
