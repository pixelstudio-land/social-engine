import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(ROOT, 'config', 'brands.json');
const HISTORY_PATH = path.join(ROOT, 'data', 'history.json');

const config = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));

function getTodayIso(tz = 'America/Sao_Paulo') {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year').value;
  const m = parts.find((p) => p.type === 'month').value;
  const d = parts.find((p) => p.type === 'day').value;
  return `${y}-${m}-${d}`;
}

function loadHistory() {
  try {
    return JSON.parse(fs.readFileSync(HISTORY_PATH, 'utf8'));
  } catch {
    return { aposento: [], morada: [], wrapped: [] };
  }
}

function saveHistory(h) {
  fs.mkdirSync(path.dirname(HISTORY_PATH), { recursive: true });
  fs.writeFileSync(HISTORY_PATH, JSON.stringify(h, null, 2), 'utf8');
}

function resolvePath(p) {
  if (!p) return '';
  return path.isAbsolute(p) ? p : path.resolve(ROOT, p);
}

function getLocalDayIndex(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
}

function getPythonBin() {
  if (process.env.PYTHON) return process.env.PYTHON;
  return process.platform === 'win32' ? 'python' : 'python3';
}

function pickByIndex(list, idx, usedKeys, keyFn) {
  const chosen = list[((idx % list.length) + list.length) % list.length];
  const key = keyFn(chosen);
  if (!usedKeys.includes(key)) usedKeys.push(key);
  if (usedKeys.length > 60) usedKeys.shift();
  return chosen;
}

function loadAposentoVerses(sourcePath) {
  const fullPath = resolvePath(sourcePath);
  const raw = fs.readFileSync(fullPath, 'utf8');
  if (fullPath.toLowerCase().endsWith('.json')) {
    return JSON.parse(raw);
  }
  const match = raw.match(/const\s+VERSICULOS\s*=\s*(\[[\s\S]*?\r?\n\]);/);
  if (!match) throw new Error('Não encontrei VERSICULOS em script.js');
  return vm.runInNewContext(match[1]);
}

function loadMoradaTraditions(tradPath) {
  const fullPath = resolvePath(tradPath);
  const raw = fs.readFileSync(fullPath, 'utf8');
  if (fullPath.toLowerCase().endsWith('.json')) {
    return JSON.parse(raw).filter((t) => !t.redirectUrl);
  }
  const win = {};
  vm.runInNewContext(raw, { window: win });
  return (win.MORADA_TRADITIONS || []).filter((t) => !t.redirectUrl);
}

