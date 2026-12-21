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

function parseModes(raw) {
  const fallback = ['reel', 'story'];
  if (!raw) return fallback;
  const list = (Array.isArray(raw) ? raw : String(raw).split(','))
    .map((x) => x.trim().toLowerCase())
    .filter((x) => ['feed', 'story', 'reel'].includes(x));
  return list.length > 0 ? list : fallback;
}

function getInstagramAccountsForBrand(brand) {
  const defaultModes = parseModes(process.env.IG_MODES);
  const rawJson = (process.env.IG_ACCOUNTS_JSON || '').trim();
  if (rawJson) {
    let parsed;
    try {
      parsed = JSON.parse(rawJson);
    } catch {
      throw new Error('IG_ACCOUNTS_JSON inválido (esperado array JSON).');
    }
    if (!Array.isArray(parsed)) {
      throw new Error('IG_ACCOUNTS_JSON deve ser um array JSON de contas.');
    }
    return parsed
      .filter((acc) => acc && acc.brand === brand.id && acc.userId && acc.token)
      .map((acc, idx) => ({
        label: String(acc.label || `${brand.id}-${idx + 1}`),
        userId: String(acc.userId).trim(),
        token: String(acc.token).trim(),
        api: acc.api ? String(acc.api).trim() : '',
        modes: parseModes(acc.modes || defaultModes),
      }));
  }

  const userId = (process.env[brand.instagramEnv.userId] || '').trim();
  const token = (process.env[brand.instagramEnv.token] || '').trim();
  if (!userId || !token) return [];
  return [{ label: brand.id, userId, token, modes: defaultModes }];
}

function resolveApiBase(account) {
  const mode = String(account.api || process.env.IG_API_MODE || 'auto').trim().toLowerCase();
  if (mode === 'instagram') return 'https://graph.instagram.com';
  if (mode === 'facebook') return 'https://graph.facebook.com';
  return account.token.startsWith('IG') ? 'https://graph.instagram.com' : 'https://graph.facebook.com';
}

function sanitizeMetaError(errObj) {
  const msg = errObj?.error?.message || errObj?.message || 'Erro desconhecido';
  const code = errObj?.error?.code ? ` (code ${errObj.error.code})` : '';
  return `${msg}${code}`;
}

async function waitForIgContainer(apiBase, version, containerId, token, maxAttempts = 30, delayMs = 4000) {
  for (let i = 0; i < maxAttempts; i++) {
    const res = await fetch(
      `${apiBase}/${version}/${containerId}?fields=status_code,status&access_token=${encodeURIComponent(token)}`,
    );
    const data = await res.json();
    if (!res.ok) throw new Error(`Falha ao consultar status do vídeo: ${sanitizeMetaError(data)}`);
    if (data.status_code === 'FINISHED') return true;
    if (data.status_code === 'ERROR' || data.status_code === 'EXPIRED') {
      throw new Error(`Processamento do Reel falhou (${data.status_code}): ${data.status || ''}`);
    }
    await new Promise((r) => setTimeout(r, delayMs));
  }
  throw new Error('Tempo limite aguardando processamento do Reel na Meta.');
}

async function publishIgContainer(apiBase, version, userId, token, payload) {
  const cRes = await fetch(`${apiBase}/${version}/${userId}/media`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, access_token: token }),
  });
  const cJson = await cRes.json();
  if (!cRes.ok || !cJson.id) {
    throw new Error(`Container IG falhou: ${sanitizeMetaError(cJson)}`);
  }

  // Aguarda processamento mesmo em imagens (Story/Feed), evitando erro 9007
  await waitForIgContainer(apiBase, version, cJson.id, token);

  let lastErr = null;
  for (let attempt = 1; attempt <= 5; attempt++) {
    const pRes = await fetch(`${apiBase}/${version}/${userId}/media_publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ creation_id: cJson.id, access_token: token }),
    });
    const pJson = await pRes.json();
    if (pRes.ok) return pJson.id;
    lastErr = sanitizeMetaError(pJson);
    if (pJson?.error?.code === 9007 && attempt < 5) {
      await new Promise((r) => setTimeout(r, 3000));
      continue;
    }
    break;
  }
  throw new Error(`Publicação IG falhou: ${lastErr}`);
}

// ── 1. TELEGRAM BOT (opcional — entrega no celular para postagem manual assistida) ──
async function sendToTelegram(brand) {
  const token = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = (process.env.TELEGRAM_CHAT_ID || '').trim();
  if (!token || !chatId) return { skipped: true, reason: 'TELEGRAM_BOT_TOKEN/CHAT_ID ausentes' };

  const caption = `[${brand.name} — ${manifest.date}]\n\n${brand.captions.whatsapp}`.slice(0, 1020);
  if (!isPublish) return { dryRun: true, target: 'telegram', brand: brand.id };

  const hasReel = brand.reelPath && fs.existsSync(brand.reelPath);
  const form = new FormData();
  form.append('chat_id', chatId);
  form.append('caption', caption);
  if (hasReel) {
    form.append('video', new Blob([fs.readFileSync(brand.reelPath)], { type: 'video/mp4' }), path.basename(brand.reelPath));
  } else {
    form.append('photo', new Blob([fs.readFileSync(brand.storyPath)], { type: 'image/png' }), path.basename(brand.storyPath));
  }
  const endpoint = hasReel ? 'sendVideo' : 'sendPhoto';
  const res = await fetch(`https://api.telegram.org/bot${token}/${endpoint}`, {
    method: 'POST',
    body: form,
  });
  if (!res.ok) throw new Error(`Telegram HTTP ${res.status}`);

  const fullText = `INSTAGRAM:\n${brand.captions.instagram}\n\n---\nTIKTOK:\n${brand.captions.tiktok}`.slice(0, 4000);
  await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text: fullText }),
  });
  return { ok: true, target: 'telegram', brand: brand.id };
}

