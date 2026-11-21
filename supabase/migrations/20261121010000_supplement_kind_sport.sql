-- Suplementos de gimnasio (proteína, creatina, BCAA…) como tipo propio: casi siempre en gramos.
alter table public.supplements drop constraint if exists supplements_kind_check;
alter table public.supplements add constraint supplements_kind_check
  check (kind in ('sport', 'vitamin', 'mineral', 'omega', 'amino', 'herbal', 'other'));
