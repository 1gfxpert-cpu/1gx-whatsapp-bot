const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const fs = require('fs');
const path = require('path');

const OWNER_NUMBER = '525554684871';
const OWNER_NUMBER_MX = `521${OWNER_NUMBER.slice(2)}`;
const OWNER_JIDS = new Set([
  `${OWNER_NUMBER}@c.us`,
  `${OWNER_NUMBER_MX}@c.us`,
]);
const DATA_DIR = __dirname;
const PRODUCTS_FILE = path.join(DATA_DIR, 'products.json');
const ORDERS_FILE = path.join(DATA_DIR, 'orders.json');
const PRODUCTS_URL = process.env.PRODUCTS_URL || ''; // opcional: URL JSON en Cloudflare/Supabase
const PRODUCTS_API_KEY = process.env.PRODUCTS_API_KEY || '';
const ORDERS_URL =
  process.env.ORDERS_URL ||
  (PRODUCTS_URL ? PRODUCTS_URL.replace(/\/api\/products\/?$/, '/api/orders') : '');
const BOT_API_KEY = process.env.BOT_API_KEY || PRODUCTS_API_KEY;

const sessions = new Map();
const sentIds = new Set();

const client = new Client({
  authStrategy: new LocalAuth({
    clientId: '1gx-bot',
    dataPath: './.wwebjs_auth',
  }),
  webVersionCache: { type: 'local' },
  puppeteer: {
    executablePath:
      process.env.CHROME_PATH ||
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: true,
    protocolTimeout: 120000,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
    ],
  },
  qrMaxRetries: 5,
  authTimeoutMs: 120000,
});

function normalize(text = '') {
  return text
    .toString()
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function loadJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function saveJson(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
}

async function loadProducts() {
  if (PRODUCTS_URL) {
    try {
      const headers = PRODUCTS_API_KEY ? { Authorization: `Bearer ${PRODUCTS_API_KEY}` } : {};
      const res = await fetch(PRODUCTS_URL, { headers });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const items = Array.isArray(data) ? data : data.products || [];
      if (Array.isArray(items)) return items;
    } catch (err) {
      console.warn('No se pudo cargar catálogo remoto, usando local:', err.message);
    }
  }
  return loadJson(PRODUCTS_FILE, []);
}

function orderToApi(order) {
  return {
    id: String(order.id),
    status: order.status || 'pendiente_confirmacion',
    createdAt: order.createdAt || new Date().toISOString(),
    customerChat: order.customerChat || '',
    customerNumber: order.customerNumber || '',
    name: order.name || '',
    productId: order.productId || '',
    productName: order.productName || '',
    qty: Number(order.qty) || 0,
    total: Number(order.total) || 0,
    currency: order.currency || 'MXN',
    delivery: order.delivery || '',
    notes: order.notes || '',
  };
}

function orderFromApi(row) {
  return {
    id: String(row.id),
    status: row.status || 'pendiente_confirmacion',
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    customerChat: row.customerChat || '',
    customerNumber: row.customerNumber || '',
    productId: row.productId || '',
    productName: row.productName || '',
    qty: Number(row.qty) || 0,
    total: Number(row.total) || 0,
    currency: row.currency || 'MXN',
    name: row.name || '',
    delivery: row.delivery || '',
    notes: row.notes || '',
  };
}

async function ordersRequest(path, init = {}) {
  const base = ORDERS_URL.replace(/\/$/, '');
  const headers = {
    'Content-Type': 'application/json',
    ...(BOT_API_KEY ? { Authorization: `Bearer ${BOT_API_KEY}` } : {}),
    ...(init.headers || {}),
  };
  const res = await fetch(`${base}${path}`, { ...init, headers });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${JSON.stringify(data)}`);
  return data;
}

async function loadOrders() {
  if (ORDERS_URL) {
    try {
      const data = await ordersRequest('?limit=500', { method: 'GET' });
      const rows = Array.isArray(data) ? data : data.orders || [];
      if (Array.isArray(rows)) return rows.map(orderFromApi);
    } catch (err) {
      console.warn('No se pudo cargar pedidos remotos, usando local:', err.message);
    }
  }
  return loadJson(ORDERS_FILE, []);
}

function saveOrdersLocal(orders) {
  saveJson(ORDERS_FILE, orders);
}

async function createOrder(order) {
  if (ORDERS_URL) {
    try {
      const data = await ordersRequest('', { method: 'POST', body: JSON.stringify(orderToApi(order)) });
      const rows = Array.isArray(data) ? data : data ? [data] : [];
      const saved = rows.length ? orderFromApi(rows[0]) : order;
      const local = loadJson(ORDERS_FILE, []);
      if (!local.some((o) => String(o.id) === String(saved.id))) local.push(saved);
      saveOrdersLocal(local);
      return saved;
    } catch (err) {
      console.warn('No se pudo guardar pedido remoto, usando local:', err.message);
    }
  }
  const local = loadJson(ORDERS_FILE, []);
  local.push(order);
  saveOrdersLocal(local);
  return order;
}

async function updateOrder(id, patch) {
  const local = loadJson(ORDERS_FILE, []).map((o) =>
    String(o.id) === String(id) ? { ...o, ...patch } : o
  );
  saveOrdersLocal(local);
  if (ORDERS_URL) {
    try {
      await ordersRequest(`?id=${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: patch.status }),
      });
      return true;
    } catch (err) {
      console.warn('No se pudo actualizar pedido remoto:', err.message);
      return false;
    }
  }
  return true;
}

