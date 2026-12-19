export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*' },
  });
}

export function requireAdmin(request, env) {
  const pass = env.ADMIN_PASSWORD || '';
  const header = request.headers.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  return pass && token === pass;
}

export function requireBot(request, env) {
  const key = env.BOT_API_KEY || env.PRODUCTS_API_KEY || '';
  const header = request.headers.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  return key && token === key;
}

export async function supabaseFetch(env, path, init = {}) {
  const url = `${env.SUPABASE_URL}/rest/v1/${path}`;
  const headers = {
    apikey: env.SUPABASE_SERVICE_ROLE_KEY,
    Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
    'Content-Type': 'application/json',
    Prefer: init.prefer || 'return=representation',
    ...(init.headers || {}),
  };
  return fetch(url, { ...init, headers });
}