const WRAPPED_HOOKS = [
  { id: 'casal-vaco', tag: 'Retrospectiva 2026', headline: 'Quem deixou mais no vácuo em 2026?', subtitle: 'Jogue a conversa no Zap Wrapped e descubra em 5 segundos — 100% no seu celular.', creative: '1_capa_curiosidade.png', hook: 'Mandei a nossa conversa de 2026 no Zap Wrapped e o resultado deu briga kkk' },
  { id: 'spoiler-borrado', tag: 'Viral de Fim de Ano', headline: 'Nosso ano inteiro no Zap em 1 card', subtitle: 'Top 5 palavras, emojis, áudios, horário de pico e figurinhas.', creative: '2_spoiler_borrado.png', hook: 'Você tem coragem de ver quem realmente carrega a conversa nas costas?' },
  { id: 'grupo-amigos', tag: 'Grupos do WhatsApp', headline: 'Quem carrega esse grupo nas costas?', subtitle: 'Gere o card 9:16 GRÁTIS e mande no grupo agora.', creative: '3_card_exemplo_coral.png', hook: 'Chegou a hora de expor o maior falador do grupo em 2026!' },
  { id: 'audios-2026', tag: 'Podcast no Zap', headline: 'Quem mandou mais áudio de 5 minutos?', subtitle: 'Retrospectiva do WhatsApp estilo Spotify Wrapped — grátis e privada.', creative: '4_card_exemplo_menta.png', hook: 'Tem gente que não manda mensagem, manda podcast. Olha o nosso placar de 2026!' },
  { id: 'red-green-flags', tag: 'Modo Casal 2026', headline: 'Red flags & green flags do seu chat', subtitle: 'Gere seu card pros Stories grátis. Nada sai do seu aparelho.', creative: 'bonus_card_puro_coral.png', hook: 'Fizemos o teste de red e green flags da nossa conversa do ano.' },
  { id: 'privacidade-zero', tag: '100% Privado', headline: 'Sua conversa nunca sai do celular', subtitle: 'Zero login, zero servidor guardando seu chat. Teste grátis agora.', creative: 'bonus_card_puro_menta.png', hook: 'Medo de vazar conversa? No MeuZapWrapped tudo roda direto no seu aparelho!' },
  { id: 'hora-pico', tag: 'Curiosidade 2026', headline: 'Qual foi o horário mais ativo de vocês?', subtitle: 'Descubra se vocês são time madrugada ou café da manhã.', creative: '1_capa_curiosidade.png', hook: 'O horário de pico da nossa conversa entregou tudo kkk' },
  { id: 'top-palavras', tag: 'Stories 9:16', headline: 'As 5 palavras que definiram 2026', subtitle: 'Card pronto para postar nos Stories em menos de 10 segundos.', creative: '3_card_exemplo_coral.png', hook: 'As 5 palavras mais repetidas do nosso ano ficaram hilárias!' },
  { id: 'melhores-amigos', tag: 'Amizade 2026', headline: 'Mande pro amigo que fala todo dia', subtitle: 'Retrospectiva grátis — sem assinatura (clean R$ 4,90 opcional).', creative: '4_card_exemplo_menta.png', hook: 'Todo mundo tem aquela amizade que merece um Wrapped próprio.' },
  { id: 'presente-casal', tag: 'Casais 2026', headline: 'Um resumo fofo do ano de vocês', subtitle: 'Baixe o card 9:16 pronto com temas e fotos de perfil.', creative: '2_spoiler_borrado.png', hook: 'Faltam poucos dias para acabar o ano — já fez a retrospectiva com seu amor?' },
];

function buildUtm(baseUrl, source, medium, campaign) {
  const u = new URL(baseUrl);
  u.searchParams.set('utm_source', source);
  u.searchParams.set('utm_medium', medium);
  u.searchParams.set('utm_campaign', campaign);
  return u.toString();
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function getBrtHour(tz = 'America/Sao_Paulo') {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hour: '2-digit',
    hour12: false,
  }).formatToParts(new Date());
  return Number(parts.find((p) => p.type === 'hour').value) % 24;
}

function parseCliArgs() {
  const out = { slot: '', brands: null };
  for (const arg of process.argv.slice(2)) {
    if (arg.startsWith('--slot=')) out.slot = arg.slice(7).trim().toLowerCase();
    else if (arg.startsWith('--brands=')) {
      const list = arg.slice(9).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
      if (list.length > 0) out.brands = new Set(list);
    }
  }
  return out;
}

const SLOTS = ['morning', 'lunch', 'afternoon', 'night'];

function resolveSlot(requested, tz) {
  if (SLOTS.includes(requested)) return requested;
  const h = getBrtHour(tz);
  if (h < 11) return 'morning';
  if (h < 15) return 'lunch';
  if (h < 19) return 'afternoon';
  return 'night';
}

function isBrandActive(cfg, brandId, today, brandsFilter) {
  if (!cfg?.enabled) return false;
  if (brandsFilter && !brandsFilter.has(brandId)) return false;
  if (cfg.expiresAfter && today > cfg.expiresAfter) {
    console.log(`[${brandId}] Pausada automaticamente (expiresAfter=${cfg.expiresAfter}).`);
    return false;
  }
  return true;
}