function money(n, currency = 'MXN') {
  const num = Number(n);
  if (!Number.isFinite(num) || num <= 0) return 'Cotización';
  return `${num.toLocaleString('es-MX')} ${currency}`;
}
function priceLabel(p) {
  if (p.cotizacion || !Number(p.precio)) return 'Cotización (a definir)';
  return money(p.precio, p.moneda || 'MXN');
}

function senderId(msg) {
  return msg.author || msg.from || msg.to || '';
}

function isOwner(msg) {
  const candidates = [msg.from, msg.to, msg.author, msg._data?.id?.participant, msg._data?.id?.remote].filter(Boolean);
  return candidates.some((c) => c.includes(OWNER_NUMBER) || c.includes(OWNER_NUMBER_MX));
}

function isSelfChat(msg) {
  const from = msg.from || '';
  const to = msg.to || '';
  return msg.fromMe && (from === to || (from.includes(OWNER_NUMBER) && to.includes(OWNER_NUMBER)));
}

function chatId(msg) {
  return msg.fromMe ? (msg.to || msg.from) : (msg.from || msg.to);
}

async function safeReply(msg, text) {
  const sent = await msg.reply(text);
  const id = sent?.id?._serialized;
  if (id) {
    sentIds.add(id);
    setTimeout(() => sentIds.delete(id), 60000);
  }
  return sent;
}

async function productListText() {
  const products = await loadProducts();
  if (!products.length) return 'No hay productos cargados por ahora.';
  const lines = ['*Catálogo 1Gx*', ''];
  for (const p of products) {
    lines.push(`*${p.id}.* ${p.nombre}`);
    lines.push(`   Precio: ${priceLabel(p)}`);
    if (p.descripcion) lines.push(`   ${p.descripcion}`);
  }
  lines.push('');
  lines.push('Para comprar escribe: *comprar 1* (cambia el número por el producto).');
  lines.push('Para ver detalle: *producto 1*');
  return lines.join('\n');
}

async function productDetailText(id) {
  const products = await loadProducts();
  const p = products.find((x) => String(x.id) === String(id));
  if (!p) return 'No encontré ese producto. Escribe *productos* para ver el catálogo.';
  return [
    `*${p.nombre}*`,
    `Precio: ${priceLabel(p)}`,
    p.descripcion ? `Descripción: ${p.descripcion}` : null,
    `Para comprar escribe: *comprar ${p.id}*`,
  ].filter(Boolean).join('\n');
}

