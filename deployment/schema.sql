-- Office AI cloud deployment foundation. Apply only to a dedicated demo project.
-- No client-facing policies: all tables remain inaccessible to anon/authenticated.
-- Server-side access must authorize every operation before using service credentials.
begin;
create table if not exists public.office_departments (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(name) between 1 and 40)
);
create table if not exists public.office_positions (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.office_departments(id) on delete restrict,
  name text not null check (length(name) between 1 and 40),
  unique (department_id, name), unique (id, department_id)
);
create table if not exists public.office_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (length(name) between 1 and 40),
  email text not null unique check (length(email) between 3 and 254),
  role text not null check (role in ('admin', 'employee')),
  active boolean not null default true,
  department_id uuid references public.office_departments(id) on delete restrict,
  position_id uuid,
  foreign key (position_id, department_id) references public.office_positions(id, department_id) on delete restrict,
  check (position_id is null or department_id is not null)
);
create table if not exists public.office_documents (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 250),
  sections jsonb not null check (jsonb_typeof(sections) = 'array'),
  visibility text not null check (visibility in ('all', 'department', 'position', 'user')),
  created_at timestamptz not null default now()
);
create table if not exists public.office_document_departments (
  document_id uuid not null references public.office_documents(id) on delete cascade,
  department_id uuid not null references public.office_departments(id) on delete restrict,
  primary key (document_id, department_id)
);
create table if not exists public.office_document_positions (
  document_id uuid not null references public.office_documents(id) on delete cascade,
  department_id uuid not null references public.office_departments(id) on delete restrict,
  position_id uuid not null,
  primary key (document_id, department_id, position_id),
  foreign key (position_id, department_id) references public.office_positions(id, department_id) on delete restrict
);
create table if not exists public.office_document_users (
  document_id uuid not null references public.office_documents(id) on delete cascade,
  user_id uuid not null references public.office_profiles(id) on delete cascade,
  primary key (document_id, user_id)
);
create table if not exists public.office_document_vectors (
  document_id uuid not null references public.office_documents(id) on delete cascade,
  chunk_hash text not null,
  model text not null,
  vector jsonb not null check (jsonb_typeof(vector) = 'array'),
  primary key (document_id, chunk_hash, model)
);
alter table public.office_departments enable row level security;
alter table public.office_positions enable row level security;
alter table public.office_profiles enable row level security;
alter table public.office_documents enable row level security;
alter table public.office_document_departments enable row level security;
alter table public.office_document_positions enable row level security;
alter table public.office_document_users enable row level security;
alter table public.office_document_vectors enable row level security;
revoke all on public.office_departments, public.office_positions, public.office_profiles, public.office_documents, public.office_document_departments, public.office_document_positions, public.office_document_users, public.office_document_vectors from public, anon, authenticated;
-- Automatic Data API grants are disabled in the project. Explicitly grant only the server role.
grant usage on schema public to service_role;
grant select, insert, update, delete on public.office_departments, public.office_positions, public.office_profiles, public.office_documents, public.office_document_departments, public.office_document_positions, public.office_document_users, public.office_document_vectors to service_role;
commit;
