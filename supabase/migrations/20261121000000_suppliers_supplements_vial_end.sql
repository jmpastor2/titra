-- ═══════════════════════════════════════════════════════════════════════════
-- Migración 8 · Proveedores, suplementos y viales que se acaban antes de tiempo
--
--   · suppliers: los sitios donde cada persona compra (nombre, enlace, notas y uno
--     favorito). Son suyos: nadie más los ve ni la app sugiere ninguno.
--   · inventory: de qué proveedor es cada vial, lo que costó y cómo terminó
--     (finished_at + finish_reason). «Se acabó antes» es lo habitual: el vial da
--     menos tomas de las que dice la cuenta.
--   · supplements + supplement_logs: vitaminas, minerales y demás que se toman por
--     boca, con sus días y horas, y cada toma marcada.
--   · Las tablas nuevas llevan su `approved_only` (ver migración 6).
-- ═══════════════════════════════════════════════════════════════════════════

-- ─────────────────────────────── 1 · Proveedores ─────────────────────────────
create table if not exists public.suppliers (
  id          uuid primary key default gen_random_uuid(),
  patient_id  uuid not null references public.profiles(id) on delete cascade,
  name        text not null check (length(btrim(name)) between 1 and 80),
  url         text check (url is null or (length(url) <= 500 and url ~* '^https?://')),
  notes       text check (notes is null or length(notes) <= 1000),
  favorite    boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists suppliers_patient_idx on public.suppliers (patient_id);
-- A lo sumo un favorito por persona.
create unique index if not exists suppliers_one_favorite
  on public.suppliers (patient_id) where favorite;

alter table public.suppliers enable row level security;
drop policy if exists suppliers_owner_all on public.suppliers;
create policy suppliers_owner_all on public.suppliers for all to authenticated
  using (patient_id = (select auth.uid())) with check (patient_id = (select auth.uid()));
revoke all on public.suppliers from anon;
grant select, insert, update, delete on public.suppliers to authenticated;

-- ─────────────────────────────── 2 · Viales ──────────────────────────────────
alter table public.inventory
  add column if not exists supplier_id   uuid references public.suppliers(id) on delete set null,
  add column if not exists price         numeric(10, 2) check (price is null or price >= 0),
  add column if not exists finished_at   date,
  add column if not exists finish_reason text
    check (finish_reason is null or finish_reason in ('used_up', 'early', 'expired', 'lost'));
create index if not exists inventory_supplier_id_idx on public.inventory (supplier_id);
comment on column public.inventory.price is 'What the vial cost, in the person''s currency.';
comment on column public.inventory.finish_reason is
  'How the vial ended: used_up (as planned), early (ran out before the count said), expired, lost.';

-- ─────────────────────────────── 3 · Suplementos ─────────────────────────────
create table if not exists public.supplements (
  id          uuid primary key default gen_random_uuid(),
  patient_id  uuid not null references public.profiles(id) on delete cascade,
  name        text not null check (length(btrim(name)) between 1 and 80),
  kind        text not null default 'other'
              check (kind in ('vitamin', 'mineral', 'omega', 'amino', 'herbal', 'other')),
  amount      numeric(10, 3) check (amount is null or amount > 0),
  unit        text not null default 'mg' check (unit in ('mg', 'mcg', 'g', 'UI', 'caps', 'ml')),
  -- Horas «HH:MM» y días ISO (1 = lunes … 7 = domingo); sin días = todos los días.
  times       text[] not null default array['09:00'],
  weekdays    smallint[] not null default '{}',
  active      boolean not null default true,
  notes       text check (notes is null or length(notes) <= 1000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (cardinality(times) between 1 and 6)
);
create index if not exists supplements_patient_idx on public.supplements (patient_id);

create table if not exists public.supplement_logs (
  id             uuid primary key default gen_random_uuid(),
  patient_id     uuid not null references public.profiles(id) on delete cascade,
  supplement_id  uuid not null references public.supplements(id) on delete cascade,
  -- La toma planificada que cubre (fecha + hora de la pauta); null = fuera de pauta.
  planned_at     timestamptz,
  taken_at       timestamptz not null default now(),
  created_at     timestamptz not null default now()
);
create index if not exists supplement_logs_patient_taken_idx
  on public.supplement_logs (patient_id, taken_at desc);
create index if not exists supplement_logs_supplement_idx on public.supplement_logs (supplement_id);
-- Una misma toma planificada no se marca dos veces.
create unique index if not exists supplement_logs_one_per_slot
  on public.supplement_logs (supplement_id, planned_at) where planned_at is not null;

alter table public.supplements enable row level security;
alter table public.supplement_logs enable row level security;
drop policy if exists supplements_owner_all on public.supplements;
create policy supplements_owner_all on public.supplements for all to authenticated
  using (patient_id = (select auth.uid())) with check (patient_id = (select auth.uid()));
drop policy if exists supplement_logs_owner_all on public.supplement_logs;
create policy supplement_logs_owner_all on public.supplement_logs for all to authenticated
  using (patient_id = (select auth.uid())) with check (patient_id = (select auth.uid()));
revoke all on public.supplements, public.supplement_logs from anon;
grant select, insert, update, delete on public.supplements, public.supplement_logs to authenticated;

-- updated_at al día en las tablas que se editan (set_updated_at viene de la migración 1).
drop trigger if exists suppliers_touch on public.suppliers;
create trigger suppliers_touch before update on public.suppliers
  for each row execute function public.set_updated_at();
drop trigger if exists supplements_touch on public.supplements;
create trigger supplements_touch before update on public.supplements
  for each row execute function public.set_updated_at();

-- ─────────────────────────────── 4 · Acceso aprobado ─────────────────────────
do $$
declare t text;
begin
  foreach t in array array['suppliers', 'supplements', 'supplement_logs'] loop
    execute format('drop policy if exists approved_only on public.%I', t);
    execute format(
      'create policy approved_only on public.%I as restrictive for all to authenticated '
      'using ((select public.is_approved())) with check ((select public.is_approved()))',
      t
    );
  end loop;
end $$;