function helpText(isAdmin) {
  const lines = [
    '*1Gx Bot*',
    '',
    'Comandos:',
    '• *productos* - ver catálogo',
    '• *producto <id>* - ver detalle',
    '• *comprar <id>* - iniciar compra',
    '• *cancelar* - cancelar compra en curso',
    '• *info* - información de 1Gx',
    '• *horario* - horario de atención',
    '• *contacto* - datos de contacto',
  ];
  if (isAdmin) {
    lines.push('', '*Admin:*', '• *pedidos* - ver pedidos pendientes', '• *confirmar <folio>* - confirmar pedido', '• *rechazar <folio>* - rechazar pedido');
  }
  return lines.join('\n');
}

function nextOrderId(orders) {
  const local = loadJson(ORDERS_FILE, []);
  const max = [...orders, ...local].reduce((m, o) => Math.max(m, Number(o.id) || 0), 0);
  return String(max + 1);
}

async function notifyOwner(summary) {
  for (const jid of [`${OWNER_NUMBER}@c.us`, `${OWNER_NUMBER_MX}@c.us`]) {
    try {
      await client.sendMessage(jid, summary);
      return;
    } catch (_) {}
  }
}

async function startOrder(msg, productId) {
  const products = await loadProducts();
  const product = products.find((x) => String(x.id) === String(productId));
  if (!product) {
    await safeReply(msg, 'No encontré ese producto. Escribe *productos* para ver el catálogo.');
    return;
  }
  sessions.set(chatId(msg), { step: 'qty', productId: String(product.id), data: {} });
  await safeReply(msg, [
    `Producto: *${product.nombre}* (${priceLabel(product)})`,
    '¿Cuántas piezas/cantidad deseas? (responde con un número)',
    'Escribe *cancelar* para salir.',
  ].join('\n'));
}

async function handleOrderFlow(msg, text) {
  const id = chatId(msg);
  const session = sessions.get(id);
  if (!session) return false;

  if (text === 'cancelar') {
    sessions.delete(id);
    await safeReply(msg, 'Compra cancelada. Escribe *productos* para ver el catálogo.');
    return true;
  }

  const products = await loadProducts();
  const product = products.find((x) => String(x.id) === String(session.productId));
  if (!product) {
    sessions.delete(id);
    await safeReply(msg, 'El producto ya no está disponible. Escribe *productos*.');
    return true;
  }

  if (session.step === 'qty') {
    const qty = parseInt(text.replace(/[^0-9]/g, ''), 10);
    if (!qty || qty < 1) {
      await safeReply(msg, 'Indica la cantidad con un número. Ejemplo: *2*');
      return true;
    }
    session.data.qty = qty;
    session.step = 'name';
    await safeReply(msg, '¿A nombre de quién será el pedido?');
    return true;
  }

  if (session.step === 'name') {
    if (text.length < 2) {
      await safeReply(msg, 'Escribe un nombre válido.');
      return true;
    }
    session.data.name = (msg.body || '').trim();
    session.step = 'delivery';
    await safeReply(msg, '¿Cuál es la dirección de entrega o punto de entrega? (si es digital, escribe "digital")');
    return true;
  }

  if (session.step === 'delivery') {
    session.data.delivery = (msg.body || '').trim();
    session.step = 'notes';
    await safeReply(msg, '¿Alguna nota o comentario? (escribe *no* si no hay)');
    return true;
  }

  if (session.step === 'notes') {
    session.data.notes = text === 'no' ? '' : (msg.body || '').trim();
    session.step = 'confirm';
    const total = product.precio * session.data.qty;
    session.data.total = total;
    await safeReply(msg, [
      '*Resumen de pedido*',
      `Producto: ${product.nombre}`,
      `Cantidad: ${session.data.qty}`,
      `Total: ${total > 0 ? money(total, product.moneda || 'MXN') : 'Cotización'}`,
      `Nombre: ${session.data.name}`,
      `Entrega: ${session.data.delivery}`,
      `Notas: ${session.data.notes || '-'}`,
      '',
      'Responde *confirmar* para enviar el pedido, o *cancelar* para salir.',
    ].join('\n'));
    return true;
  }

  if (session.step === 'confirm') {
    if (text !== 'confirmar' && text !== 'si' && text !== 'sí') {
      await safeReply(msg, 'Responde *confirmar* para enviar el pedido, o *cancelar* para salir.');
      return true;
    }
    const orders = await loadOrders();
    const order = {
      id: nextOrderId(orders),
      status: 'pendiente_confirmacion',
      createdAt: new Date().toISOString(),
      customerChat: id,
      customerNumber: senderId(msg),
      productId: product.id,
      productName: product.nombre,
      qty: session.data.qty,
      total: session.data.total,
      currency: product.moneda || 'MXN',
      name: session.data.name,
      delivery: session.data.delivery,
      notes: session.data.notes || '',
    };
    await createOrder(order);
    sessions.delete(id);

    await safeReply(msg, [
      `✅ Pedido recibido. Folio: *${order.id}*`,
      `Total: ${order.total > 0 ? money(order.total, order.currency) : 'Cotización'}`,
      'Un asesor de 1Gx confirmará tu pedido en breve.',
    ].join('\n'));

    const summary = [
      '📦 *Nuevo pedido pendiente*',
      `Folio: ${order.id}`,
      `Cliente: ${order.name}`,
      `Chat: ${order.customerChat}`,
      `Producto: ${order.productName}`,
      `Cantidad: ${order.qty}`,
      `Total: ${order.total > 0 ? money(order.total, order.currency) : 'Cotización'}`,
      `Entrega: ${order.delivery}`,
      `Notas: ${order.notes || '-'}`,
      '',
      `Responde *confirmar ${order.id}* o *rechazar ${order.id}*.`,
    ].join('\n');
    await notifyOwner(summary);
    return true;
  }

  return false;
}

