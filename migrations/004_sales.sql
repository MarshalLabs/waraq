-- Sales pages built around an offer: what arrives, the promise, a real end date, and a second version to compare.
alter table funnels
  add column stack_ar text not null default '', add column stack_en text not null default '',       -- each line: what arrives | detail | worth
  add column promise_ar text not null default '', add column promise_en text not null default '',   -- title | text
  add column body_ar text not null default '', add column body_en text not null default '',
  add column image text,
  add column choose boolean not null default false,        -- the buyer picks a size or colour of the same product
  add column ends_at timestamptz,
  add column testing boolean not null default false,
  add column b_title_ar text not null default '', add column b_title_en text not null default '',
  add column b_pitch_ar text not null default '', add column b_pitch_en text not null default '';
alter table orders add column page_version text not null default '' check (page_version in ('', 'a', 'b'));
