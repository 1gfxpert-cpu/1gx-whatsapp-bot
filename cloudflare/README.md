# Cloudflare: panel y API del bot

Este folder es un proyecto **Cloudflare Pages separado** del sitio web (`web/`).
Aquí viven el panel de productos y las APIs que usa el bot de WhatsApp.

## Qué contiene

- `public/index.html`: panel web. Entrás con **Supabase Auth** (correo/contraseña).
- `functions/api/products.js`: catálogo público (lo lee el bot). Usa la llave publishable.
- `functions/api/config.js`: configuración **no secreta** para el panel.
- `functions/api/orders.js`: pedidos del bot. Requiere `BOT_API_KEY`.
- `functions/api/admin/products.js` y `admin/orders.js`: CRUD del panel. Requieren token de Supabase Auth.
- `schema.sql`: archivo viejo. **Ya no se usa**; el esquema real está en `../supabase/migrations/`.

## 1) Base de datos

El esquema se aplica desde:

```text
whatsapp-bot/supabase/migrations/20261219181904_init_schema.sql
```

Esa migración crea:

- tablas `products`, `orders` y `admins`;
- política de acceso: el público solo ve productos activos; solo admins editan;
- bucket de Storage `product-images` para fotos;
- publicación en Realtime de `products` y `orders`;
- los 14 productos iniciales del catálogo.

No ejecutar `schema.sql` a mano.

## 2) Supabase Auth (login del panel)

1. En Supabase: **Authentication → Users → Add user**. Crea un usuario con correo y contraseña.
2. Ese correo necesita permiso de admin. En **SQL Editor** ejecuta (cambia el correo por el tuyo; no es secreto):

   ```sql
   insert into public.admins (email)
   values ('tu@correo.com')
   on conflict (email) do nothing;
   ```

3. En **Authentication → URL Configuration**, agrega a *Site URL* y *Redirect URLs*:
   - `https://TU-PROYECTO.pages.dev`
   - `https://TU-PROYECTO.pages.dev/`

Ya no existe `ADMIN_PASSWORD`. El panel valida el token con Supabase y comprueba que el correo esté en `public.admins`.

## 3) Cloudflare Pages

Crea un proyecto Pages conectado al repo `1gx-whatsapp-bot`:

- **Root directory:** `cloudflare`
- **Build command:** *(vacío)*
- **Build output directory:** `public`

En **Pages → Settings → Environment variables** agrega:

| Variable | Dónde obtenerla |
| --- | --- |
| `SUPABASE_URL` | `https://eewklkuhodkkomnphpqh.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` | Dashboard de Supabase → API Keys |
| `SUPABASE_SERVICE_ROLE_KEY` | Dashboard de Supabase → API Keys (secreto; [link directo](https://supabase.com/dashboard/project/eewklkuhodkkomnphpqh/settings/api-keys)) |
| `BOT_API_KEY` | Elige una cadena larga tú; la misma la pones en el bot |

No pongas llaves en `wrangler.toml` ni en el chat.

No usamos Supabase Edge Functions: Cloudflare Functions ya hace ese trabajo.

## 4) Uso

- Panel: `https://TU-PROYECTO.pages.dev/`
- Catálogo público JSON: `https://TU-PROYECTO.pages.dev/api/products`
- Config del panel: `/api/config`
- Pedidos del bot: `/api/orders` con `Authorization: Bearer BOT_API_KEY`
- Pedidos del panel: `/api/admin/orders` con `Authorization: Bearer <token de Supabase Auth>`

El panel se actualiza solo cuando cambia un producto (Realtime). Las fotos se suben a Storage y el bot recibe la URL pública.

## 5) Conectar el bot local

En la terminal donde arrancas `whatsapp-bot`:

```powershell
$env:PRODUCTS_URL="https://TU-PROYECTO.pages.dev/api/products"
$env:ORDERS_URL="https://TU-PROYECTO.pages.dev/api/orders"
$env:BOT_API_KEY="mismo-valor-que-en-Cloudflare"
npm start
```

`ORDERS_URL` se deriva solo de `PRODUCTS_URL` si no la defines. Si la API falla, el bot usa `products.json` y `orders.json` locales. El bot sigue corriendo en tu computadora con WhatsApp Web; Cloudflare solo sirve datos.
