// Modo demo: área de membros com materiais e recados fictícios (fica em memória).

import { materialRow, postRow, unreadPostCount } from "@/lib/members/content";

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const DAY = 86_400_000;

function seed() {
  const now = Date.now();
  const iso = (offset) => new Date(now - offset).toISOString();
  return {
    seenAt: iso(2 * DAY),
    materials: [
      {
        id: "mat-1",
        kind: "pdf",
        title: "Guia de lanches práticos",
        description:
          "20 opções de lanches com até 200 kcal para levar na bolsa ou comer no trabalho, com lista de compras no final.",
        category: "Guias",
        url: null,
        storage_path: "materiais/demo-guia-de-lanches.pdf",
        file_name: "guia-de-lanches.pdf",
        file_size: 2_340_000,
        published: true,
        pinned: true,
        created_at: iso(10 * DAY),
        updated_at: iso(10 * DAY)
      },
      {
        id: "mat-2",
        kind: "video",
        title: "Panqueca proteica de banana",
        description: "Receita rápida para o café da manhã: 3 ingredientes e 10 minutos.",
        category: "Receitas",
        url: "https://www.youtube.com/watch?v=demoReceita1",
        storage_path: null,
        file_name: null,
        file_size: null,
        published: true,
        pinned: false,
        created_at: iso(6 * DAY),
        updated_at: iso(6 * DAY)
      },
      {
        id: "mat-3",
        kind: "link",
        title: "Como ler o rótulo dos alimentos",
        description: "Material da Anvisa sobre a nova rotulagem nutricional (lupa na frente da embalagem).",
        category: "Guias",
        url: "https://www.gov.br/anvisa",
        storage_path: null,
        file_name: null,
        file_size: null,
        published: true,
        pinned: false,
        created_at: iso(4 * DAY),
        updated_at: iso(4 * DAY)
      },
      {
        id: "mat-4",
        kind: "pdf",
        title: "Cardápio de festas de fim de ano",
        description: "Rascunho: ainda não publicado.",
        category: "Cardápios",
        url: null,
        storage_path: "materiais/demo-cardapio-festas.pdf",
        file_name: "cardapio-festas.pdf",
        file_size: 860_000,
        published: false,
        pinned: false,
        created_at: iso(1 * DAY),
        updated_at: iso(1 * DAY)
      }
    ],
    posts: [
      {
        id: "post-1",
        body: "Bem-vindos à área de membros! Aqui eu vou deixar materiais e recados para o acompanhamento de vocês. 💚",
        link_url: null,
        link_label: null,
        storage_path: null,
        file_name: null,
        file_size: null,
        pinned: true,
        created_at: iso(9 * DAY),
        updated_at: iso(9 * DAY)
      },
      {
        id: "post-2",
        body: "Receita nova no canal: panqueca proteica de banana. Ótima para quem treina de manhã.",
        link_url: "https://www.youtube.com/watch?v=demoReceita1",
        link_label: "Panqueca proteica de banana",
        storage_path: null,
        file_name: null,
        file_size: null,
        pinned: false,
        created_at: iso(3 * DAY),
        updated_at: iso(3 * DAY)
      },
      {
        id: "post-3",
        body: "Lembrete: beba água ao longo do dia! Deixei abaixo a tabela de hidratação que comentei na consulta.",
        link_url: null,
        link_label: null,
        storage_path: "mural/demo-hidratacao.pdf",
        file_name: "tabela-de-hidratacao.pdf",
        file_size: 410_000,
        pinned: false,
        created_at: iso(DAY / 2),
        updated_at: iso(DAY / 2)
      }
    ]
  };
}

let store = null;
function data() {
  if (!store) store = seed();
  return store;
}

function publicPost({ storage_path, ...post }) {
  return { ...post, has_file: Boolean(storage_path) };
}

