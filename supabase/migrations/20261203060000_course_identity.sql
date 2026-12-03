-- Course identity for the showcase: a signature background colour and the
-- optional spine and back-cover artwork of the printed book. All three are
-- public catalog data (covers live in the public `covers` bucket), so the
-- existing table-wide SELECT grant applies; writes stay server-side only.
alter table public.courses
  add column brand_color      text check (brand_color ~ '^#[0-9a-f]{6}$'),
  add column cover_spine_path text,
  add column cover_back_path  text;

comment on column public.courses.brand_color is 'Showcase background (#rrggbb, lowercase). Null: derived from cover_theme.';
comment on column public.courses.cover_spine_path is 'Optional spine artwork in the public covers bucket.';
comment on column public.courses.cover_back_path is 'Optional back-cover artwork in the public covers bucket.';
