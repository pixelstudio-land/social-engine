import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function loadDotEnv() {
  const envPath = path.join(ROOT, '.env');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq === -1) continue;
    const k = t.slice(0, eq).trim();
    const v = t.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (!(k in process.env)) process.env[k] = v;
  }
}

loadDotEnv();

const isReply = process.argv.includes('--reply');
const version = (process.env.META_GRAPH_VERSION || 'v27.0').trim();

const RULES = [
  {
    brand: 'meuzapwrapped',
    userIdEnv: 'IG_WRAPPED_USER_ID',
    tokenEnv: 'IG_WRAPPED_ACCESS_TOKEN',
    keywords: ['eu quero', 'quero', 'link', 'manda', 'cade', 'cadê', 'onde', 'passa', 'como faz'],
    replyText: 'Aqui! Faz a sua retrospectiva grátis direto no celular (zero login): https://zap.superweb.fun/ (também tá no link da bio!)',
    maxRepliesPerRun: 15,
  },
];

function getAccount(rule) {
  const rawJson = (process.env.IG_ACCOUNTS_JSON || '').trim();
  if (rawJson) {
    try {
      const list = JSON.parse(rawJson);
      const found = list.find((a) => a && a.brand === rule.brand && a.userId && a.token);
      if (found) return { userId: String(found.userId).trim(), token: String(found.token).trim() };
    } catch {
      return null;
    }
  }
  const userId = (process.env[rule.userIdEnv] || '').trim();
  const token = (process.env[rule.tokenEnv] || '').trim();
  if (!userId || !token) return null;
  return { userId, token };
}

function apiBaseFor(token) {
  return token.startsWith('IG') ? 'https://graph.instagram.com' : 'https://graph.facebook.com';
}

function matchesKeyword(text, keywords) {
  const lower = String(text || '').toLowerCase();
  return keywords.some((kw) => lower.includes(kw));
}

async function processRule(rule) {
  const acc = getAccount(rule);
  if (!acc) {
    console.log(`[${rule.brand}] SKIPPED (credenciais ausentes)`);
    return;
  }
  const base = apiBaseFor(acc.token);

  // Busca últimos 6 posts/Reels da conta
  const mRes = await fetch(`${base}/${version}/${acc.userId}/media?fields=id,username&limit=6&access_token=${encodeURIComponent(acc.token)}`);
  const mJson = await mRes.json();
  if (!mRes.ok) {
    console.log(`[${rule.brand}] ERROR media: ${mJson?.error?.message || mRes.status}`);
    return;
  }

  // Descobre o username da própria conta para não responder a si mesmo nem duplicar resposta
  const uRes = await fetch(`${base}/${version}/${acc.userId}?fields=username&access_token=${encodeURIComponent(acc.token)}`);
  const uJson = await uRes.json();
  const ownUsername = String(uJson?.username || '').toLowerCase();

  let repliedCount = 0;
  for (const media of mJson.data || []) {
    if (repliedCount >= rule.maxRepliesPerRun) break;
    const cRes = await fetch(
      `${base}/${version}/${media.id}/comments?fields=id,text,username,replies{username}&limit=50&access_token=${encodeURIComponent(acc.token)}`,
    );
    const cJson = await cRes.json();
    if (!cRes.ok) continue;

    for (const c of cJson.data || []) {
      if (repliedCount >= rule.maxRepliesPerRun) break;
      const author = String(c.username || '').toLowerCase();
      if (ownUsername && author === ownUsername) continue;
      if (!matchesKeyword(c.text, rule.keywords)) continue;

      const alreadyReplied = (c.replies?.data || []).some(
        (rep) => ownUsername && String(rep.username || '').toLowerCase() === ownUsername,
      );
      if (alreadyReplied) continue;

      if (!isReply) {
        console.log(`[${rule.brand}] DRY_RUN -> responderia comentário ${c.id} de @${c.username}`);
        repliedCount++;
        continue;
      }

      const pRes = await fetch(`${base}/${version}/${c.id}/replies`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: rule.replyText, access_token: acc.token }),
      });
      if (pRes.ok) {
        console.log(`[${rule.brand}] REPLIED -> comentário ${c.id}`);
        repliedCount++;
      } else {
        const pJson = await pRes.json().catch(() => ({}));
        console.log(`[${rule.brand}] ERROR reply ${c.id}: ${pJson?.error?.message || pRes.status}`);
      }
    }
  }
  console.log(`[${rule.brand}] Concluído (respostas=${repliedCount}, modo=${isReply ? 'LIVE' : 'DRY_RUN'}).`);
}

async function main() {
  for (const rule of RULES) {
    await processRule(rule);
  }
}

main().catch((err) => {
  console.error('Erro no auto-reply:', err.message);
  process.exit(1);
});
