import { json, requireBot, supabaseFetch } from './_utils.js';

const COLUMNS = {
  id: 'id',
  status: 'status',
  createdAt: 'created_at',
  updatedAt: 'updated_at',
  customerChat: 'customer_chat',
  customerNumber: 'customer_number',
  customer_name: 'customer_name',
  name: 'customer_name',
  productId: 'product_id',
  productName: 'product_name',
  qty: 'qty',
  total: 'total',
  currency: 'currency',
  delivery: 'delivery',
  notes: 'notes',
};

function toRow(body) {
  const row = {};
  for (const [key, column] of Object.entries(COLUMNS)) {
    if (body[key] !== undefined && body[key] !== null) row[column] = body[key];
  }
  return row;
}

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

export async function onRequestOptions() {
  return new Response(null, {
    headers: {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'content-type,authorization',
      'access-control-allow-methods': 'GET,POST,PATCH,OPTIONS',
    },
  });
}

export async function onRequestGet({ request, env }) {
  if (!requireBot(request, env)) return json({ error: 'unauthorized' }, 401);
  const url = new URL(request.url);
  let path = 'orders?select=*&order=created_at.desc';
  const chat = url.searchParams.get('chat');
  const status = url.searchParams.get('status');
  const limit = Number(url.searchParams.get('limit')) || 500;
  if (chat) path += `&customer_chat=eq.${encodeURIComponent(chat)}`;
  if (status) path += `&status=eq.${encodeURIComponent(status)}`;
  path += `&limit=${Math.min(Math.max(limit, 1), 1000)}`;
  const res = await supabaseFetch(env, path);
  const data = await res.json();
  if (!res.ok) return json({ error: data }, 500);
  return json(data.map(fromRow));
}

export async function onRequestPost({ request, env }) {
  if (!requireBot(request, env)) return json({ error: 'unauthorized' }, 401);
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'invalid json' }, 400);
  }
  const row = toRow(body);
  if (!row.id || !row.product_name) return json({ error: 'id and product_name required' }, 400);
  row.status = 'pendiente_confirmacion';
  row.updated_at = null;
  const res = await supabaseFetch(env, 'orders', { method: 'POST', body: JSON.stringify(row) });
  const data = await res.json();
  if (!res.ok) return json({ error: data }, 500);
  return json((Array.isArray(data) ? data : [data]).map(fromRow), 201);
}

export async function onRequestPatch({ request, env }) {
  if (!requireBot(request, env)) return json({ error: 'unauthorized' }, 401);
  const url = new URL(request.url);
  const id = url.searchParams.get('id');
  if (!id) return json({ error: 'id required' }, 400);
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'invalid json' }, 400);
  }
  const status = String(body.status || '');
  if (!['confirmado', 'rechazado'].includes(status)) return json({ error: 'invalid status' }, 400);
  const patch = { status, updated_at: new Date().toISOString() };
  const res = await supabaseFetch(env, `orders?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
  const data = await res.json();
  if (!res.ok) return json({ error: data }, 500);
  return json(data);
}