async function handleAdmin(msg, text) {
  const parts = text.trim().split(/\s+/);
  const cmd = parts[0];

  if (cmd === 'pedidos') {
    const pending = (await loadOrders()).filter((o) => o.status === 'pendiente_confirmacion');
    if (!pending.length) {
      await safeReply(msg, 'No hay pedidos pendientes.');
      return true;
    }
    const lines = ['*Pedidos pendientes*', ''];
    for (const o of pending) {
      lines.push(`Folio ${o.id} - ${o.productName} x${o.qty} - ${money(o.total, o.currency)} - ${o.name}`);
    }
    lines.push('', 'Usa *confirmar <folio>* o *rechazar <folio>*.');
    await safeReply(msg, lines.join('\n'));
    return true;
  }

  if (cmd === 'confirmar' || cmd === 'rechazar') {
    const id = parts[1];
    if (!id) {
      await safeReply(msg, `Usa: *${cmd} <folio>*`);
      return true;
    }
    const orders = await loadOrders();
    const order = orders.find((o) => String(o.id) === String(id));
    if (!order) {
      await safeReply(msg, 'No encontré ese folio.');
      return true;
    }
    const status = cmd === 'confirmar' ? 'confirmado' : 'rechazado';
    await updateOrder(id, { status, updatedAt: new Date().toISOString() });
    await safeReply(msg, `Pedido ${order.id} ${status}.`);
    const statusMsg = cmd === 'confirmar'
      ? `✅ Tu pedido *${order.id}* fue confirmado. En breve te atendemos para el siguiente paso.`
      : `❌ Tu pedido *${order.id}* no pudo ser confirmado. Escríbenos para ayudarte.`;
    try {
      if (order.customerChat && !order.customerChat.includes(OWNER_NUMBER)) {
        await client.sendMessage(order.customerChat, statusMsg);
      }
    } catch (_) {}
    return true;
  }

  return false;
}

