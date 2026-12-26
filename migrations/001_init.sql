-- Kolshi schema. Two worlds:
--   iam.*     who people are (users, sessions, tenants). Only role kolshi_auth can read it.
--   public.*  a business's data. Only role kolshi_app can read it, and only one tenant at a time (RLS).
-- Money is always bigint in the smallest unit of the store currency (fils, agorot). Never floats.

create extension if not exists citext;
create schema iam;

-- ───────────── identity ─────────────
create table iam.tenants (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$'),
  name text not null check (length(name) between 2 and 80),
  country char(2) not null default 'JO',
  currency char(3) not null default 'JOD' check (currency in ('JOD','ILS','USD','SAR','EGP','AED')),
  plan text not null default 'trial' check (plan in ('trial','start','grow','pro')),
  status text not null default 'active' check (status in ('active','suspended')),
  trial_ends_at timestamptz not null default now() + interval '14 days',
  created_at timestamptz not null default now()
);
create table iam.users (
  id uuid primary key default gen_random_uuid(),
  email citext not null unique,
  name text not null check (length(name) between 2 and 80),
  password_hash text not null,
  totp_secret text,                    -- AES-256-GCM, key lives outside the database
  totp_enabled boolean not null default false,
  totp_last_step bigint not null default 0,
  failed_logins int not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now()
);
create table iam.memberships (
  tenant_id uuid not null references iam.tenants on delete cascade,
  user_id uuid not null references iam.users on delete cascade,
  role text not null check (role in ('owner','admin','sales','stock','accountant')),
  created_at timestamptz not null default now(),
  primary key (tenant_id, user_id)
);
create index on iam.memberships (user_id);
create table iam.sessions (
  token_hash bytea primary key,        -- sha256 of the cookie; a leaked database gives no usable session
  user_id uuid not null references iam.users on delete cascade,
  tenant_id uuid references iam.tenants on delete cascade,
  mfa_pending boolean not null default false,
  ip inet, user_agent text,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index on iam.sessions (user_id);
create table iam.recovery_codes (
  user_id uuid not null references iam.users on delete cascade,
  code_hash bytea not null,
  used_at timestamptz,
  primary key (user_id, code_hash)
);
create table iam.invites (
  token_hash bytea primary key,
  tenant_id uuid not null references iam.tenants on delete cascade,
  email citext not null,
  role text not null check (role in ('admin','sales','stock','accountant')),
  invited_by uuid references iam.users on delete set null,
  expires_at timestamptz not null default now() + interval '3 days',
  used_at timestamptz
);
create table iam.security_events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  user_id uuid, tenant_id uuid, kind text not null, ip inet, detail text
);
create index on iam.security_events (tenant_id, at desc);
create table iam.rate_limits (
  key text primary key, hits int not null, resets_at timestamptz not null
);

-- ───────────── tenant context ─────────────
create function app_tenant() returns uuid language sql stable parallel safe
  as $$ select nullif(current_setting('app.tenant_id', true), '')::uuid $$;
create function app_user() returns uuid language sql stable parallel safe
  as $$ select nullif(current_setting('app.user_id', true), '')::uuid $$;

-- Every tenant table: primary key (tenant_id, id) and foreign keys that carry tenant_id,
-- so a row can never point at another business's row even if application code is wrong.

create table settings (
  tenant_id uuid primary key default app_tenant() references iam.tenants on delete cascade,
  theme text not null default 'khayt',
  accent text check (accent ~ '^#[0-9a-f]{6}$'),
  logo text,
  name_ar text not null, name_en text not null default '',
  tagline_ar text not null default '', tagline_en text not null default '',
  announcement_ar text not null default '', announcement_en text not null default '',
  phone text not null default '', email text not null default '', address text not null default '',
  instagram text not null default '',
  transfer_note text not null default '',
  default_lang text not null default 'ar' check (default_lang in ('ar','en')),
  tax_name text not null default 'ضريبة المبيعات',
  tax_number text not null default '',
  tax_bp int not null default 0 check (tax_bp between 0 and 5000),
  tax_inclusive boolean not null default true,
  published boolean not null default false
);
create table media (
  tenant_id uuid not null default app_tenant() references iam.tenants on delete cascade,
  id uuid not null default gen_random_uuid(),
  width int not null, height int not null, bytes int not null,
  created_at timestamptz not null default now(),
  primary key (tenant_id, id)
);
create table counters (
  tenant_id uuid not null default app_tenant() references iam.tenants on delete cascade,
  name text not null, value bigint not null default 0,
  primary key (tenant_id, name)
);

