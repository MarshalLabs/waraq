-- What a template needs to know about a product: its facts, more pictures, quantity prices and its colour.
alter table products
  add column specs jsonb not null default '{}' check (jsonb_typeof(specs) = 'object' and length(specs::text) < 6000),
  add column gallery jsonb not null default '[]' check (jsonb_typeof(gallery) = 'array' and jsonb_array_length(gallery) <= 12),
  add column breaks jsonb not null default '[]' check (jsonb_typeof(breaks) = 'array' and jsonb_array_length(breaks) <= 5),
  add column tint text check (tint ~ '^#[0-9a-f]{6}$'),
  add column cut boolean not null default false;   -- the picture has no background
alter table settings alter column theme set default 'haraka';
update settings set theme = case theme when 'khayt' then 'haraka' when 'nabd' then 'haraka' when 'zahr' then 'oud' when 'laab' then 'waraq' else theme end;
