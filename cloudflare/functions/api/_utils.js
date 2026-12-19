export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'content-type,authorization',
      'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    },
  });
}

function bearer(request) {
  const header = request.headers.get('authorization') || '';
  return header.startsWith('Bearer ') ? header.slice(7) : '';
}

export function requireBot(request, env) {
  const key = env.BOT_API_KEY || env.PRODUCTS_API_KEY || '';
  const token = bearer(request);
  return !!key && token === key;
}

export async function requireAdmin(request, env) {
  const token = bearer(request);
  if (!token || !env.SUPABASE_PUBLISHABLE_KEY) return false;

  // Supabase valida el token por nosotros. Si no es válido, responde 401.
  const userRes = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, {
    headers: {
      apikey: env.SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${token}`,
    },
  });
  if (!userRes.ok) return false;

  const user = await userRes.json();
  if (!user.email) return false;

  // Solo permitimos correos autorizados en la tabla public.admins.
  const adminRes = await supabaseFetch(
    env,
    `admins?select=email&email=ilike.${encodeURIComponent(user.email)}`,
    {},
    { role: 'service' }
  );
  if (!adminRes.ok) return false;
  const rows = await adminRes.json();
  return Array.isArray(rows) && rows.length > 0;
}

export async function supabaseFetch(env, path, init = {}, opts = {}) {
  const role = opts.role || 'service';
  const key = role === 'public' ? env.SUPABASE_PUBLISHABLE_KEY : env.SUPABASE_SERVICE_ROLE_KEY;
  const url = `${env.SUPABASE_URL}/rest/v1/${path}`;
  const headers = {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
    Prefer: init.prefer || 'return=representation',
    ...(init.headers || {}),
  };
  return fetch(url, { ...init, headers });
}

export function cors() {
  return new Response(null, {
    headers: {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'content-type,authorization',
      'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    },
  });
}