-- ───────────── catalogue ─────────────
create table categories (
  tenant_id uuid not null default app_tenant() references iam.tenants on delete cascade,
  id uuid not null default gen_random_uuid(),
  slug text not null, name_ar text not null, name_en text not null default '',
  sort int not null default 0,
  primary key (tenant_id, id), unique (tenant_id, slug)
);
create table products (
  tenant_id uuid not null default app_tenant() references iam.tenants on delete cascade,
  id uuid not null default gen_random_uuid(),
  slug text not null,
  name_ar text not null check (length(name_ar) between 1 and 160), name_en text not null default '',
  body_ar text not null default '', body_en text not null default '',
  category_id uuid,
  image text,
  status text not null default 'active' check (status in ('active','draft','archived')),
  featured boolean not null default false,
  option_name text not null default '',
  created_at timestamptz not null default now(),
  primary key (tenant_id, id), unique (tenant_id, slug),
  foreign key (tenant_id, category_id) references categories (tenant_id, id) on delete set null (category_id)
);
create table variants (
  tenant_id uuid not null default app_tenant() references iam.tenants on delete cascade,
  id uuid not null default gen_random_uuid(),
  product_id uuid not null,
  sku text not null, barcode text,
  title text not null default '',
  price bigint not null check (price >= 0),
  compare_at bigint check (compare_at > price),
  low_stock int not null default 3 check (low_stock >= 0),
  active boolean not null default true,
  sort int not null default 0,
  primary key (tenant_id, id), unique (tenant_id, sku),
  foreign key (tenant_id, product_id) references products (tenant_id, id) on delete cascade
);
create index on variants (tenant_id, product_id);
create unique index on variants (tenant_id, barcode) where barcode is not null;

-- ───────────── stock ─────────────
create table locations (
  tenant_id uuid not null default app_tenant() references iam.tenants on delete cascade,
  id uuid not null default gen_random_uuid(),
  name text not null, is_default boolean not null default false,
  primary key (tenant_id, id)
);
create unique index on locations (tenant_id) where is_default;
create table stock_levels (
  tenant_id uuid not null default app_tenant() references iam.tenants on delete cascade,
  variant_id uuid not null, location_id uuid not null,
  on_hand int not null default 0 check (on_hand >= 0),
  reserved int not null default 0 check (reserved >= 0),
  value bigint not null default 0 check (value >= 0),   -- total cost of on_hand; average cost = value / on_hand
  primary key (tenant_id, variant_id, location_id),
  check (reserved <= on_hand),
  check (on_hand > 0 or value = 0),
  foreign key (tenant_id, variant_id) references variants (tenant_id, id),
  foreign key (tenant_id, location_id) references locations (tenant_id, id)
);
create table stock_moves (             -- append only
  tenant_id uuid not null default app_tenant() references iam.tenants on delete cascade,
  id bigint generated always as identity,
  at timestamptz not null default now(),
  variant_id uuid not null, location_id uuid not null,
  qty int not null check (qty <> 0),
  value bigint not null,
  reason text not null check (reason in ('opening','purchase','sale','return','adjust','transfer')),
  ref text not null default '',
  user_id uuid default app_user(),
  primary key (tenant_id, id),
  foreign key (tenant_id, variant_id) references variants (tenant_id, id),
  foreign key (tenant_id, location_id) references locations (tenant_id, id)
);
create index on stock_moves (tenant_id, variant_id, id desc);

