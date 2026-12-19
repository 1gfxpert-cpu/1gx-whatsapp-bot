-- 1Gx bot + web: esquema inicial
-- Aplicar SOLO tras revisar el preview y con autorizacion.

create table if not exists public.admins (
  email text primary key,
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id text primary key,
  categoria text not null default '',
  nombre text not null,
  precio numeric not null default 0,
  moneda text not null default 'MXN',
  cotizacion boolean not null default true,
  descripcion text not null default '',
  activo boolean not null default true,
  orden integer not null default 100,
  image_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.orders (
  id text primary key,
  status text not null default 'pendiente_confirmacion',
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  customer_chat text,
  customer_number text,
  customer_name text,
  product_id text,
  product_name text,
  qty integer,
  total numeric,
  currency text not null default 'MXN',
  delivery text,
  notes text
);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admins
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

alter table public.admins enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;

drop policy if exists "admins readable by admins" on public.admins;
create policy "admins readable by admins" on public.admins
  for select using (public.is_admin());

drop policy if exists "public reads active products" on public.products;
create policy "public reads active products" on public.products
  for select using (activo = true or public.is_admin());

drop policy if exists "admins write products" on public.products;
create policy "admins write products" on public.products
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "admins read orders" on public.orders;
create policy "admins read orders" on public.orders
  for select using (public.is_admin());

-- Los pedidos se crean solo desde /api/orders con service role;
-- no damos INSERT público para evitar abuso.

drop policy if exists "admins update orders" on public.orders;
create policy "admins update orders" on public.orders
  for update using (public.is_admin()) with check (public.is_admin());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "public reads product images" on storage.objects;
create policy "public reads product images" on storage.objects
  for select using (bucket_id = 'product-images');

drop policy if exists "admins write product images" on storage.objects;
create policy "admins write product images" on storage.objects
  for all using (bucket_id = 'product-images' and public.is_admin())
  with check (bucket_id = 'product-images' and public.is_admin());

do $$
begin
  alter publication supabase_realtime add table public.products;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.orders;
exception when duplicate_object then null;
end $$;

insert into public.products
  (id, categoria, nombre, precio, moneda, cotizacion, descripcion, activo, orden, image_path)
values
  ('A1', 'Entrada', 'Corrección y ajuste de archivo gráfico', 0, 'MXN', true, 'Ajuste de archivos existentes (texto, medidas, exportación). Alcance y revisiones definidos.', true, 100, null),
  ('A2', 'Entrada', 'Adaptación de pieza para redes sociales', 0, 'MXN', true, 'Adaptación de una pieza a formatos definidos para redes sociales. Entregables y revisiones acotados.', true, 100, null),
  ('A3', 'Entrada', 'Diseño de pieza única', 0, 'MXN', true, 'Tarjeta, volante sencillo o anuncio de una sola pieza. Incluye alcance definido y revisiones limitadas.', true, 100, null),
  ('A4', 'Entrada', 'Actualización de menú o lista de precios', 0, 'MXN', true, 'Actualización de precios, horarios, datos o promociones en diseño existente.', true, 100, null),
  ('A5', 'Entrada', 'Formato comercial básico', 0, 'MXN', true, 'Cotización, orden de servicio, hoja membretada o formulario básico.', true, 100, null),
  ('A6', 'Entrada', 'Preprensa / archivo listo para impresión', 0, 'MXN', true, 'Revisión técnica, sangrados, resolución y preparación de archivo final para producción.', true, 100, null),
  ('A7', 'Entrada', 'Diagramación breve', 0, 'MXN', true, 'Diagramación de documento, informe o presentación breve con alcance definido.', true, 100, null),
  ('A8', 'Entrada', 'Vectorización / reconstrucción de gráfico', 0, 'MXN', true, 'Vectorización o reconstrucción cuando el original y derechos de uso lo permitan.', true, 100, null),
  ('B1', 'Recurrente', 'Paquete mensual de piezas gráficas', 0, 'MXN', true, 'Paquete mensual con calendario y límite de entregables. Pago anticipado; urgencias/impresión aparte.', true, 100, null),
  ('C1', 'Proyecto', 'Paquete A — Identidad Esencial', 0, 'MXN', true, 'Diagnóstico breve, logotipo/ajuste de identidad y archivos finales según alcance acordado.', true, 100, null),
  ('C2', 'Proyecto', 'Paquete B — Negocio Visible', 0, 'MXN', true, 'Pieza principal + adaptación (volante/menú/lona). Producción física cotizada aparte.', true, 100, null),
  ('C3', 'Proyecto', 'Sitio web informativo', 0, 'MXN', true, 'Sitio informativo/página de servicios/catálogo responsive. Alcance y funcionalidades por cotización.', true, 100, null),
  ('D1', 'Especializado', 'Paquete D — Publicación Editorial 1Bx', 0, 'MXN', true, 'Proyecto por etapas: evaluación, estructura, maquetación, correcciones, preprensa y producción.', true, 100, null),
  ('D2', 'Especializado', 'Empaque / etiqueta / desarrollo gráfico', 0, 'MXN', true, 'Diseño aplicado a producto (etiqueta, empaque, faja). Prototipo/fabricación sujetos a proveedor.', true, 100, null)
on conflict (id) do update set
  categoria = excluded.categoria,
  nombre = excluded.nombre,
  precio = excluded.precio,
  moneda = excluded.moneda,
  cotizacion = excluded.cotizacion,
  descripcion = excluded.descripcion,
  activo = excluded.activo,
  orden = excluded.orden,
  image_path = excluded.image_path,
  updated_at = now();
