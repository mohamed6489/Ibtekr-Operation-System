-- LOCAL ONLY. What the live database calls a function with: `net` sends the request, and `vault` holds the secrets. Here a
-- call is written down in net.sent and goes nowhere: a journey reads it, and knocks itself (`shop.knock`). Run after the
-- migrations, which set up their jobs only where the real ones are.
create schema net;
create table net.sent (
  id bigint generated always as identity primary key, url text not null, headers jsonb, body jsonb,
  at timestamptz not null default now()
);
create function net.http_post(
  url text, body jsonb default '{}', params jsonb default '{}',
  headers jsonb default '{"Content-Type":"application/json"}', timeout_milliseconds integer default 5000
) returns bigint language sql security definer as $$
  insert into net.sent (url, headers, body) values ($1, $4, $2) returning id
$$;
grant usage on schema net to anon, authenticated, service_role;

create schema vault;
create table vault.decrypted_secrets (name text primary key, decrypted_secret text not null);
insert into vault.decrypted_secrets (name, decrypted_secret) values
  ('sync_secret', 'real-sync-secret'), ('app_resend', '{"key":"re_real_0000000000"}');
grant usage on schema vault to service_role;
grant select on vault.decrypted_secrets to service_role;