-- ───────────── customers ─────────────
create table customers (
  tenant_id uuid not null default app_tenant() references iam.tenants on delete cascade,
  id uuid not null default gen_random_uuid(),
  name text not null check (length(name) between 1 and 120),
  phone text not null check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  email text not null default '', city text not null default '', address text not null default '',
  source text not null default 'store',
  tags text[] not null default '{}',
  blocked boolean not null default false,
  marketing_ok boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (tenant_id, id), unique (tenant_id, phone)
);
create table activities (
  tenant_id uuid not null default app_tenant() references iam.tenants on delete cascade,
  id bigint generated always as identity,
  customer_id uuid not null,
  at timestamptz not null default now(),
  kind text not null check (kind in ('note','call','system')),
  body text not null check (length(body) between 1 and 2000),
  user_id uuid default app_user(),
  primary key (tenant_id, id),
  foreign key (tenant_id, customer_id) references customers (tenant_id, id) on delete cascade
);
create index on activities (tenant_id, customer_id, at desc);
create table tasks (
  tenant_id uuid not null default app_tenant() references iam.tenants on delete cascade,
  id uuid not null default gen_random_uuid(),
  customer_id uuid, title text not null check (length(title) between 1 and 200),
  due date, done_at timestamptz, created_at timestamptz not null default now(),
  primary key (tenant_id, id),
  foreign key (tenant_id, customer_id) references customers (tenant_id, id) on delete cascade
);
create table deals (
  tenant_id uuid not null default app_tenant() references iam.tenants on delete cascade,
  id uuid not null default gen_random_uuid(),
  customer_id uuid not null, title text not null check (length(title) between 1 and 160),
  amount bigint not null default 0 check (amount >= 0),
  stage text not null default 'new' check (stage in ('new','talking','offer','won','lost')),
  updated_at timestamptz not null default now(),
  primary key (tenant_id, id),
  foreign key (tenant_id, customer_id) references customers (tenant_id, id) on delete cascade
);

