-- LOCAL ONLY. What a Supabase project has before the first migration, for the storage: the two tables and the one
-- function the migrations write to. The files themselves are in memory (storage.mjs); the rules of a bucket — its size,
-- its types — are the ones the migrations write here.
create schema if not exists storage;
create table storage.buckets (
  id text primary key, name text not null, public boolean not null default false, file_size_limit bigint,
  allowed_mime_types text[], created_at timestamptz default now()
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets, name text, owner uuid,
  metadata jsonb, created_at timestamptz default now(), updated_at timestamptz default now()
);
alter table storage.buckets enable row level security;
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$
  select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1]
$$;
grant usage on schema storage to anon, authenticated, service_role;
grant all on all tables in schema storage to service_role;
grant select, insert, update, delete on storage.objects to anon, authenticated;
