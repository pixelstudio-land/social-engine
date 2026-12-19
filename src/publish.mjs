import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

// Carrega .env simples sem dependência externa
function loadDotEnv() {
  const envPath = path.join(ROOT, '.env');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (!(key in process.env)) process.env[key] = val;
  }
}

loadDotEnv();

const isPublish = process.argv.includes('--publish');
const manifestPath = path.join(ROOT, 'output', 'latest-manifest.json');
if (!fs.existsSync(manifestPath)) {
  console.error('Manifest não encontrado. Rode "npm run generate" primeiro.');
  process.exit(1);
}
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

// ── 1. TELEGRAM BOT (envia cards + legendas pro celular -> WhatsApp Status / TikTok) ──
async function sendToTelegram(brand) {
  const token = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = (process.env.TELEGRAM_CHAT_ID || '').trim();
  if (!token || !chatId) return { skipped: true, reason: 'TELEGRAM_BOT_TOKEN/CHAT_ID ausentes' };

  const caption = `[${brand.name} — ${manifest.date}]\n\n${brand.captions.whatsapp}`.slice(0, 1020);
  if (!isPublish) return { dryRun: true, target: 'telegram', brand: brand.id };

  const form = new FormData();
  form.append('chat_id', chatId);
  form.append('caption', caption);
  const imgBuf = fs.readFileSync(brand.storyPath);
  form.append('photo', new Blob([imgBuf], { type: 'image/png' }), path.basename(brand.storyPath));

  const res = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
    method: 'POST',
    body: form,
  });
  if (!res.ok) throw new Error(`Telegram HTTP ${res.status}: ${await res.text()}`);

  // Envia legenda completa de Instagram/TikTok em mensagem de texto separada
  const fullText = `INSTAGRAM:\n${brand.captions.instagram}\n\n---\nTIKTOK:\n${brand.captions.tiktok}`.slice(0, 4000);
  await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text: fullText }),
  });
  return { ok: true, target: 'telegram', brand: brand.id };
}

// ── 2. INSTAGRAM BUSINESS (Meta Graph API oficial — multi-conta) ──
async function publishToInstagram(brand) {
  const userId = (process.env[brand.instagramEnv.userId] || '').trim();
  const token = (process.env[brand.instagramEnv.token] || '').trim();
  const mediaBase = (process.env.PUBLIC_MEDIA_BASE_URL || '').trim().replace(/\/+$/, '');
  const version = (process.env.META_GRAPH_VERSION || 'v21.0').trim();

  if (!userId || !token || !mediaBase) {
    return {
      skipped: true,
      reason: `Configure ${brand.instagramEnv.userId}, ${brand.instagramEnv.token} e PUBLIC_MEDIA_BASE_URL`,
    };
  }

  const feedUrl = `${mediaBase}/${brand.feedRel}`;
  const storyUrl = `${mediaBase}/${brand.storyRel}`;
  if (!isPublish) return { dryRun: true, target: 'instagram', brand: brand.id, feedUrl, storyUrl };

  // Feed post (container -> publish)
  const c1 = await fetch(`https://graph.facebook.com/${version}/${userId}/media`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      image_url: feedUrl,
      caption: brand.captions.instagram,
      access_token: token,
    }),
  });
  const cj1 = await c1.json();
  if (!c1.ok || !cj1.id) throw new Error(`IG container feed falhou: ${JSON.stringify(cj1)}`);

  const p1 = await fetch(`https://graph.facebook.com/${version}/${userId}/media_publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ creation_id: cj1.id, access_token: token }),
  });
  const pj1 = await p1.json();
  if (!p1.ok) throw new Error(`IG publish feed falhou: ${JSON.stringify(pj1)}`);

  // Story (container -> publish)
  const c2 = await fetch(`https://graph.facebook.com/${version}/${userId}/media`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      image_url: storyUrl,
      media_type: 'STORIES',
      access_token: token,
    }),
  });
  const cj2 = await c2.json();
  let storyPublished = false;
  if (c2.ok && cj2.id) {
    const p2 = await fetch(`https://graph.facebook.com/${version}/${userId}/media_publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ creation_id: cj2.id, access_token: token }),
    });
    storyPublished = p2.ok;
  }

  return { ok: true, target: 'instagram', brand: brand.id, feedId: pj1.id, storyPublished };
}

// ── 3. WEBHOOK OPCIONAL (Make / Zapier / n8n / Postiz) ──
async function sendWebhook() {
  const url = (process.env.CUSTOM_PUBLISH_WEBHOOK_URL || '').trim();
  if (!url) return { skipped: true, reason: 'CUSTOM_PUBLISH_WEBHOOK_URL ausente' };
  if (!isPublish) return { dryRun: true, target: 'webhook', url };

  const headers = { 'Content-Type': 'application/json' };
  if (process.env.CUSTOM_PUBLISH_WEBHOOK_SECRET) {
    headers['X-Social-Engine-Secret'] = process.env.CUSTOM_PUBLISH_WEBHOOK_SECRET;
  }
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(manifest),
  });
  if (!res.ok) throw new Error(`Webhook HTTP ${res.status}`);
  return { ok: true, target: 'webhook' };
}

async function main() {
  console.log(`Modo: ${isPublish ? 'PUBLICAÇÃO REAL' : 'DRY-RUN (simulação segura)'} — Data: ${manifest.date}`);
  const results = [];
  for (const brand of manifest.brands) {
    results.push({ brand: brand.id, channel: 'telegram', ...(await sendToTelegram(brand)) });
    results.push({ brand: brand.id, channel: 'instagram', ...(await publishToInstagram(brand)) });
  }
  results.push({ brand: 'all', channel: 'webhook', ...(await sendWebhook()) });
  console.table(results.map((r) => ({
    brand: r.brand,
    channel: r.channel,
    status: r.ok ? 'OK' : r.dryRun ? 'DRY_RUN' : 'SKIPPED',
    info: r.reason || r.feedId || r.url || '',
  })));
}

main().catch((err) => {
  console.error('Erro no publisher:', err);
  process.exit(1);
});
