import { json, requireAdmin, supabaseFetch } from '../_utils.js';

const ALLOWED_STATUS = ['pendiente_confirmacion', 'confirmado', 'rechazado'];

function fromRow(row) {
  return {
    id: String(row.id),
    status: row.status || 'pendiente_confirmacion',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    customerChat: row.customer_chat || '',
    customerNumber: row.customer_number || '',
    name: row.customer_name || '',
    productId: row.product_id || '',
    productName: row.product_name || '',
    qty: Number(row.qty) || 0,
    total: Number(row.total) || 0,
    currency: row.currency || 'MXN',
    delivery: row.delivery || '',
    notes: row.notes || '',
  };
}

function cors() {
  return {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'content-type,authorization',
    'access-control-allow-methods': 'GET,PATCH,DELETE,OPTIONS',
  };
}

export async function onRequestOptions() {
  return new Response(null, { headers: cors() });
}

export async function onRequestGet({ request, env }) {
  if (!requireAdmin(request, env)) return json({ error: 'unauthorized' }, 401);
  const url = new URL(request.url);
  let path = 'orders?select=*&order=created_at.desc&limit=500';
  const status = url.searchParams.get('status');
  if (status && ALLOWED_STATUS.includes(status)) path += `&status=eq.${encodeURIComponent(status)}`;
  const res = await supabaseFetch(env, path);
  const data = await res.json();
  if (!res.ok) return json({ error: data }, 500);
  return json(data.map(fromRow));
}

export async function onRequestPatch({ request, env }) {
  if (!requireAdmin(request, env)) return json({ error: 'unauthorized' }, 401);
  const url = new URL(request.url);
  const id = url.searchParams.get('id');
  if (!id) return json({ error: 'id required' }, 400);
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'invalid json' }, 400);
  }
  const patch = { updated_at: new Date().toISOString() };
  if (body.status && ALLOWED_STATUS.includes(body.status)) patch.status = body.status;
  if (typeof body.notes === 'string') patch.notes = body.notes;
  if (typeof body.delivery === 'string') patch.delivery = body.delivery;
  if (Object.keys(patch).length === 1) return json({ error: 'nothing to update' }, 400);
  const res = await supabaseFetch(env, `orders?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
  const data = await res.json();
  return json(data, res.ok ? 200 : 500);
}

export async function onRequestDelete({ request, env }) {
  if (!requireAdmin(request, env)) return json({ error: 'unauthorized' }, 401);
  const url = new URL(request.url);
  const id = url.searchParams.get('id');
  if (!id) return json({ error: 'id required' }, 400);
  const res = await supabaseFetch(env, `orders?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' });
  return json({ ok: res.ok }, res.ok ? 200 : 500);
}
