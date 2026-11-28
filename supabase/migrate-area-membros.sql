-- Área de membros: materiais (PDFs, vídeos, links) e mural de recados da Letícia.
-- Só pacientes com consulta ou pacote pago veem. Rode uma vez no SQL Editor do Supabase
-- (pode rodar de novo sem problema).

-- Materiais da biblioteca.
create table if not exists public.member_materials (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('pdf', 'video', 'link')),
  title text not null,
  description text,
  category text,
  url text,                -- vídeo ou link
  storage_path text,       -- PDF no bucket member-content
  file_name text,
  file_size integer,
  published boolean not null default true,
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint member_materials_source_check check (
    (kind = 'pdf' and storage_path is not null) or (kind <> 'pdf' and url is not null)
  )
);

create index if not exists member_materials_published_idx
  on public.member_materials (published, pinned desc, created_at desc);

-- Mural: só a Letícia escreve. Link e arquivo são opcionais.
create table if not exists public.member_posts (
  id uuid primary key default gen_random_uuid(),
  body text not null,
  link_url text,
  link_label text,
  storage_path text,
  file_name text,
  file_size integer,
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists member_posts_created_idx on public.member_posts (created_at desc);

-- Última vez que o paciente abriu o mural (para o aviso de "novos").
alter table public.patients
  add column if not exists members_seen_at timestamptz;

-- O site lê e grava pelo servidor. Pelo app direto, só a nutricionista.
alter table public.member_materials enable row level security;
alter table public.member_posts enable row level security;

drop policy if exists "member_materials_nutritionist" on public.member_materials;
create policy "member_materials_nutritionist" on public.member_materials
  for all using (public.is_nutritionist()) with check (public.is_nutritionist());

drop policy if exists "member_posts_nutritionist" on public.member_posts;
create policy "member_posts_nutritionist" on public.member_posts
  for all using (public.is_nutritionist()) with check (public.is_nutritionist());

-- Bucket privado para os PDFs (até 50 MB cada).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('member-content', 'member-content', false, 52428800, array['application/pdf'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