-- ───────────── selling ─────────────
create table shipping_zones (
  tenant_id uuid not null default app_tenant() references iam.tenants on delete cascade,
  id uuid not null default gen_random_uuid(),
  name_ar text not null, name_en text not null default '',
  fee bigint not null check (fee >= 0), free_over bigint check (free_over >= 0),
  days text not null default '', active boolean not null default true, sort int not null default 0,
  primary key (tenant_id, id)
);
create table discounts (
  tenant_id uuid not null default app_tenant() references iam.tenants on delete cascade,
  id uuid not null default gen_random_uuid(),
  code text not null check (code ~ '^[A-Z0-9]{3,20}$'),
  kind text not null check (kind in ('percent','amount')),
  value bigint not null check (value > 0 and (kind = 'amount' or value <= 90)),
  min_subtotal bigint not null default 0,
  max_uses int, uses int not null default 0, ends_on date,
  active boolean not null default true,
  primary key (tenant_id, id), unique (tenant_id, code)
);
create table pages (
  tenant_id uuid not null default app_tenant() references iam.tenants on delete cascade,
  id uuid not null default gen_random_uuid(),
  slug text not null, title_ar text not null, title_en text not null default '',
  draft jsonb not null default '[]', live jsonb not null default '[]',
  updated_at timestamptz not null default now(),
  primary key (tenant_id, id), unique (tenant_id, slug)
);
create table funnels (
  tenant_id uuid not null default app_tenant() references iam.tenants on delete cascade,
  id uuid not null default gen_random_uuid(),
  slug text not null, layout text not null default 'direct' check (layout in ('direct','story','bundle','compare')),
  title_ar text not null, title_en text not null default '',
  pitch_ar text not null default '', pitch_en text not null default '',
  points_ar text not null default '', points_en text not null default '',
  faq_ar text not null default '', faq_en text not null default '',
  variant_id uuid not null,
  offers jsonb not null,                          -- [{qty, price}]
  bump_variant uuid, bump_price bigint check (bump_price >= 0),
  upsell_variant uuid, upsell_price bigint check (upsell_price >= 0),
  live boolean not null default false, created_at timestamptz not null default now(),
  primary key (tenant_id, id), unique (tenant_id, slug),
  foreign key (tenant_id, variant_id) references variants (tenant_id, id),
  foreign key (tenant_id, bump_variant) references variants (tenant_id, id),
  foreign key (tenant_id, upsell_variant) references variants (tenant_id, id)
);
create table visits (                              -- counts only: no visitor is identified
  tenant_id uuid not null default app_tenant() references iam.tenants on delete cascade,
  day date not null default current_date, key text not null, hits int not null default 1,
  primary key (tenant_id, day, key)
);
create table orders (
  tenant_id uuid not null default app_tenant() references iam.tenants on delete cascade,
  id uuid not null default gen_random_uuid(),
  number bigint not null, token text not null,
  channel text not null check (channel in ('store','funnel','pos','manual')),
  funnel_id uuid, customer_id uuid,
  status text not null default 'new' check (status in ('new','confirmed','shipped','delivered','cancelled','refused','returned')),
  payment text not null check (payment in ('cod','transfer','cash')),
  paid_at timestamptz, settled_at timestamptz,
  name text not null default '', phone text not null default '', city text not null default '', address text not null default '', note text not null default '',
  zone_id uuid, location_id uuid not null,
  subtotal bigint not null check (subtotal >= 0), discount bigint not null default 0 check (discount >= 0),
  shipping bigint not null default 0 check (shipping >= 0), tax bigint not null default 0 check (tax >= 0),
  total bigint not null check (total >= 0),
  tax_bp int not null default 0, tax_inclusive boolean not null default true,
  discount_code text, courier_fee bigint not null default 0 check (courier_fee >= 0),
  invoice_no bigint, invoiced_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  primary key (tenant_id, id), unique (tenant_id, number), unique (tenant_id, token), unique (tenant_id, invoice_no),
  check (discount <= subtotal),
  foreign key (tenant_id, customer_id) references customers (tenant_id, id),
  foreign key (tenant_id, funnel_id) references funnels (tenant_id, id) on delete set null (funnel_id),
  foreign key (tenant_id, zone_id) references shipping_zones (tenant_id, id) on delete set null (zone_id),
  foreign key (tenant_id, location_id) references locations (tenant_id, id)
);
create index on orders (tenant_id, created_at desc);
create index on orders (tenant_id, status, created_at desc);
create index on orders (tenant_id, customer_id);
create table order_items (
  tenant_id uuid not null default app_tenant() references iam.tenants on delete cascade,
  id uuid not null default gen_random_uuid(),
  order_id uuid not null, variant_id uuid not null,
  name text not null, sku text not null,
  qty int not null check (qty between 1 and 9999),
  price bigint not null check (price >= 0),        -- unit price
  total bigint not null check (total >= 0),
  cost bigint not null default 0,                  -- total cost, fixed when the goods leave
  kind text not null default 'main' check (kind in ('main','bump','upsell')),
  primary key (tenant_id, id),
  foreign key (tenant_id, order_id) references orders (tenant_id, id) on delete cascade,
  foreign key (tenant_id, variant_id) references variants (tenant_id, id)
);
create index on order_items (tenant_id, order_id);

-- ───────────── buying ─────────────
create table suppliers (
  tenant_id uuid not null default app_tenant() references iam.tenants on delete cascade,
  id uuid not null default gen_random_uuid(),
  name text not null check (length(name) between 1 and 120), phone text not null default '', note text not null default '',
  primary key (tenant_id, id)
);
create table purchases (
  tenant_id uuid not null default app_tenant() references iam.tenants on delete cascade,
  id uuid not null default gen_random_uuid(),
  number bigint not null, supplier_id uuid not null, location_id uuid not null,
  status text not null default 'ordered' check (status in ('ordered','received','cancelled')),
  goods bigint not null check (goods >= 0), tax bigint not null default 0 check (tax >= 0),
  total bigint not null, paid bigint not null default 0 check (paid >= 0 and paid <= total),
  created_at timestamptz not null default now(), received_at timestamptz,
  primary key (tenant_id, id), unique (tenant_id, number), check (total = goods + tax),
  foreign key (tenant_id, supplier_id) references suppliers (tenant_id, id),
  foreign key (tenant_id, location_id) references locations (tenant_id, id)
);
create table purchase_items (
  tenant_id uuid not null default app_tenant() references iam.tenants on delete cascade,
  id uuid not null default gen_random_uuid(),
  purchase_id uuid not null, variant_id uuid not null,
  qty int not null check (qty between 1 and 99999), cost bigint not null check (cost >= 0),
  primary key (tenant_id, id),
  foreign key (tenant_id, purchase_id) references purchases (tenant_id, id) on delete cascade,
  foreign key (tenant_id, variant_id) references variants (tenant_id, id)
);

