-- Round four: what shops need to sell more, and the office work that follows.

-- ───────────── reviews: only from people who received the product ─────────────
create table reviews (
  tenant_id uuid not null default app_tenant() references iam.tenants on delete cascade,
  id uuid not null default gen_random_uuid(), order_id uuid not null, product_id uuid not null,
  stars int not null check (stars between 1 and 5), body text not null default '' check (length(body) <= 1000), name text not null check (length(name) between 1 and 60),
  state text not null default 'shown' check (state in ('waiting','shown','hidden')), reply text not null default '' check (length(reply) <= 600),
  created_at timestamptz not null default now(),
  primary key (tenant_id, id), unique (tenant_id, order_id, product_id),
  foreign key (tenant_id, order_id) references orders (tenant_id, id) on delete cascade,
  foreign key (tenant_id, product_id) references products (tenant_id, id) on delete cascade
);
create index on reviews (tenant_id, product_id) where state = 'shown';
alter table settings add column reviews_wait boolean not null default false;   -- true: the owner reads each one before buyers see it

-- ───────────── baskets left at the order form ─────────────
create table baskets (
  tenant_id uuid not null default app_tenant() references iam.tenants on delete cascade,
  id uuid not null default gen_random_uuid(), token text not null unique,
  phone text not null, name text not null default '', lines jsonb not null, total bigint not null check (total >= 0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  told_at timestamptz, opened_at timestamptz, order_id uuid,                    -- opened: the buyer came back through the link
  primary key (tenant_id, id), foreign key (tenant_id, order_id) references orders (tenant_id, id)
);
create unique index on baskets (tenant_id, phone) where order_id is null;

-- ───────────── offers that apply by themselves ─────────────
create table offers (
  tenant_id uuid not null default app_tenant() references iam.tenants on delete cascade,
  id uuid not null default gen_random_uuid(), name_ar text not null check (length(name_ar) between 1 and 80), name_en text not null default '',
  kind text not null check (kind in ('bxgy','spend','sale')), category_id uuid,
  buy int not null default 0 check (buy between 0 and 50), give int not null default 0 check (give between 0 and 50),
  min_spend bigint not null default 0 check (min_spend >= 0), reward text not null default 'percent' check (reward in ('percent','amount','ship')),
  value bigint not null default 0 check (value >= 0 and (reward <> 'percent' or value <= 100)),
  starts_on date, ends_on date, active boolean not null default true, created_at timestamptz not null default now(),
  primary key (tenant_id, id), check (kind <> 'bxgy' or (buy > 0 and give > 0)),
  foreign key (tenant_id, category_id) references categories (tenant_id, id) on delete cascade
);
alter table orders add column offer_id uuid, add column offer_name text not null default '';

-- ───────────── where a buyer came from, and telling the ad account about real sales ─────────────
alter table orders add column source text not null default '', add column medium text not null default '', add column campaign text not null default '';
create index on orders (tenant_id, source) where source <> '';
create table order_ads (                            -- kept apart from the order, and wiped when it is no longer needed
  tenant_id uuid not null default app_tenant() references iam.tenants on delete cascade,
  order_id uuid not null, clicks jsonb not null default '{}', ip text not null default '', ua text not null default '', url text not null default '',
  created_at timestamptz not null default now(), primary key (tenant_id, order_id),
  foreign key (tenant_id, order_id) references orders (tenant_id, id) on delete cascade
);
alter table iam.outbox drop constraint outbox_channel_check, add constraint outbox_channel_check check (channel in ('email','whatsapp','einvoice','paycheck','ads'));
alter table integrations drop constraint integrations_kind_check, add constraint integrations_kind_check check (kind in ('pay','whatsapp','jofotara','meta','tiktok','snap'));

-- ───────────── two options together, and "tell me when it is back" ─────────────
alter table products add column option2_name text not null default '';
alter table variants add column o1 text not null default '', add column o2 text not null default '';
create table waiters (
  tenant_id uuid not null default app_tenant() references iam.tenants on delete cascade,
  id uuid not null default gen_random_uuid(), variant_id uuid not null, phone text not null,
  created_at timestamptz not null default now(), told_at timestamptz,
  primary key (tenant_id, id), unique (tenant_id, variant_id, phone),
  foreign key (tenant_id, variant_id) references variants (tenant_id, id) on delete cascade
);

-- ───────────── couriers ─────────────
create table couriers (
  tenant_id uuid not null default app_tenant() references iam.tenants on delete cascade,
  id uuid not null default gen_random_uuid(), name text not null check (length(name) between 1 and 80), phone text not null default '',
  track text not null default '' check (track = '' or track ~ '^https://'), active boolean not null default true,
  primary key (tenant_id, id)
);
alter table orders add column courier_id uuid, add column waybill text not null default '',
  add foreign key (tenant_id, courier_id) references couriers (tenant_id, id);

-- ───────────── returning part of an order ─────────────
create table credit_notes (                         -- append only
  tenant_id uuid not null default app_tenant() references iam.tenants on delete cascade,
  id uuid not null default gen_random_uuid(), number bigint not null, order_id uuid not null,
  items jsonb not null, goods bigint not null, tax bigint not null, total bigint not null check (total >= 0), restocked boolean not null default true,
  created_at timestamptz not null default now(), user_id uuid default app_user(),
  primary key (tenant_id, id), unique (tenant_id, number),
  foreign key (tenant_id, order_id) references orders (tenant_id, id)
);
alter table orders add column returned bigint not null default 0 check (returned >= 0 and returned <= total);
alter table order_items add column back int not null default 0, add constraint order_items_back_check check (back between 0 and qty);
drop index credits_tenant_id_order_id_kind_idx;
create unique index on credits (tenant_id, order_id, kind) where kind <> 'returned';

-- ───────────── staff and salaries ─────────────
create table staff (
  tenant_id uuid not null default app_tenant() references iam.tenants on delete cascade,
  id uuid not null default gen_random_uuid(), name text not null check (length(name) between 1 and 120), job text not null default '', phone text not null default '',
  salary bigint not null check (salary >= 0), started date, active boolean not null default true,
  primary key (tenant_id, id)
);
create table payslips (                             -- append only
  tenant_id uuid not null default app_tenant() references iam.tenants on delete cascade,
  id uuid not null default gen_random_uuid(), staff_id uuid not null, month text not null check (month ~ '^\d{4}-\d{2}$'),
  base bigint not null check (base >= 0), extra bigint not null default 0 check (extra >= 0), cut bigint not null default 0 check (cut >= 0), advance bigint not null default 0 check (advance >= 0),
  net bigint not null check (net >= 0 and net = base + extra - cut - advance), paid_from text not null, note text not null default '', created_at timestamptz not null default now(),
  primary key (tenant_id, id), unique (tenant_id, staff_id, month),
  foreign key (tenant_id, staff_id) references staff (tenant_id, id)
);
create table advances (                             -- append only: plus when given, minus when taken back from a salary
  tenant_id uuid not null default app_tenant() references iam.tenants on delete cascade,
  id bigint generated always as identity, staff_id uuid not null, amount bigint not null check (amount <> 0), at timestamptz not null default now(),
  primary key (tenant_id, id), foreign key (tenant_id, staff_id) references staff (tenant_id, id)
);
do $$ declare t uuid; begin
  for t in select id from iam.tenants loop
    perform set_config('app.tenant_id', t::text, true);
    insert into accounts(tenant_id, code, name_ar, name_en, type) values (t, '1120', 'سلف الموظفين', 'Staff advances', 'asset') on conflict do nothing;
  end loop;
  perform set_config('app.tenant_id', '', true);
end $$;

do $$ declare t text; begin
  foreach t in array array['reviews','baskets','offers','order_ads','waiters','couriers','credit_notes','staff','payslips','advances'] loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
    execute format('create policy tenant_only on %I using (tenant_id = app_tenant()) with check (tenant_id = app_tenant())', t);
  end loop;
end $$;
grant select, insert, update, delete on reviews, baskets, offers, order_ads, waiters, couriers, staff to kolshi_app;
grant select, insert on credit_notes, payslips, advances to kolshi_app;
revoke update, delete on credit_notes, payslips, advances from kolshi_app;
revoke delete on staff, couriers from kolshi_app;