function main() {
  const cli = parseCliArgs();
  const today = getTodayIso(config.timezone);
  const slot = resolveSlot(cli.slot, config.timezone);
  const slotIdx = SLOTS.indexOf(slot);
  const dayIndex = getLocalDayIndex(today);
  const outDayDir = path.join(ROOT, 'output', today);
  fs.mkdirSync(outDayDir, { recursive: true });

  const history = loadHistory();
  const renderJobs = [];
  const videoJobs = [];
  const manifest = { date: today, slot, generatedAt: new Date().toISOString(), brands: [] };

  // ── 1. APOSENTO ALTO ──
  const apCfg = config.brands['aposento-alto'];
  if (isBrandActive(apCfg, 'aposento-alto', today, cli.brands)) {
    const verses = loadAposentoVerses(apCfg.sourceScript);
    const v = pickByIndex(verses, dayIndex, history.aposento, (x) => x.ref);
    const photoPath = resolvePath(apCfg.photos[dayIndex % apCfg.photos.length]);
    const dir = path.join(outDayDir, 'aposento-alto');
    fs.mkdirSync(dir, { recursive: true });
    const storyPath = path.join(dir, 'story_9x16.png');
    const feedPath = path.join(dir, 'feed_4x5.png');
    const reelPath = path.join(dir, 'reel_9x16.mp4');

    const jobBase = {
      style: 'sacred',
      header: 'Aposento Alto',
      tag: 'Palavra Viva & Oração',
      quote: v.text,
      ref: v.ref,
      greeting: 'Um lugar de encontro com Deus',
      domain: 'aposentoalto.com.br',
      photoPath,
      logoPath: resolvePath(apCfg.logo),
      bgColor: apCfg.palette.bg,
      accentColor: apCfg.palette.accentLight,
      textColor: apCfg.palette.text,
    };
    renderJobs.push({ ...jobBase, output: storyPath, width: 1080, height: 1920 });
    renderJobs.push({ ...jobBase, output: feedPath, width: 1080, height: 1350 });
    videoJobs.push({
      input: storyPath,
      output: reelPath,
      audioPath: resolvePath(apCfg.ambientAudio || ''),
      duration: 7.0,
      fps: 30,
      zoomEnd: 1.07,
    });

    const igLink = buildUtm(apCfg.siteUrl, 'instagram', 'feed', today);
    const waLink = buildUtm(apCfg.siteUrl, 'whatsapp', 'status', today);
    const ttLink = buildUtm(apCfg.siteUrl, 'tiktok', 'bio', today);

    const captions = {
      instagram: `“${v.text}” (${v.ref})\n\nComece o seu dia em paz antes de abrir as notícias. No Aposento Alto você encontra versículo do dia, sala de oração com música serena, jornadas de 7 dias e diário espiritual — 100% gratuito e sem anúncios.\n\nSalve para reler quando o dia pesar · Envie para quem precisa de paz hoje.\n\nLink na bio: ${igLink}\n\n${apCfg.hashtags}`,
      whatsapp: `“${v.text}” (${v.ref})\n\nReserve 3 minutos em paz com Deus hoje no Aposento Alto (gratuito e sem anúncios):\n${waLink}`,
      tiktok: `“${v.text}” (${v.ref}) — Feche a correria por 3 minutos e entre na Sala de Oração.\nLink na bio: ${ttLink}\n${apCfg.hashtags}`,
    };

    fs.writeFileSync(
      path.join(dir, 'legendas.md'),
      `# Aposento Alto — ${today}\n\n**Versículo:** ${v.ref}\n\n## Instagram (Feed / Reels / Stories)\n\`\`\`text\n${captions.instagram}\n\`\`\`\n\n## WhatsApp Status / Grupos\n\`\`\`text\n${captions.whatsapp}\n\`\`\`\n\n## TikTok / YouTube Shorts\n\`\`\`text\n${captions.tiktok}\n\`\`\`\n`,
      'utf8',
    );

    manifest.brands.push({
      id: 'aposento-alto',
      name: apCfg.name,
      theme: v.ref,
      storyPath,
      feedPath,
      reelPath,
      storyRel: `${today}/aposento-alto/story_9x16.png`,
      feedRel: `${today}/aposento-alto/feed_4x5.png`,
      reelRel: `${today}/aposento-alto/reel_9x16.mp4`,
      captions,
      instagramEnv: apCfg.instagramEnv,
    });
  }

  // ── 2. MORADA DA PAZ (rodízio justo e determinístico entre as 8 tradições) ──
  const mpCfg = config.brands['morada-da-paz'];
  if (isBrandActive(mpCfg, 'morada-da-paz', today, cli.brands)) {
    const traditions = loadMoradaTraditions(mpCfg.sourceTraditions);
    const t = traditions[dayIndex % traditions.length];
    const cycleIdx = Math.floor(dayIndex / traditions.length);
    const teaching = pickByIndex(t.teachings, cycleIdx, history.morada, (x) => `${t.id}:${x.ref}:${x.text.slice(0, 20)}`);
    const photoPath = path.join(resolvePath(mpCfg.imagesDir), `${t.id}.jpg`);
    const dir = path.join(outDayDir, 'morada-da-paz');
    fs.mkdirSync(dir, { recursive: true });
    const storyPath = path.join(dir, 'story_9x16.png');
    const feedPath = path.join(dir, 'feed_4x5.png');
    const reelPath = path.join(dir, 'reel_9x16.mp4');

    const jobBase = {
      style: 'sacred',
      header: `Morada da Paz · ${t.name}`,
      tag: t.cardTag,
      quote: teaching.text,
      ref: teaching.ref,
      greeting: t.greeting,
      domain: 'aposentoalto.com.br/morada',
      photoPath,
      uprightSerif: t.id === 'candomble',
      bgColor: t.theme.bg,
      accentColor: t.theme.accentLight,
      textColor: t.theme.text,
    };
    renderJobs.push({ ...jobBase, output: storyPath, width: 1080, height: 1920 });
    renderJobs.push({ ...jobBase, output: feedPath, width: 1080, height: 1350 });
    videoJobs.push({
      input: storyPath,
      output: reelPath,
      audioPath: resolvePath(mpCfg.ambientAudio || ''),
      duration: 7.0,
      fps: 30,
      zoomEnd: 1.07,
    });

    const tradUrl = (src, med) => {
      const u = new URL(mpCfg.siteUrl);
      u.searchParams.set('trad', t.id);
      u.searchParams.set('utm_source', src);
      u.searchParams.set('utm_medium', med);
      u.searchParams.set('utm_campaign', `${today}_${t.id}`);
      return u.toString();
    };

    const hashtags = `${mpCfg.hashtagsBase} #${t.id}`;
    const captions = {
      instagram: `“${teaching.text}”\n— ${teaching.ref}\n\n${t.greeting}. Na Morada da Paz, cada tradição mantém seus próprios termos, leituras e atmosfera — gratuito e sem anúncios.\n\nSalve esta leitura · Compartilhe com quem busca silêncio e paz hoje.\n\nAcesse o espaço de ${t.name} (link na bio): ${tradUrl('instagram', 'feed')}\n\n${hashtags}`,
      whatsapp: `“${teaching.text}” (${teaching.ref})\n\n${t.greeting}. Conheça o espaço gratuito de ${t.name} na Morada da Paz:\n${tradUrl('whatsapp', 'status')}`,
      tiktok: `${t.name} — “${teaching.text}” (${teaching.ref}).\nAcesse na bio: ${tradUrl('tiktok', 'bio')}\n${hashtags}`,
    };

    fs.writeFileSync(
      path.join(dir, 'legendas.md'),
      `# Morada da Paz (${t.name}) — ${today}\n\n## Instagram\n\`\`\`text\n${captions.instagram}\n\`\`\`\n\n## WhatsApp Status / Grupos\n\`\`\`text\n${captions.whatsapp}\n\`\`\`\n\n## TikTok / YouTube Shorts\n\`\`\`text\n${captions.tiktok}\n\`\`\`\n`,
      'utf8',
    );

    manifest.brands.push({
      id: 'morada-da-paz',
      name: `${mpCfg.name} (${t.name})`,
      theme: teaching.ref,
      storyPath,
      feedPath,
      reelPath,
      storyRel: `${today}/morada-da-paz/story_9x16.png`,
      feedRel: `${today}/morada-da-paz/feed_4x5.png`,
      reelRel: `${today}/morada-da-paz/reel_9x16.mp4`,
      captions,
      instagramEnv: mpCfg.instagramEnv,
    });
  }

  // ── 3. MEUZAPWRAPPED (sprint multi-slot até expiresAfter) ──
  const zwCfg = config.brands['meuzapwrapped'];
  if (isBrandActive(zwCfg, 'meuzapwrapped', today, cli.brands)) {
    const hookIdx = dayIndex * SLOTS.length + Math.max(0, slotIdx);
    const hook = pickByIndex(WRAPPED_HOOKS, hookIdx, history.wrapped, (x) => x.id);
    const creativePath = path.join(resolvePath(zwCfg.creativesDir), hook.creative);
    const slotSub = slot === 'morning' ? '' : slot;
    const dir = slotSub ? path.join(outDayDir, 'meuzapwrapped', slotSub) : path.join(outDayDir, 'meuzapwrapped');
    const relPrefix = slotSub ? `${today}/meuzapwrapped/${slotSub}` : `${today}/meuzapwrapped`;
    fs.mkdirSync(dir, { recursive: true });
    const storyPath = path.join(dir, 'story_9x16.png');
    const feedPath = path.join(dir, 'feed_4x5.png');
    const reelPath = path.join(dir, 'reel_9x16.mp4');

    const jobBase = {
      style: 'wrapped',
      tag: hook.tag,
      headline: hook.headline,
      subtitle: hook.subtitle,
      cta: 'TESTE GRÁTIS • zap.superweb.fun',
      photoPath: fs.existsSync(creativePath) ? creativePath : '',
      bgColor: zwCfg.palette.bg,
      accentColor: zwCfg.palette.accent,
    };
    renderJobs.push({ ...jobBase, output: storyPath, width: 1080, height: 1920 });
    renderJobs.push({ ...jobBase, output: feedPath, width: 1080, height: 1350 });
    videoJobs.push({
      style: 'wrapped_kinetic',
      input: storyPath,
      output: reelPath,
      tag: hook.tag,
      headline: hook.headline,
      accentColor: zwCfg.palette.accent,
      audioPath: resolvePath(zwCfg.ambientAudio || ''),
      fps: 30,
    });

    const campaign = slotSub ? `${today}_${slotSub}` : today;
    const igLink = buildUtm(zwCfg.siteUrl, 'instagram', 'reels', campaign);
    const waLink = buildUtm(zwCfg.siteUrl, 'whatsapp', 'status', campaign);
    const ttLink = buildUtm(zwCfg.siteUrl, 'tiktok', 'foto', campaign);

    const captions = {
      instagram: `${hook.hook}\n\nComenta "EU QUERO" aqui embaixo que eu te mando o link agora!\n\nGera seu card 9:16 GRÁTIS pros Stories — mostra quem fala mais, emojis, top 5 palavras, horário de pico, áudios e figurinhas. Tudo 100% no seu celular (zero login, nada sai do aparelho)!\nQuer tirar a marca + liberar temas e fotos? R$ 4,90 único.\n\nOu testa direto no link da bio: ${igLink}\n\n${zwCfg.hashtags}`,
      whatsapp: `${hook.hook}\nGera grátis aqui (100% no celular): ${waLink}`,
      tiktok: `${hook.hook} ${hook.subtitle}\nSuba com uma música em alta! Link na bio: ${ttLink}\n${zwCfg.hashtags}`,
    };

    fs.writeFileSync(
      path.join(dir, 'legendas.md'),
      `# MeuZapWrapped — ${today} (${slot})\n\n**Hook:** ${hook.headline}\n**Criativo base:** \`${hook.creative}\`\n\n## Instagram (Reels / Feed / Stories)\n\`\`\`text\n${captions.instagram}\n\`\`\`\n\n## WhatsApp Status / Grupos\n\`\`\`text\n${captions.whatsapp}\n\`\`\`\n\n## TikTok (Foto / Vídeo)\n\`\`\`text\n${captions.tiktok}\n\`\`\`\n`,
      'utf8',
    );

    manifest.brands.push({
      id: 'meuzapwrapped',
      name: zwCfg.name,
      theme: `${hook.headline} [${slot}]`,
      storyPath,
      feedPath,
      reelPath,
      storyRel: `${relPrefix}/story_9x16.png`,
      feedRel: `${relPrefix}/feed_4x5.png`,
      reelRel: `${relPrefix}/reel_9x16.mp4`,
      captions,
      instagramEnv: zwCfg.instagramEnv,
    });
  }

  if (manifest.brands.length === 0) {
    fs.writeFileSync(path.join(ROOT, 'output', 'latest-manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
    console.log(`Nenhuma marca ativa para day=${today} slot=${slot}.`);
    return;
  }

  // Salva histórico + jobs e renderiza todas as 6 imagens em Pillow
  saveHistory(history);
  const pyBin = getPythonBin();
  const jobsFile = path.join(outDayDir, '_render_jobs.json');
  fs.writeFileSync(jobsFile, JSON.stringify(renderJobs, null, 2), 'utf8');
  execFileSync(pyBin, [path.join(__dirname, 'render_cards.py'), jobsFile], { stdio: 'inherit' });
  fs.unlinkSync(jobsFile);

  // Renderiza vídeos curtos 9:16 (MP4) para Reels, TikTok e YouTube Shorts
  const vjobsFile = path.join(outDayDir, '_video_jobs.json');
  fs.writeFileSync(vjobsFile, JSON.stringify(videoJobs, null, 2), 'utf8');
  execFileSync(pyBin, [path.join(__dirname, 'render_video.py'), vjobsFile], { stdio: 'inherit' });
  fs.unlinkSync(vjobsFile);

  // Remove referência de reel caso ffmpeg não estivesse disponível
  for (const b of manifest.brands) {
    if (!fs.existsSync(b.reelPath)) {
      delete b.reelPath;
      delete b.reelRel;
    }
  }

  // Salva manifest.json + resumo + dashboard HTML local (output/latest.html)
  fs.writeFileSync(path.join(outDayDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
  fs.writeFileSync(path.join(ROOT, 'output', 'latest-manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');

  const resumoLines = [
    `# Pacote Diário de Posts — ${today}`,
    '',
    ...manifest.brands.map((b) => `- [ ] **${b.name}** (${b.theme}) — \`${b.storyRel}\` | \`${b.feedRel}\`${b.reelRel ? ` | \`${b.reelRel}\`` : ''} | [legendas](${b.id}/legendas.md)`),
    '',
    `Abra \`output/latest.html\` no navegador para visualizar os cards/vídeos e copiar legendas em 1 clique.`,
  ];
  fs.writeFileSync(path.join(outDayDir, 'RESUMO_DO_DIA.md'), resumoLines.join('\n'), 'utf8');

  const cardsHtml = manifest.brands.map((b) => `
    <section class="brand-card">
      <div class="brand-head">
        <h2>${escapeHtml(b.name)}</h2>
        <span>${escapeHtml(b.theme)}</span>
      </div>
      <div class="img-row">
        <figure>
          <img src="${escapeHtml(b.storyRel)}" alt="Story 9:16 ${escapeHtml(b.name)}">
          <figcaption>Story / Status PNG (1080×1920)</figcaption>
        </figure>
        <figure>
          <img src="${escapeHtml(b.feedRel)}" alt="Feed 4:5 ${escapeHtml(b.name)}">
          <figcaption>Feed Instagram PNG (1080×1350)</figcaption>
        </figure>
        ${b.reelRel ? `
        <figure>
          <video src="${escapeHtml(b.reelRel)}" poster="${escapeHtml(b.storyRel)}" controls muted playsinline loop preload="metadata"></video>
          <figcaption>Reels / TikTok / Shorts MP4 (1080×1920)</figcaption>
        </figure>` : ''}
      </div>
      <div class="caps">
        ${Object.entries(b.captions).map(([net, text]) => `
          <div class="cap-box">
            <div class="cap-head">
              <strong>${escapeHtml(net.toUpperCase())}</strong>
              <button type="button" data-copy="${escapeHtml(text)}" onclick="copyCap(this)">Copiar legenda</button>
            </div>
            <pre>${escapeHtml(text)}</pre>
          </div>
        `).join('')}
      </div>
    </section>
  `).join('');

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <title>Social-Engine — Pacote de ${today}</title>
  <style>
    body { margin:0; font-family: system-ui, -apple-system, sans-serif; background:#0d1016; color:#f2f0eb; padding:32px 24px 64px; }
    header { max-width:1200px; margin:0 auto 28px; display:flex; justify-content:space-between; align-items:baseline; border-bottom:1px solid #252b36; padding-bottom:14px; }
    h1 { margin:0; font-size:26px; }
    .brand-card { max-width:1200px; margin:0 auto 30px; background:#151a22; border:1px solid #272f3c; border-radius:14px; padding:24px; }
    .brand-head { display:flex; justify-content:space-between; align-items:baseline; margin-bottom:18px; gap:12px; flex-wrap:wrap; }
    .brand-head h2 { margin:0; font-size:22px; color:#f0d060; }
    .brand-head span { font-size:13px; color:#a8b0bc; }
    .img-row { display:grid; grid-template-columns:repeat(auto-fit, minmax(260px, 1fr)); gap:18px; margin-bottom:18px; }
    @media (max-width:760px) { .img-row { grid-template-columns:1fr; } }
    figure { margin:0; background:#0d1016; border:1px solid #252b36; border-radius:10px; padding:12px; text-align:center; }
    figure img, figure video { max-width:100%; max-height:460px; border-radius:6px; background:#000; }
    figcaption { margin-top:8px; font-size:12px; color:#99a2af; }
    .caps { display:grid; grid-template-columns:repeat(auto-fit, minmax(260px, 1fr)); gap:12px; }
    .cap-box { background:#0d1016; border:1px solid #252b36; border-radius:10px; padding:12px; }
    .cap-head { display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; }
    .cap-head strong { font-size:11px; letter-spacing:0.1em; color:#f0d060; }
    button { background:#f0d060; color:#111; border:none; border-radius:6px; padding:5px 10px; font-size:11px; font-weight:700; cursor:pointer; }
    pre { margin:0; white-space:pre-wrap; font-family:inherit; font-size:12px; line-height:1.5; color:#d8dce2; }
  </style>
</head>
<body>
  <header>
    <h1>Social-Engine — Posts do Dia</h1>
    <span>${today} · ${manifest.brands.length} marcas prontas</span>
  </header>
  ${cardsHtml}
  <script>
    function copyCap(btn) {
      const text = btn.dataset.copy;
      const done = () => {
        const old = btn.textContent;
        btn.textContent = 'Copiado!';
        setTimeout(() => btn.textContent = old, 2000);
      };
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
      } else {
        fallbackCopy(text, done);
      }
    }
    function fallbackCopy(text, done) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); done(); } finally { ta.remove(); }
    }
  </script>
</body>
</html>`;

  fs.writeFileSync(path.join(ROOT, 'output', 'latest.html'), html, 'utf8');
  console.log(`\nConcluído! Pacote salvo em: ${outDayDir}`);
  console.log(`Painel visual: ${path.join(ROOT, 'output', 'latest.html')}`);
}

main();
