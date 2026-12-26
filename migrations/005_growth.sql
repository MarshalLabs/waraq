-- Subscription, outgoing messages, online payments, own domains, quotes and e-invoices.
-- Plans and domains sit with the login data: the code that serves shops cannot change them.
alter table iam.tenants add column paid_until timestamptz, add column closed_at timestamptz;
alter table iam.tenants drop constraint tenants_status_check, add constraint tenants_status_check check (status in ('active','suspended','closed'));
create table iam.plan_requests (                   -- the owner paid by transfer and asks for the plan; a person or a payment confirms it
  id uuid primary key default gen_random_uuid(), tenant_id uuid not null references iam.tenants on delete cascade,
  kind text not null default 'pay' check (kind in ('pay','refund')),
  plan text not null check (plan in ('start','grow','pro')), months int not null check (months between 1 and 12), amount bigint not null,
  note text not null default '', state text not null default 'waiting' check (state in ('waiting','accepted','refused')), created_at timestamptz not null default now()
);
create table iam.domains (
  host text primary key check (host ~ '^[a-z0-9-]+(\.[a-z0-9-]+)+$' and length(host) < 190), tenant_id uuid not null references iam.tenants on delete cascade,
  token text not null, verified_at timestamptz, created_at timestamptz not null default now()
);
create index on iam.domains (tenant_id);
create table iam.outbox (                          -- everything that leaves the system waits here until it is really done
  id bigint generated always as identity primary key, tenant_id uuid references iam.tenants on delete cascade,
  channel text not null check (channel in ('email','whatsapp','einvoice','paycheck')), kind text not null,
  recipient text not null default '', subject text not null default '', body text not null default '', data jsonb not null default '{}',
  state text not null default 'waiting' check (state in ('waiting','sent','failed','skipped')),
  tries int not null default 0, next_at timestamptz not null default now(), error text not null default '', once text unique,
  created_at timestamptz not null default now(), sent_at timestamptz
);
create index on iam.outbox (next_at) where state = 'waiting';
create index on iam.outbox (tenant_id, id desc);
alter table iam.users add column email_verified_at timestamptz;
create table iam.email_keys (                      -- links in emails: password reset and email confirmation
  token_hash bytea primary key, user_id uuid not null references iam.users on delete cascade, kind text not null check (kind in ('reset','verify')),
  expires_at timestamptz not null, used_at timestamptz
);
create table integrations (                        -- a shop's own accounts elsewhere; secrets are sealed with a key outside the database
  tenant_id uuid not null default app_tenant() references iam.tenants on delete cascade,
  kind text not null check (kind in ('pay','whatsapp','jofotara')), live boolean not null default false,
  settings jsonb not null default '{}', sealed text not null default '', checked_at timestamptz, trouble text not null default '',
  primary key (tenant_id, kind)
);
create table payments (
  tenant_id uuid not null default app_tenant() references iam.tenants on delete cascade,
  id uuid not null default gen_random_uuid(), order_id uuid not null,
  provider text not null, ref text not null, amount bigint not null check (amount > 0), currency text not null,
  state text not null default 'open' check (state in ('open','paid','failed','refunded')),
  created_at timestamptz not null default now(), paid_at timestamptz,
  primary key (tenant_id, id), unique (tenant_id, provider, ref),
  foreign key (tenant_id, order_id) references orders (tenant_id, id) on delete cascade
);
create table quotes (
  tenant_id uuid not null default app_tenant() references iam.tenants on delete cascade,
  id uuid not null default gen_random_uuid(), number bigint not null, token text not null unique,
  customer_id uuid, name text not null, phone text not null, address text not null default '', zone_id uuid, note text not null default '',
  items jsonb not null, subtotal bigint not null, shipping bigint not null, tax bigint not null, tax_bp int not null, tax_inclusive boolean not null, total bigint not null check (total >= 0), good_until date not null,
  state text not null default 'open' check (state in ('open','accepted','declined')), order_id uuid,
  created_at timestamptz not null default now(), answered_at timestamptz,
  primary key (tenant_id, id), unique (tenant_id, number),
  foreign key (tenant_id, customer_id) references customers (tenant_id, id) on delete set null (customer_id)
);
create table einvoices (
  tenant_id uuid not null default app_tenant() references iam.tenants on delete cascade,
  order_id uuid not null, kind text not null default 'sale' check (kind in ('sale','return')), uuid uuid not null default gen_random_uuid(), counter bigint not null,
  xml text not null, state text not null default 'ready' check (state in ('ready','sent','rejected')),
  qr text not null default '', answer text not null default '', created_at timestamptz not null default now(), sent_at timestamptz,
  primary key (tenant_id, order_id, kind), unique (tenant_id, counter),
  foreign key (tenant_id, order_id) references orders (tenant_id, id)
);
alter table orders add column client_key uuid, add constraint orders_client_key unique (tenant_id, client_key); -- a counter sale sent twice after the internet returns is saved once
alter table settings add column mail_orders boolean not null default true;
alter table orders drop constraint orders_payment_check, add constraint orders_payment_check check (payment in ('cod','transfer','cash','card'));
do $$ declare t text; begin
  foreach t in array array['integrations','payments','quotes','einvoices'] loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
    execute format('create policy tenant_only on %I using (tenant_id = app_tenant()) with check (tenant_id = app_tenant())', t);
  end loop;
end $$;
grant select, insert, update, delete on integrations, payments, quotes, einvoices to kolshi_app;
grant select, insert, update, delete on iam.plan_requests, iam.domains, iam.outbox, iam.email_keys to kolshi_auth;
grant usage on all sequences in schema iam to kolshi_auth;
