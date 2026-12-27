-- What the owner wants to sell this month. Empty means no goal was set.
alter table settings add column goal bigint check (goal > 0);
