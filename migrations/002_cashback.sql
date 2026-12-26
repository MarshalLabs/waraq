-- A share of every accepted order goes back to the buyer as credit for next time.
alter table settings add column cashback_bp int not null default 0 check (cashback_bp between 0 and 2000);
create table credits (                 -- append only
  tenant_id uuid not null default app_tenant() references iam.tenants on delete cascade,
  id bigint generated always as identity,
  at timestamptz not null default now(),
  customer_id uuid not null, order_id uuid,
  kind text not null check (kind in ('earned','taken','returned')),
  amount bigint not null check (case kind when 'earned' then amount > 0 else amount < 0 end),
  code text not null default '',
  primary key (tenant_id, id),
  foreign key (tenant_id, customer_id) references customers (tenant_id, id),
  foreign key (tenant_id, order_id) references orders (tenant_id, id)
);
create index on credits (tenant_id, customer_id);
create unique index on credits (tenant_id, order_id, kind);   -- one order earns once and is taken once
alter table credits enable row level security;
alter table credits force row level security;
create policy tenant_only on credits using (tenant_id = app_tenant()) with check (tenant_id = app_tenant());
grant select, insert on credits to kolshi_app;
revoke update, delete on credits from kolshi_app;
