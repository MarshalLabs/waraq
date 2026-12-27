-- The design studio: how an owner changed a template. One set of changes per template, so trying another one loses nothing.
alter table settings
  add column look jsonb not null default '{}' check (jsonb_typeof(look) = 'object' and length(look::text) < 60000),        -- what buyers see
  add column look_draft jsonb not null default '{}' check (jsonb_typeof(look_draft) = 'object' and length(look_draft::text) < 60000); -- what the owner is working on
update settings set look = jsonb_build_object(theme, jsonb_build_object('accent', accent)), look_draft = jsonb_build_object(theme, jsonb_build_object('accent', accent)) where accent ~ '^#[0-9a-f]{6}$';
create table page_versions (                       -- what was live before each publish, to go back to
  tenant_id uuid not null default app_tenant() references iam.tenants on delete cascade,
  id bigint generated always as identity, theme text not null, sections jsonb not null, look jsonb not null default '{}',
  created_at timestamptz not null default now(), primary key (tenant_id, id)
);
alter table page_versions enable row level security;
alter table page_versions force row level security;
create policy tenant_only on page_versions using (tenant_id = app_tenant()) with check (tenant_id = app_tenant());
grant select, insert, delete on page_versions to kolshi_app;
