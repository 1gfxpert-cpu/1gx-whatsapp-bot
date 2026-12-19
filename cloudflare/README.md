# Cloudflare (panel de productos)

Este folder es un panel web para editar productos del bot (Cloudflare Pages + Functions + Supabase).

## 1) Supabase
- Crea proyecto en Supabase (usa tu cuenta existente).
- En SQL Editor ejecuta `schema.sql`.
- Carga productos iniciales: importa `../products.json` (o inserta manualmente).

- La tabla `orders` queda con RLS y solo se escribe mediante las Functions con service role.

## 2) Cloudflare Pages
- Crea un proyecto Pages conectado al repo (carpeta `whatsapp-bot/cloudflare`).
- Build: sin build. Output: `public`.
- Variables/Secrets (Pages > Settings > Environment variables):
  - `SUPABASE_URL` = https://xxxx.supabase.co
  - `SUPABASE_SERVICE_ROLE_KEY` = (service role key, secreto)
  - `ADMIN_PASSWORD` = contraseña del panel
  - `BOT_API_KEY` = secreto compartido entre el bot y la API de pedidos

## 3) Uso
- Panel (productos y pedidos): `https://TU-PROYECTO.pages.dev/`
- Catálogo público JSON (para el bot): `https://TU-PROYECTO.pages.dev/api/products`
- Pedidos del bot: `/api/orders` (GET, POST, PATCH con `Authorization: Bearer BOT_API_KEY`)
- Pedidos del panel: `/api/admin/orders` (GET, PATCH, DELETE con `Authorization: Bearer ADMIN_PASSWORD`)

El panel consulta los pedidos con el botón **Cargar pedidos** y permite confirmarlos, rechazarlos o borrarlos. El comando `pedidos` del bot lee la misma tabla.

## 4) Conectar el bot (cambio en caliente)
En `whatsapp-bot` define las variables antes de iniciar:
```powershell
$env:PRODUCTS_URL="https://TU-PROYECTO.pages.dev/api/products"
$env:ORDERS_URL="https://TU-PROYECTO.pages.dev/api/orders"
$env:BOT_API_KEY="mismo-valor-que-en-Cloudflare"
npm start
```
`ORDERS_URL` se deriva automáticamente de `PRODUCTS_URL` si no se define. El bot lee catálogo y pedidos remotos en cada mensaje; si falla, usa `products.json` y `orders.json` locales.
