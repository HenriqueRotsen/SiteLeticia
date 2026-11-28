"use client";

// Área de membros (Letícia): sobe materiais (PDF, vídeo, link) e escreve no mural.
// Os pacientes com consulta ou pacote pago veem tudo em /app/membros.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Eye,
  EyeOff,
  FileText,
  Link2,
  MessageCircle,
  Paperclip,
  Pencil,
  Pin,
  PinOff,
  PlayCircle,
  Plus,
  Send,
  Trash2,
  Upload,
  X
} from "lucide-react";
import AdminShell from "@/components/layout/AdminShell";
import { btnPrimary, btnSecondary, inputClassName } from "@/components/layout/AppShell";
import Badge from "@/components/ui/Badge";
import Modal from "@/components/ui/Modal";
import { useDialog } from "@/components/ui/ConfirmDialog";
import MaterialsLibrary from "@/components/members/MaterialsLibrary";
import MuralFeed from "@/components/members/MuralFeed";
import VideoModal from "@/components/members/VideoModal";
import { uploadMemberPdf } from "@/components/members/uploadMemberPdf";
import { formatFileSize, normalizeMemberUrl, videoEmbed } from "@/lib/members/content";

const KIND_OPTIONS = [
  { id: "pdf", label: "PDF", icon: FileText, hint: "Guia, cardápio, e-book" },
  { id: "video", label: "Vídeo", icon: PlayCircle, hint: "YouTube, Vimeo, Instagram…" },
  { id: "link", label: "Link", icon: Link2, hint: "Site, artigo, pasta do Drive" }
];

const EMPTY_MATERIAL = {
  id: null,
  kind: "pdf",
  title: "",
  description: "",
  category: "",
  url: "",
  file: null,
  currentFile: null,
  published: true,
  pinned: false
};

function Feedback({ tone, text }) {
  if (!text) return null;
  const cls = tone === "error" ? "border-rose-200 bg-rose-50 text-rose-800" : "border-olive-200 bg-olive-50 text-olive-900";
  return <p className={`mb-4 rounded-xl border px-4 py-3 text-sm ${cls}`}>{text}</p>;
}