-- ───────────── accounting (double entry, append only) ─────────────
create table accounts (
  tenant_id uuid not null default app_tenant() references iam.tenants on delete cascade,
  code text not null, name_ar text not null, name_en text not null,
  type text not null check (type in ('asset','liability','equity','income','expense')),
  primary key (tenant_id, code)
);
create table journal (
  tenant_id uuid not null default app_tenant() references iam.tenants on delete cascade,
  id bigint generated always as identity,
  day date not null default current_date, at timestamptz not null default now(),
  memo text not null, source text not null, ref text not null default '',
  user_id uuid default app_user(),
  primary key (tenant_id, id)
);
create index on journal (tenant_id, day);
create table journal_lines (
  tenant_id uuid not null default app_tenant() references iam.tenants on delete cascade,
  id bigint generated always as identity,
  entry_id bigint not null, account text not null,
  debit bigint not null default 0 check (debit >= 0), credit bigint not null default 0 check (credit >= 0),
  primary key (tenant_id, id),
  check ((debit = 0) <> (credit = 0)),
  foreign key (tenant_id, entry_id) references journal (tenant_id, id),
  foreign key (tenant_id, account) references accounts (tenant_id, code)
);
create index on journal_lines (tenant_id, entry_id);
create index on journal_lines (tenant_id, account);

create function check_balanced() returns trigger language plpgsql as $$
declare d bigint; c bigint;
begin
  select coalesce(sum(debit),0), coalesce(sum(credit),0) into d, c
    from journal_lines where tenant_id = new.tenant_id and entry_id = new.entry_id;
  if d <> c then raise exception 'journal entry % is not balanced (% / %)', new.entry_id, d, c; end if;
  return null;
end $$;
create constraint trigger journal_balanced after insert on journal_lines
  deferrable initially deferred for each row execute function check_balanced();

create table audit_log (               -- append only
  tenant_id uuid not null default app_tenant() references iam.tenants on delete cascade,
  id bigint generated always as identity,
  at timestamptz not null default now(), user_id uuid default app_user(),
  action text not null, target text not null default '', detail jsonb not null default '{}',
  primary key (tenant_id, id)
);

-- ───────────── row level security on every tenant table ─────────────
do $$ declare t text; begin
  for t in select table_name from information_schema.columns
           where table_schema = 'public' and column_name = 'tenant_id' loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
    execute format('create policy tenant_only on %I using (tenant_id = app_tenant()) with check (tenant_id = app_tenant())', t);
  end loop;
end $$;

-- ───────────── least privilege ─────────────
revoke all on schema public, iam from public;
grant usage on schema public to kolshi_app;
grant select, insert, update, delete on all tables in schema public to kolshi_app;
grant usage on all sequences in schema public to kolshi_app;
revoke update, delete on journal, journal_lines, stock_moves, audit_log from kolshi_app;
revoke delete on orders, order_items, purchases, accounts, counters, stock_levels from kolshi_app;
revoke update, delete on accounts from kolshi_app;

grant usage on schema iam to kolshi_auth;
grant select, insert, update, delete on all tables in schema iam to kolshi_auth;
grant usage on all sequences in schema iam to kolshi_auth;
revoke update, delete on iam.security_events from kolshi_auth;
