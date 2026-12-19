# 1Gx WhatsApp Bot

Bot de WhatsApp para el número **+52 55 5468 4871** usando `whatsapp-web.js` (WhatsApp Web).

## Requisitos
- Node.js 18+ (recomendado 20+)
- Google Chrome/Chromium (whatsapp-web.js usa Puppeteer)

## Instalación
```bash
cd whatsapp-bot
npm install
```

## Uso
```bash
npm start
```

1. Ejecuta el comando.
2. Escanea el QR con WhatsApp en el teléfono `+52 55 5468 4871`:
   - WhatsApp > Dispositivos vinculados > Vincular un dispositivo.
3. Cuando veas "Bot de WhatsApp listo y conectado", envía `menu` al mismo chat (o desde el mismo número) para probar.

## Comandos incluidos
- `hola`
- `menu` / `ayuda`
- `info`
- `horario`
- `contacto`
- `ping`

## Notas
- El bot está configurado para responder **solo** a mensajes del número dueño (`525554684871`) por seguridad.
- La sesión se guarda en `whatsapp-bot/.wwebjs_auth/` para no escanear el QR cada vez.
- Para producción (24/7), ejecútalo en un servidor/PC encendida y usa un process manager como `pm2`.

## Personalización rápida
Edita `index.js`:
- `OWNER_NUMBER`: número del bot
- `helpText()` y `handleCommand()`: comandos y respuestas
