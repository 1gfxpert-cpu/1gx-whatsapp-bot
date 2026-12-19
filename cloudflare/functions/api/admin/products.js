import { json, requireAdmin, supabaseFetch } from '../_utils.js';

export async function onRequestOptions() {
  return new Response(null, { headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type,authorization', 'access-control-allow-methods': 'GET,POST,PUT,DELETE,OPTIONS' } });
}

export async function onRequestGet({ request, env }) {
  if (!requireAdmin(request, env)) return json({ error: 'unauthorized' }, 401);
  const res = await supabaseFetch(env, 'products?select=*&order=orden.asc,nombre.asc');
  const data = await res.json();
  return json(data, res.ok ? 200 : 500);
}

export async function onRequestPost({ request, env }) {
  if (!requireAdmin(request, env)) return json({ error: 'unauthorized' }, 401);
  const body = await request.json();
  const res = await supabaseFetch(env, 'products', { method: 'POST', body: JSON.stringify(body) });
  const data = await res.json();
  return json(data, res.ok ? 201 : 500);
}

export async function onRequestPut({ request, env }) {
  if (!requireAdmin(request, env)) return json({ error: 'unauthorized' }, 401);
  const body = await request.json();
  if (!body.id) return json({ error: 'id required' }, 400);
  const { id, ...rest } = body;
  const res = await supabaseFetch(env, `products?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(rest) });
  const data = await res.json();
  return json(data, res.ok ? 200 : 500);
}

export async function onRequestDelete({ request, env }) {
  if (!requireAdmin(request, env)) return json({ error: 'unauthorized' }, 401);
  const url = new URL(request.url);
  const id = url.searchParams.get('id');
  if (!id) return json({ error: 'id required' }, 400);
  const res = await supabaseFetch(env, `products?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' });
  return json({ ok: res.ok }, res.ok ? 200 : 500);
}
