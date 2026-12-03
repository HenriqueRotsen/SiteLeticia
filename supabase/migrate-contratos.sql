-- Contratos: modelos, envio para o paciente e assinatura eletrônica na plataforma.
-- O acesso é feito pelas rotas do site (service role); RLS fica ligada e sem políticas
-- públicas, para ninguém ler contratos direto pelo navegador.
-- Rode uma vez no SQL Editor do Supabase (pode rodar de novo sem problema).

create table if not exists public.contract_templates (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.contracts (
  id uuid primary key default gen_random_uuid(),
  template_id uuid references public.contract_templates (id) on delete set null,
  patient_id uuid not null references public.patients (id) on delete restrict,
  title text not null,
  -- Texto final, já com os campos preenchidos. Nunca é alterado depois do envio.
  body text not null,
  -- SHA-256 de título + texto, calculado no envio e conferido na assinatura.
  content_hash text not null,
  status text not null default 'pending' check (status in ('pending', 'signed', 'cancelled')),
  sent_at timestamptz not null default now(),
  signed_at timestamptz,
  cancelled_at timestamptz,
  -- Registros de assinatura: nome, CPF mascarado, e-mail, IP, navegador, hash e data.
  professional_signature jsonb,
  patient_signature jsonb,
  created_by uuid references auth.users (id)
);

create index if not exists contracts_patient_idx on public.contracts (patient_id, sent_at desc);
create index if not exists contracts_hash_idx on public.contracts (content_hash);

alter table public.contract_templates enable row level security;
alter table public.contracts enable row level security;

-- Um contrato assinado não pode ter o texto alterado nem ser apagado.
create or replace function public.contracts_protect_signed() returns trigger as $$
begin
  if tg_op = 'DELETE' then
    if old.status = 'signed' then raise exception 'Contrato assinado não pode ser apagado.'; end if;
    return old;
  end if;
  if old.status = 'signed' then raise exception 'Contrato assinado não pode ser alterado.'; end if;
  if new.body is distinct from old.body or new.title is distinct from old.title or new.content_hash is distinct from old.content_hash then
    raise exception 'O texto de um contrato enviado não pode ser alterado.';
  end if;
  return new;
end;
$$ language plpgsql;

drop trigger if exists contracts_protect_signed_trg on public.contracts;
create trigger contracts_protect_signed_trg
  before update or delete on public.contracts
  for each row execute function public.contracts_protect_signed();
