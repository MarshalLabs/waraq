-- Sales pages built from parts, like the first page. Empty means the page still uses its ready shape.
alter table funnels
  add column design jsonb check (design is null or (jsonb_typeof(design) = 'object' and length(design::text) < 120000)),
  add column design_draft jsonb check (design_draft is null or (jsonb_typeof(design_draft) = 'object' and length(design_draft::text) < 120000));
alter table funnels drop constraint funnels_layout_check, add constraint funnels_layout_check check (layout in ('direct','story','bundle','compare','box','column'));
