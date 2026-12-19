import { json, supabaseFetch } from './_utils.js';

export async function onRequestGet({ env }) {
  const res = await supabaseFetch(
    env,
    'products?select=*&activo=eq.true&order=orden.asc,nombre.asc',
    {},
    { role: 'public' }
  );
  const data = await res.json();
  if (!res.ok) return json({ error: data }, 500);
  return json(data);
}

export async function onRequestOptions() {
  return new Response(null, {
    headers: {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'content-type,authorization',
      'access-control-allow-methods': 'GET,OPTIONS',
    },
  });
}