// ── 2. INSTAGRAM BUSINESS (Meta Graph API oficial — 1 ou N contas por marca!) ──
async function publishToInstagramAccount(brand, account) {
  const mediaBase = (process.env.PUBLIC_MEDIA_BASE_URL || '').trim().replace(/\/+$/, '');
  const version = (process.env.META_GRAPH_VERSION || 'v27.0').trim();
  const apiBase = resolveApiBase(account);
  const apiTag = apiBase.includes('instagram.com') ? 'ig-login' : 'fb-login';
  if (!mediaBase) {
    return { skipped: true, reason: 'Configure PUBLIC_MEDIA_BASE_URL' };
  }

  const feedUrl = `${mediaBase}/${brand.feedRel}`;
  const storyUrl = `${mediaBase}/${brand.storyRel}`;
  const reelUrl = brand.reelRel ? `${mediaBase}/${brand.reelRel}` : '';
  const activeModes = account.modes.filter((m) => (m === 'reel' ? Boolean(reelUrl) : true));

  if (!isPublish) {
    return {
      dryRun: true,
      info: `${account.label} (${apiTag}/${version}) [${activeModes.join(',')}]`,
    };
  }

  const published = [];
  if (activeModes.includes('reel')) {
    const id = await publishIgContainer(apiBase, version, account.userId, account.token, {
      media_type: 'REELS',
      video_url: reelUrl,
      caption: brand.captions.instagram,
      share_to_feed: true,
    });
    published.push(`reel:${id}`);
  }

  if (activeModes.includes('feed')) {
    const id = await publishIgContainer(apiBase, version, account.userId, account.token, {
      image_url: feedUrl,
      caption: brand.captions.instagram,
    });
    published.push(`feed:${id}`);
  }

  if (activeModes.includes('story')) {
    const id = await publishIgContainer(apiBase, version, account.userId, account.token, {
      image_url: storyUrl,
      media_type: 'STORIES',
    });
    published.push(`story:${id}`);
  }

  return { ok: true, info: `${account.label} (${apiTag}) → ${published.join(' | ')}` };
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

    const igAccounts = getInstagramAccountsForBrand(brand);
    if (igAccounts.length === 0) {
      results.push({
        brand: brand.id,
        channel: 'instagram',
        skipped: true,
        reason: `Configure IG_ACCOUNTS_JSON ou ${brand.instagramEnv.userId}/${brand.instagramEnv.token} + PUBLIC_MEDIA_BASE_URL`,
      });
    } else {
      for (const acc of igAccounts) {
        try {
          results.push({
            brand: `${brand.id} (${acc.label})`,
            channel: 'instagram',
            ...(await publishToInstagramAccount(brand, acc)),
          });
        } catch (err) {
          results.push({
            brand: `${brand.id} (${acc.label})`,
            channel: 'instagram',
            error: true,
            reason: err.message,
          });
        }
      }
    }
  }

  results.push({ brand: 'all', channel: 'webhook', ...(await sendWebhook()) });
  console.table(results.map((r) => ({
    brand: r.brand,
    channel: r.channel,
    status: r.ok ? 'OK' : r.dryRun ? 'DRY_RUN' : r.error ? 'ERROR' : 'SKIPPED',
    info: r.info || r.reason || r.url || '',
  })));

  if (results.some((r) => r.error)) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('Erro no publisher:', err.message);
  process.exit(1);
});
