-- Supabase (proyecto de la cuenta que elijas)
create table if not exists products (
  id text primary key,
  categoria text default '',
  nombre text not null,
  precio numeric default 0,
  moneda text default 'MXN',
  cotizacion boolean default true,
  descripcion text default '',
  activo boolean default true,
  orden int default 100,
  updated_at timestamptz default now()
);

create table if not exists orders (
  id text primary key,
  status text not null default 'pendiente_confirmacion',
  created_at timestamptz default now(),
  updated_at timestamptz,
  customer_chat text,
  customer_number text,
  customer_name text,
  product_id text,
  product_name text,
  qty int,
  total numeric,
  currency text default 'MXN',
  delivery text,
  notes text
);

alter table orders add column if not exists customer_number text;
create index if not exists orders_status_created_idx on orders (status, created_at desc);

-- RLS: lectura pública de productos activos; pedidos solo vía service role
alter table products enable row level security;
drop policy if exists "public read active products" on products;
create policy "public read active products" on products for select using (activo = true);

alter table orders enable row level security;