async function handleCommand(msg) {
  const raw = (msg.body || '').trim();
  const text = normalize(raw);
  if (!text) return;

  const admin = isOwner(msg) || isSelfChat(msg);

  if (await handleOrderFlow(msg, text)) return;
  if (admin && await handleAdmin(msg, text)) return;

  if (text === 'ping') {
    await safeReply(msg, 'pong ✅');
    return;
  }

  if (text === 'hola' || text === 'buenas' || text === 'hello' || text === 'menu' || text === 'ayuda' || text === 'help') {
    const name = msg._data?.notifyName || 'hola';
    await safeReply(msg, `Hola, ${name}. 👋\n\n${helpText(admin)}`);
    return;
  }

  if (text === 'productos' || text === 'catalogo' || text === 'producto') {
    await safeReply(msg, await productListText());
    return;
  }

  if (text.startsWith('producto ')) {
    const id = text.split(/\s+/)[1];
    await safeReply(msg, await productDetailText(id));
    return;
  }

  if (text.startsWith('comprar')) {
    const parts = text.split(/\s+/);
    const id = parts[1];
    if (!id) {
      await safeReply(msg, 'Indica el ID del producto. Ejemplo: *comprar 1*\n\n' + await productListText());
      return;
    }
    await startOrder(msg, id);
    return;
  }

  if (/^[1-9]\d*$/.test(text)) {
    const productsList = await loadProducts();
    const p = productsList.find((x) => String(x.id) === text);
    if (p) {
      await safeReply(msg, await productDetailText(text) + '\n\nSi deseas comprarlo responde: *comprar ' + text + '*');
      return;
    }
  }

  if (text === 'info') {
    await safeReply(msg, ['*1Gx*', 'Soluciones y servicios personalizados.', '', 'Escribe *productos* para ver opciones o *comprar <id>* para iniciar un pedido.'].join('\n'));
    return;
  }

  if (text === 'horario') {
    await safeReply(msg, ['🕒 *Horario de atención*', 'Lunes a Viernes: 9:00 AM - 6:00 PM', 'Sábado: 10:00 AM - 2:00 PM', 'Domingo: cerrado'].join('\n'));
    return;
  }

  if (text === 'contacto') {
    await safeReply(msg, ['📞 *Contacto 1Gx*', `WhatsApp: +${OWNER_NUMBER}`, 'Correo: contacto@1gx.mx'].join('\n'));
    return;
  }

  await safeReply(msg, 'Puedo ayudarte con información y compras. Escribe *menu* o *productos* para empezar.');
}

client.on('qr', (qr) => {
  console.log('\nEscanea este QR con WhatsApp (Dispositivos vinculados):\n');
  qrcode.generate(qr, { small: true });
});

client.on('ready', () => {
  console.log('✅ Bot de WhatsApp listo y conectado.');
  console.log(`📱 Número admin: +${OWNER_NUMBER}`);
});

client.on('authenticated', () => {
  console.log('🔐 Autenticado correctamente.');
});

client.on('auth_failure', (msg) => {
  console.error('❌ Fallo de autenticación:', msg);
});

client.on('disconnected', (reason) => {
  console.warn('⚠️ Cliente desconectado:', reason);
});

client.on('change_state', (state) => {
  console.log('🔄 Estado:', state);
});

client.on('loading_screen', (percent, message) => {
  console.log(`⏳ Cargando WhatsApp Web: ${percent}% - ${message}`);
});

client.on('message_create', async (msg) => {
  try {
    if (msg.from === 'status@broadcast') return;
    const body = (msg.body || '').trim();
    if (!body) return;
    const id = msg.id?._serialized;
    if (id && sentIds.has(id)) return;

    console.log(`[msg] from=${msg.from} author=${msg.author || ''} to=${msg.to || ''} fromMe=${msg.fromMe} body=${JSON.stringify(body)}`);

    await handleCommand(msg);
  } catch (err) {
    console.error('Error procesando mensaje:', err);
  }
});

process.on('SIGINT', async () => {
  console.log('\nCerrando bot...');
  await client.destroy();
  process.exit(0);
});

client.initialize();