function SmallAction({ onClick, icon: Icon, children, tone = "default" }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
        tone === "danger" ? "text-rose-700 hover:bg-rose-50" : "text-graphite/65 hover:bg-olive-50 hover:text-olive-900"
      }`}
    >
      <Icon className="h-3.5 w-3.5" />
      {children}
    </button>
  );
}

function PdfPicker({ file, currentFile, onPick, uploading }) {
  const inputRef = useRef(null);
  const shown = file || currentFile;
  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(event) => {
          const picked = event.target.files?.[0];
          if (picked) onPick(picked);
          event.target.value = "";
        }}
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={uploading}
        className="flex w-full items-center gap-3 rounded-2xl border-2 border-dashed border-olive-900/15 bg-white/70 px-4 py-4 text-left transition hover:border-olive-500 hover:bg-olive-50/50"
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700">
          {shown ? <FileText className="h-5 w-5" /> : <Upload className="h-5 w-5" />}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold text-graphite">
            {shown ? shown.name || "PDF enviado" : "Escolher PDF"}
          </span>
          <span className="block text-xs text-graphite/50">
            {shown ? `${formatFileSize(shown.size)} · clique para trocar` : "Até 50 MB"}
          </span>
        </span>
      </button>
    </div>
  );
}

function MaterialEditor({ initial, categories, onCancel, onSaved }) {
  const [form, setForm] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const set = (key) => (value) => setForm((current) => ({ ...current, [key]: value }));
  const embed = form.kind === "video" ? videoEmbed(form.url) : null;
  const urlOk = form.kind === "pdf" || Boolean(normalizeMemberUrl(form.url));

  async function submit(event) {
    event.preventDefault();
    setError("");
    if (form.kind === "pdf" && !form.file && !form.currentFile) {
      setError("Escolha o PDF.");
      return;
    }
    if (!urlOk) {
      setError("Cole um link válido (https://…).");
      return;
    }
    setSaving(true);
    try {
      let file = null;
      if (form.kind === "pdf" && form.file) file = await uploadMemberPdf(form.file, "materiais");
      const res = await fetch(form.id ? `/api/admin/members/materials/${form.id}` : "/api/admin/members/materials", {
        method: form.id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: form.kind,
          title: form.title.trim(),
          description: form.description.trim(),
          category: form.category.trim(),
          url: form.kind === "pdf" ? null : form.url.trim(),
          file,
          published: form.published,
          pinned: form.pinned
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Não foi possível salvar.");
      onSaved(form.id ? "Material atualizado." : "Material publicado.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <div>
        <p className="mb-2 text-sm font-medium text-graphite">Tipo</p>
        <div className="grid grid-cols-3 gap-2">
          {KIND_OPTIONS.map((option) => {
            const Icon = option.icon;
            const active = form.kind === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => set("kind")(option.id)}
                className={`rounded-2xl border px-3 py-3 text-left transition ${
                  active ? "border-olive-700 bg-olive-50 ring-2 ring-olive-200" : "border-olive-900/10 bg-white/70 hover:bg-white"
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? "text-olive-800" : "text-graphite/50"}`} />
                <span className="mt-1.5 block text-sm font-semibold text-graphite">{option.label}</span>
                <span className="hidden text-[11px] leading-4 text-graphite/50 sm:block">{option.hint}</span>
              </button>
            );
          })}
        </div>
      </div>

      {form.kind === "pdf" ? (
        <PdfPicker file={form.file} currentFile={form.currentFile} onPick={set("file")} uploading={saving} />
      ) : (
        <label className="block text-sm font-medium text-graphite">
          {form.kind === "video" ? "Link do vídeo" : "Link"}
          <input
            type="url"
            inputMode="url"
            value={form.url}
            onChange={(event) => set("url")(event.target.value)}
            placeholder={form.kind === "video" ? "https://www.youtube.com/watch?v=…" : "https://…"}
            className={inputClassName("mt-1")}
            required
          />
          <span className="mt-1 block text-xs font-normal text-graphite/50">
            {form.kind === "video"
              ? embed
                ? "Vídeo reconhecido: o paciente assiste aqui mesmo no site."
                : "YouTube e Vimeo abrem dentro do site; outros (Instagram, TikTok) abrem numa aba nova."
              : "Abre numa aba nova."}
          </span>
        </label>
      )}

      {embed?.thumbnail ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={embed.thumbnail} alt="" className="aspect-video w-full max-w-sm rounded-2xl object-cover" />
      ) : null}

      <label className="block text-sm font-medium text-graphite">
        Título
        <input
          value={form.title}
          onChange={(event) => set("title")(event.target.value)}
          placeholder={form.kind === "video" ? "Ex.: Panqueca proteica de banana" : "Ex.: Guia de lanches práticos"}
          className={inputClassName("mt-1")}
          required
          minLength={2}
          maxLength={140}
        />
      </label>

      <label className="block text-sm font-medium text-graphite">
        Descrição <span className="font-normal text-graphite/45">(o que é e para quem serve)</span>
        <textarea
          value={form.description}
          onChange={(event) => set("description")(event.target.value)}
          rows={4}
          maxLength={2000}
          placeholder="Ex.: 20 opções de lanches com até 200 kcal, para levar na bolsa ou comer no trabalho."
          className={inputClassName("mt-1")}
        />
      </label>

      <label className="block text-sm font-medium text-graphite">
        Categoria <span className="font-normal text-graphite/45">(opcional)</span>
        <input
          value={form.category}
          onChange={(event) => set("category")(event.target.value)}
          list="member-categories"
          maxLength={60}
          placeholder="Ex.: Receitas, Guias, Bariátrica"
          className={inputClassName("mt-1")}
        />
        <datalist id="member-categories">
          {categories.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      </label>

      <div className="flex flex-col gap-2 sm:flex-row sm:gap-6">
        <label className="flex items-center gap-2 text-sm text-graphite">
          <input type="checkbox" checked={form.published} onChange={(event) => set("published")(event.target.checked)} />
          Visível para os pacientes
        </label>
        <label className="flex items-center gap-2 text-sm text-graphite">
          <input type="checkbox" checked={form.pinned} onChange={(event) => set("pinned")(event.target.checked)} />
          Destacar no topo
        </label>
      </div>

      {error ? <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p> : null}

      <div className="sticky bottom-0 -mx-1 flex flex-col-reverse gap-2 border-t border-olive-900/10 bg-porcelain px-1 pt-4 sm:flex-row sm:justify-end">
        <button type="button" onClick={onCancel} className={btnSecondary()} disabled={saving}>
          Cancelar
        </button>
        <button type="submit" disabled={saving || !form.title.trim()} className={btnPrimary()}>
          {saving ? (form.kind === "pdf" && form.file ? "Enviando PDF…" : "Salvando…") : form.id ? "Salvar material" : "Publicar material"}
        </button>
      </div>
    </form>
  );
}

function PostComposer({ editing, onCancelEdit, onSaved }) {
  const [body, setBody] = useState("");
  const [showLink, setShowLink] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [linkLabel, setLinkLabel] = useState("");
  const [file, setFile] = useState(null);
  const [currentFile, setCurrentFile] = useState(null);
  const [removeFile, setRemoveFile] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef(null);

  useEffect(() => {
    setBody(editing?.body || "");
    setLinkUrl(editing?.link_url || "");
    setLinkLabel(editing?.link_label || "");
    setShowLink(Boolean(editing?.link_url));
    setFile(null);
    setCurrentFile(editing?.storage_path ? { name: editing.file_name, size: editing.file_size } : null);
    setRemoveFile(false);
    setPinned(Boolean(editing?.pinned));
    setError("");
  }, [editing]);

  const embed = linkUrl ? videoEmbed(linkUrl) : null;
  const attached = file || (!removeFile ? currentFile : null);

  async function submit(event) {
    event.preventDefault();
    if (!body.trim()) return;
    if (linkUrl.trim() && !normalizeMemberUrl(linkUrl)) {
      setError("O link não é válido (use https://…).");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const uploaded = file ? await uploadMemberPdf(file, "mural") : null;
      const res = await fetch(editing ? `/api/admin/members/posts/${editing.id}` : "/api/admin/members/posts", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          body: body.trim(),
          linkUrl: linkUrl.trim() || null,
          linkLabel: linkLabel.trim() || null,
          file: uploaded,
          removeFile: Boolean(editing && removeFile && !uploaded),
          pinned
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Não foi possível publicar.");
      if (!editing) {
        setBody("");
        setLinkUrl("");
        setLinkLabel("");
        setShowLink(false);
        setFile(null);
        setPinned(false);
      }
      onSaved(editing ? "Recado atualizado." : "Recado publicado no mural.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      className="sticky bottom-3 z-10 mt-5 rounded-3xl border border-olive-900/10 bg-porcelain/95 p-3 shadow-lg backdrop-blur sm:p-4"
    >
      {editing ? (
        <div className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
          Editando recado
          <button type="button" onClick={onCancelEdit} className="inline-flex items-center gap-1 hover:underline">
            <X className="h-3.5 w-3.5" /> Cancelar
          </button>
        </div>
      ) : null}

      <textarea
        value={body}
        onChange={(event) => setBody(event.target.value)}
        rows={3}
        maxLength={4000}
        placeholder="Escreva um recado para os pacientes…"
        className={inputClassName("resize-y")}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) submit(event);
        }}
      />

      {showLink ? (
        <div className="mt-2 grid gap-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <input
            type="url"
            inputMode="url"
            value={linkUrl}
            onChange={(event) => setLinkUrl(event.target.value)}
            placeholder="Link (vídeo do YouTube, site…)"
            className={inputClassName()}
          />
          <input
            value={linkLabel}
            onChange={(event) => setLinkLabel(event.target.value)}
            maxLength={80}
            placeholder={embed ? "Título do vídeo" : "Texto do botão"}
            className={inputClassName()}
          />
        </div>
      ) : null}

      {attached ? (
        <div className="mt-2 inline-flex max-w-full items-center gap-2 rounded-xl border border-rose-200 bg-white px-3 py-1.5 text-xs">
          <FileText className="h-4 w-4 shrink-0 text-rose-700" />
          <span className="truncate font-semibold text-graphite">{attached.name || "PDF"}</span>
          <button
            type="button"
            onClick={() => (file ? setFile(null) : setRemoveFile(true))}
            className="text-graphite/50 hover:text-rose-700"
            aria-label="Remover PDF"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {error ? <p className="mt-2 text-sm text-rose-700">{error}</p> : null}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          <input
            ref={fileRef}
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            onChange={(event) => {
              const picked = event.target.files?.[0];
              if (picked) {
                setFile(picked);
                setRemoveFile(false);
              }
              event.target.value = "";
            }}
          />
          <SmallAction icon={Link2} onClick={() => setShowLink((value) => !value)}>
            {showLink ? "Sem link" : "Link"}
          </SmallAction>
          <SmallAction icon={Paperclip} onClick={() => fileRef.current?.click()}>
            PDF
          </SmallAction>
          <label className="ml-1 inline-flex items-center gap-1.5 text-xs font-semibold text-graphite/65">
            <input type="checkbox" checked={pinned} onChange={(event) => setPinned(event.target.checked)} />
            Fixar
          </label>
        </div>
        <button type="submit" disabled={saving || !body.trim()} className={btnPrimary()}>
          <Send className="h-4 w-4" />
          {saving ? "Publicando…" : editing ? "Salvar" : "Publicar"}
        </button>
      </div>
    </form>
  );
}

export default function AdminMembrosPage() {
  const { confirm } = useDialog();
  const [tab, setTab] = useState("materiais");
  const [materials, setMaterials] = useState([]);
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [migration, setMigration] = useState("");
  const [feedback, setFeedback] = useState({ tone: "", text: "" });
  const [editingMaterial, setEditingMaterial] = useState(null);
  const [editingPost, setEditingPost] = useState(null);
  const [video, setVideo] = useState(null);

  const load = useCallback(async () => {
    const [m, p] = await Promise.all([
      fetch("/api/admin/members/materials").then((r) => r.json()).catch(() => ({})),
      fetch("/api/admin/members/posts").then((r) => r.json()).catch(() => ({}))
    ]);
    setMaterials(m.materials || []);
    setPosts(p.posts || []);
    setMigration(m.needsMigration || p.needsMigration ? m.message || p.message : "");
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const categories = useMemo(
    () => [...new Set(materials.map((item) => item.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR")),
    [materials]
  );
  const hiddenCount = materials.filter((item) => !item.published).length;

  function notify(text, tone = "success") {
    setFeedback({ tone, text });
  }

  function openMaterial(material) {
    setFeedback({ tone: "", text: "" });
    setEditingMaterial(
      material
        ? {
            ...EMPTY_MATERIAL,
            id: material.id,
            kind: material.kind,
            title: material.title,
            description: material.description || "",
            category: material.category || "",
            url: material.url || "",
            currentFile: material.storage_path ? { name: material.file_name, size: material.file_size } : null,
            published: material.published,
            pinned: material.pinned
          }
        : { ...EMPTY_MATERIAL }
    );
  }

  async function patchMaterial(material, changes, message) {
    const res = await fetch(`/api/admin/members/materials/${material.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: material.kind,
        title: material.title,
        description: material.description || "",
        category: material.category || "",
        url: material.url,
        published: material.published,
        pinned: material.pinned,
        ...changes
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return notify(data.message || "Não foi possível salvar.", "error");
    notify(message);
    load();
  }

  async function removeMaterial(material) {
    const ok = await confirm({
      title: `Excluir “${material.title}”?`,
      message: "O material sai da área de membros e o arquivo é apagado. Não dá para desfazer.",
      confirmLabel: "Excluir",
      tone: "danger"
    });
    if (!ok) return;
    const res = await fetch(`/api/admin/members/materials/${material.id}`, { method: "DELETE" });
    if (!res.ok) return notify("Não foi possível excluir.", "error");
    notify("Material excluído.");
    load();
  }

  async function patchPost(post, changes, message) {
    const res = await fetch(`/api/admin/members/posts/${post.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        body: post.body,
        linkUrl: post.link_url,
        linkLabel: post.link_label,
        pinned: post.pinned,
        ...changes
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return notify(data.message || "Não foi possível salvar.", "error");
    notify(message);
    load();
  }

  async function removePost(post) {
    const ok = await confirm({
      title: "Excluir este recado?",
      message: "Ele some do mural de todos os pacientes. Não dá para desfazer.",
      confirmLabel: "Excluir",
      tone: "danger"
    });
    if (!ok) return;
    const res = await fetch(`/api/admin/members/posts/${post.id}`, { method: "DELETE" });
    if (!res.ok) return notify("Não foi possível excluir.", "error");
    if (editingPost?.id === post.id) setEditingPost(null);
    notify("Recado excluído.");
    load();
  }

  const tabs = [
    { id: "materiais", label: "Materiais", icon: BookOpen, count: materials.length },
    { id: "mural", label: "Mural", icon: MessageCircle, count: posts.length }
  ];

  return (
    <AdminShell
      title="Área de membros"
      subtitle="Materiais e recados para quem já tem consulta ou pacote pago"
      breadcrumbs={["Admin", "Área de membros"]}
      userName="Letícia"
    >
      {migration ? <Feedback tone="error" text={migration} /> : null}
      <Feedback tone={feedback.tone} text={feedback.text} />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-2xl border border-olive-900/10 bg-white/70 p-1" role="tablist">
          {tabs.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                  active ? "bg-olive-800 text-white shadow-xs" : "text-graphite/65 hover:bg-white"
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
                <span className={`text-xs font-medium ${active ? "text-white/70" : "text-graphite/40"}`}>{item.count}</span>
              </button>
            );
          })}
        </div>
        {tab === "materiais" ? (
          <button type="button" onClick={() => openMaterial(null)} className={btnPrimary()}>
            <Plus className="h-4 w-4" />
            Novo material
          </button>
        ) : null}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {[0, 1].map((i) => (
            <div key={i} className="h-72 animate-pulse rounded-3xl bg-white/60" />
          ))}
        </div>
      ) : tab === "materiais" ? (
        <>
          {hiddenCount ? (
            <p className="mb-3 text-xs text-graphite/50">
              {hiddenCount} {hiddenCount === 1 ? "material oculto" : "materiais ocultos"} (só você vê).
            </p>
          ) : null}
          <MaterialsLibrary
            materials={materials}
            onPlayVideo={(material, embed) => setVideo({ ...embed, title: material.title, description: material.description, url: material.url })}
            isMuted={(material) => !material.published}
            emptyText="Nenhum material ainda. Clique em “Novo material” para subir um PDF, um vídeo ou um link."
            renderBadges={(material) => (!material.published ? <Badge variant="neutral">Oculto</Badge> : null)}
            renderActions={(material) => (
              <>
                <SmallAction icon={Pencil} onClick={() => openMaterial(material)}>
                  Editar
                </SmallAction>
                <SmallAction
                  icon={material.published ? EyeOff : Eye}
                  onClick={() =>
                    patchMaterial(
                      material,
                      { published: !material.published },
                      material.published ? "Material oculto dos pacientes." : "Material visível para os pacientes."
                    )
                  }
                >
                  {material.published ? "Ocultar" : "Mostrar"}
                </SmallAction>
                <SmallAction
                  icon={material.pinned ? PinOff : Pin}
                  onClick={() =>
                    patchMaterial(material, { pinned: !material.pinned }, material.pinned ? "Destaque removido." : "Material em destaque.")
                  }
                >
                  {material.pinned ? "Tirar destaque" : "Destacar"}
                </SmallAction>
                <SmallAction icon={Trash2} tone="danger" onClick={() => removeMaterial(material)}>
                  Excluir
                </SmallAction>
              </>
            )}
          />
        </>
      ) : (
        <div className="mx-auto max-w-3xl">
          <MuralFeed
            posts={posts}
            onPlayVideo={setVideo}
            autoScroll={false}
            emptyText="O mural está vazio. Escreva abaixo o primeiro recado: uma dica, uma receita nova, um aviso."
            renderActions={(post) => (
              <>
                <SmallAction icon={Pencil} onClick={() => setEditingPost(post)}>
                  Editar
                </SmallAction>
                <SmallAction
                  icon={post.pinned ? PinOff : Pin}
                  onClick={() => patchPost(post, { pinned: !post.pinned }, post.pinned ? "Recado desafixado." : "Recado fixado no topo.")}
                >
                  {post.pinned ? "Desafixar" : "Fixar"}
                </SmallAction>
                <SmallAction icon={Trash2} tone="danger" onClick={() => removePost(post)}>
                  Excluir
                </SmallAction>
              </>
            )}
          />
          <PostComposer
            editing={editingPost}
            onCancelEdit={() => setEditingPost(null)}
            onSaved={(message) => {
              setEditingPost(null);
              notify(message);
              load();
            }}
          />
        </div>
      )}

      <Modal
        open={Boolean(editingMaterial)}
        onClose={() => setEditingMaterial(null)}
        title={editingMaterial?.id ? "Editar material" : "Novo material"}
        size="lg"
      >
        {editingMaterial ? (
          <MaterialEditor
            key={editingMaterial.id || "new"}
            initial={editingMaterial}
            categories={categories}
            onCancel={() => setEditingMaterial(null)}
            onSaved={(message) => {
              setEditingMaterial(null);
              notify(message);
              load();
            }}
          />
        ) : null}
      </Modal>

      <VideoModal video={video} onClose={() => setVideo(null)} />
    </AdminShell>
  );
}
