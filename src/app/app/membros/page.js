"use client";

// Área de membros do paciente: materiais (PDFs, vídeos, links) e mural de recados da Letícia.
// Abre depois da primeira consulta ou pacote pago.

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, CalendarPlus, Lock, MessageCircle, Package } from "lucide-react";
import PatientShell from "@/components/layout/PatientShell";
import { btnPrimary, btnSecondary } from "@/components/layout/AppShell";
import MaterialsLibrary from "@/components/members/MaterialsLibrary";
import MuralFeed from "@/components/members/MuralFeed";
import VideoModal from "@/components/members/VideoModal";

function Tabs({ tab, onTab, unread, counts }) {
  const items = [
    { id: "materiais", label: "Materiais", icon: BookOpen, count: counts.materials },
    { id: "mural", label: "Mural", icon: MessageCircle, badge: unread }
  ];
  return (
    <div className="mb-5 inline-flex w-full rounded-2xl border border-olive-900/10 bg-white/70 p-1 sm:w-auto" role="tablist">
      {items.map((item) => {
        const Icon = item.icon;
        const active = tab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onTab(item.id)}
            className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition sm:flex-none ${
              active ? "bg-olive-800 text-white shadow-xs" : "text-graphite/65 hover:bg-white"
            }`}
          >
            <Icon className="h-4 w-4" />
            {item.label}
            {item.badge ? (
              <span className="rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                {item.badge > 9 ? "9+" : item.badge}
              </span>
            ) : item.count ? (
              <span className={`text-xs font-medium ${active ? "text-white/70" : "text-graphite/40"}`}>{item.count}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

function LockedCard() {
  return (
    <div className="overflow-hidden rounded-3xl border border-olive-900/10 bg-porcelain/95 shadow-card">
      <div className="bg-gradient-to-br from-olive-100 via-linen to-rose-50 px-6 py-10 text-center sm:px-10">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-white/85 text-olive-800 shadow-sm">
          <Lock className="h-8 w-8" strokeWidth={1.6} />
        </span>
        <h2 className="mt-5 font-display text-2xl text-graphite">Sua área de membros está quase pronta</h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-graphite/65">
          Guias em PDF, receitas em vídeo e os recados da Letícia ficam liberados assim que a sua primeira consulta ou
          pacote tiver o pagamento confirmado.
        </p>
        <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
          <Link href="/app/agenda" className={btnPrimary()}>
            <CalendarPlus className="h-4 w-4" />
            Agendar consulta
          </Link>
          <Link href="/app/financeiro" className={btnSecondary()}>
            <Package className="h-4 w-4" />
            Ver pacotes
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function MembrosPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("materiais");
  const [video, setVideo] = useState(null);
  const [seenAtShown, setSeenAtShown] = useState(null);

  useEffect(() => {
    fetch("/api/members")
      .then(async (res) => {
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json.message || "Não foi possível carregar.");
        setData(json);
        setSeenAtShown(json.seenAt || null);
        if (json.unread && !(json.materials || []).length) setTab("mural");
      })
      .catch((err) => setError(err.message));
  }, []);

  const openTab = useCallback(
    (next) => {
      setTab(next);
      if (next === "mural" && data?.unread) {
        // Marca como visto; a linha "Novos" continua visível nesta visita.
        fetch("/api/members/seen", { method: "POST" }).catch(() => {});
        setData((current) => ({ ...current, unread: 0 }));
      }
    },
    [data?.unread]
  );

  const playMaterial = (material, embed) => setVideo({ ...embed, title: material.title, description: material.description, url: material.url });

  return (
    <PatientShell title="Área de membros" breadcrumbs={["Paciente", "Área de membros"]}>
      <div className="mb-6 overflow-hidden rounded-3xl border border-olive-900/10 bg-gradient-to-br from-olive-900 via-olive-800 to-olive-700 px-6 py-7 text-white shadow-card sm:px-8">
        <div className="flex items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/leticia-portrait.jpg" alt="" className="h-14 w-14 shrink-0 rounded-full object-cover ring-2 ring-white/40" />
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-white/60">Conteúdo exclusivo</p>
            <h1 className="font-display text-2xl leading-tight sm:text-3xl">Área de membros</h1>
          </div>
        </div>
        <p className="mt-4 max-w-2xl text-sm leading-6 text-white/80">
          Materiais que a Letícia preparou para o seu acompanhamento — guias, receitas e vídeos — e os recados dela no
          mural.
        </p>
      </div>

      {error ? <p className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p> : null}

      {!data && !error ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {[0, 1].map((i) => (
            <div key={i} className="h-72 animate-pulse rounded-3xl bg-white/60" />
          ))}
        </div>
      ) : null}

      {data && !data.access ? <LockedCard /> : null}

      {data?.access ? (
        <>
          <Tabs tab={tab} onTab={openTab} unread={data.unread} counts={{ materials: data.materials.length }} />
          {tab === "materiais" ? (
            <MaterialsLibrary materials={data.materials} onPlayVideo={playMaterial} />
          ) : (
            <MuralFeed posts={data.posts} seenAt={seenAtShown} onPlayVideo={setVideo} />
          )}
        </>
      ) : null}

      <VideoModal video={video} onClose={() => setVideo(null)} />
    </PatientShell>
  );
}