/** Devolve a resposta da rota de membros, ou null se a rota não for dela. */
export async function handleDemoMembers(request, path, method) {
  if (!path.startsWith("/api/members") && !path.startsWith("/api/admin/members")) return null;
  const db = data();
  const now = new Date().toISOString();

  if (path === "/api/members" && method === "GET") {
    const posts = db.posts.map(publicPost);
    return json({
      access: true,
      materials: db.materials.filter((item) => item.published),
      posts,
      seenAt: db.seenAt,
      unread: unreadPostCount(posts, db.seenAt)
    });
  }
  if (path === "/api/members/seen" && method === "POST") {
    db.seenAt = now;
    return json({ ok: true, seenAt: now });
  }
  if (path.startsWith("/api/members/file/")) {
    return new Response(
      "<!doctype html><meta charset=utf-8><title>PDF de demonstração</title><body style=\"font-family:sans-serif;padding:40px\"><h1>PDF de demonstração</h1><p>No site de verdade, o PDF abre aqui.</p></body>",
      { headers: { "Content-Type": "text/html; charset=utf-8" } }
    );
  }

  if (path === "/api/admin/members/upload" && method === "POST") {
    const body = await request.json().catch(() => ({}));
    const name = String(body.fileName || "arquivo.pdf").toLowerCase().replace(/[^a-z0-9.]+/g, "-");
    return json({ demo: true, bucket: "member-content", path: `${body.folder || "materiais"}/demo-${Date.now()}-${name}` });
  }

  if (path === "/api/admin/members/materials" && method === "GET") {
    return json({ materials: [...db.materials].sort((a, b) => b.pinned - a.pinned || b.created_at.localeCompare(a.created_at)) });
  }
  if (path === "/api/admin/members/materials" && method === "POST") {
    const body = await request.json().catch(() => ({}));
    const { row, error } = materialRow(body);
    if (error) return json({ message: error }, 400);
    const material = { id: `mat-${Date.now()}`, ...row, created_at: now };
    db.materials.unshift(material);
    return json({ material });
  }
  const materialMatch = path.match(/^\/api\/admin\/members\/materials\/([^/]+)$/);
  if (materialMatch) {
    const index = db.materials.findIndex((item) => item.id === materialMatch[1]);
    if (index < 0) return json({ message: "Material não encontrado." }, 404);
    if (method === "DELETE") {
      db.materials.splice(index, 1);
      return json({ ok: true });
    }
    const body = await request.json().catch(() => ({}));
    const current = db.materials[index];
    const keepFile = current.storage_path ? { path: current.storage_path, name: current.file_name, size: current.file_size } : null;
    const { row, error } = materialRow(body, { keepFile });
    if (error) return json({ message: error }, 400);
    db.materials[index] = { ...current, ...row };
    return json({ material: db.materials[index] });
  }

  if (path === "/api/admin/members/posts" && method === "GET") return json({ posts: db.posts });
  if (path === "/api/admin/members/posts" && method === "POST") {
    const body = await request.json().catch(() => ({}));
    const { row, error } = postRow(body);
    if (error) return json({ message: error }, 400);
    const post = { id: `post-${Date.now()}`, ...row, created_at: now };
    db.posts.push(post);
    return json({ post });
  }
  const postMatch = path.match(/^\/api\/admin\/members\/posts\/([^/]+)$/);
  if (postMatch) {
    const index = db.posts.findIndex((item) => item.id === postMatch[1]);
    if (index < 0) return json({ message: "Recado não encontrado." }, 404);
    if (method === "DELETE") {
      db.posts.splice(index, 1);
      return json({ ok: true });
    }
    const body = await request.json().catch(() => ({}));
    const current = db.posts[index];
    const keepFile = current.storage_path ? { path: current.storage_path, name: current.file_name, size: current.file_size } : null;
    const { row, error } = postRow(body, { keepFile, removeFile: body.removeFile === true });
    if (error) return json({ message: error }, 400);
    db.posts[index] = { ...current, ...row };
    return json({ post: db.posts[index] });
  }

  return null;
}
