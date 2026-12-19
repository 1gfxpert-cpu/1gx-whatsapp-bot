import { json, supabaseFetch } from './_utils.js';

export async function onRequestGet({ env }) {
  const res = await supabaseFetch(env, 'products?select=*&activo=eq.true&order=orden.asc,nombre.asc');
  const data = await res.json();
  if (!res.ok) return json({ error: data }, 500);
  return json(data);
}
