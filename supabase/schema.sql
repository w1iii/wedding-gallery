begin;

create table if not exists public.tables (
  number integer primary key check (number > 0),
  secret_key text not null
);

create table if not exists public.shots (
  id uuid primary key default gen_random_uuid(),
  table_number integer not null references public.tables (number),
  slot integer not null check (slot between 1 and 5),
  storage_path text not null unique,
  media_type text not null check (media_type in ('photo', 'video')),
  guest_name text check (char_length(guest_name) <= 40),
  message text check (char_length(message) <= 140),
  status text not null default 'pending' check (status in ('pending', 'visible', 'hidden')),
  created_at timestamptz not null default now(),
  unique (table_number, slot)
);

alter table public.tables enable row level security;
alter table public.shots enable row level security;

revoke all on public.tables, public.shots from public, anon, authenticated;
grant select, insert, update, delete on public.tables, public.shots to service_role;

-- Public reads by URL need no storage.objects policy. Do not grant public listing or writes.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('shots', 'shots', true, 10000000, array['image/*', 'video/*'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

commit;
