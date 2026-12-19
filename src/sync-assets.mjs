import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const APOSENTO_DIR = process.env.SYNC_APOSENTO_DIR || 'C:/Projetos/Pixel/Landing Pages/Aposento Alto';
const WRAPPED_DIR = process.env.SYNC_WRAPPED_DIR || 'C:/Users/Ashley 002/Downloads/Criativos_MeuZapWrapped';

const APOSENTO_PHOTOS = [
  'hero_sunrise_mountains.jpg',
  'nature_path_light.jpg',
  'devotional_bible_morning.jpg',
  'person_gratitude_nature.jpg',
];

const WRAPPED_CREATIVES = [
  '1_capa_curiosidade.png',
  '2_spoiler_borrado.png',
  '3_card_exemplo_coral.png',
  '4_card_exemplo_menta.png',
  'bonus_card_puro_coral.png',
  'bonus_card_puro_menta.png',
];

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function copyChecked(src, dest) {
  if (!fs.existsSync(src)) {
    throw new Error(`Arquivo de origem não encontrado: ${src}`);
  }
  ensureDir(path.dirname(dest));
  fs.copyFileSync(src, dest);
  const kb = (fs.statSync(dest).size / 1024).toFixed(1);
  console.log(`  OK  ${path.relative(ROOT, dest)} (${kb} KB)`);
}

function main() {
  console.log('Sincronizando assets locais para Social-Engine/assets/...\n');

  // 1. Aposento Alto (extrai apenas o array VERSICULOS + logo + 4 fotos)
  const scriptPath = path.join(APOSENTO_DIR, 'script.js');
  if (!fs.existsSync(scriptPath)) {
    throw new Error(`script.js não encontrado em: ${scriptPath}`);
  }
  const scriptSrc = fs.readFileSync(scriptPath, 'utf8');
  const match = scriptSrc.match(/const\s+VERSICULOS\s*=\s*(\[[\s\S]*?\r?\n\]);/);
  if (!match) throw new Error('Não encontrei const VERSICULOS em script.js');
  const verses = vm.runInNewContext(match[1]);
  if (!Array.isArray(verses) || verses.length === 0) {
    throw new Error('VERSICULOS extraído está vazio.');
  }
  const apVersesOut = path.join(ROOT, 'assets', 'aposento-alto', 'versiculos.json');
  ensureDir(path.dirname(apVersesOut));
  fs.writeFileSync(apVersesOut, JSON.stringify(verses, null, 2), 'utf8');
  console.log(`  OK  assets/aposento-alto/versiculos.json (${verses.length} versículos)`);

  copyChecked(
    path.join(APOSENTO_DIR, 'images', 'logo_leao_header.png'),
    path.join(ROOT, 'assets', 'aposento-alto', 'logo_leao_header.png'),
  );
  for (const photo of APOSENTO_PHOTOS) {
    copyChecked(
      path.join(APOSENTO_DIR, 'images', photo),
      path.join(ROOT, 'assets', 'aposento-alto', 'photos', photo),
    );
  }

  // 2. Morada da Paz (extrai as 8 tradições não-redirect + 8 imagens principais)
  const tradPath = path.join(APOSENTO_DIR, 'morada', 'traditions.js');
  if (!fs.existsSync(tradPath)) {
    throw new Error(`traditions.js não encontrado em: ${tradPath}`);
  }
  const win = {};
  vm.runInNewContext(fs.readFileSync(tradPath, 'utf8'), { window: win });
  const traditions = (win.MORADA_TRADITIONS || [])
    .filter((t) => !t.redirectUrl)
    .map((t) => ({
      id: t.id,
      name: t.name,
      cardTag: t.cardTag,
      greeting: t.greeting,
      theme: t.theme,
      teachings: t.teachings,
    }));
  if (traditions.length === 0) {
    throw new Error('Nenhuma tradição encontrada em traditions.js');
  }
  const mpTradOut = path.join(ROOT, 'assets', 'morada-da-paz', 'traditions.json');
  ensureDir(path.dirname(mpTradOut));
  fs.writeFileSync(mpTradOut, JSON.stringify(traditions, null, 2), 'utf8');
  console.log(`  OK  assets/morada-da-paz/traditions.json (${traditions.length} tradições)`);

  for (const t of traditions) {
    copyChecked(
      path.join(APOSENTO_DIR, 'morada', 'images', `${t.id}.jpg`),
      path.join(ROOT, 'assets', 'morada-da-paz', 'images', `${t.id}.jpg`),
    );
  }

  // 3. MeuZapWrapped (6 criativos usados nos hooks)
  for (const file of WRAPPED_CREATIVES) {
    copyChecked(
      path.join(WRAPPED_DIR, file),
      path.join(ROOT, 'assets', 'meuzapwrapped', 'creatives', file),
    );
  }

  // 4. Clipe instrumental opcional de 7,5s para Reels do Aposento Alto (via ffmpeg)
  const ambientSrc = path.join(APOSENTO_DIR, 'audio', 'graca_e_descanso.mp3');
  const ambientOut = path.join(ROOT, 'assets', 'aposento-alto', 'ambient.mp3');
  if (fs.existsSync(ambientSrc)) {
    try {
      const pyBin = process.platform === 'win32' ? 'python' : 'python3';
      execFileSync(pyBin, [
        '-c',
        'import shutil, subprocess, sys; '
        + 'ff = shutil.which("ffmpeg") or __import__("imageio_ffmpeg").get_ffmpeg_exe(); '
        + 'subprocess.check_call([ff,"-y","-hide_banner","-loglevel","error","-ss","25","-t","7.5","-i",sys.argv[1],"-vn","-map_metadata","-1","-af","afade=t=in:st=0:d=0.8,afade=t=out:st=6.1:d=1.4","-b:a","128k","-ar","44100","-ac","2",sys.argv[2]])',
        ambientSrc,
        ambientOut,
      ], { stdio: 'inherit' });
      console.log(`  OK  assets/aposento-alto/ambient.mp3 (${(fs.statSync(ambientOut).size / 1024).toFixed(1)} KB)`);
    } catch {
      console.log('  INFO ambient.mp3 não atualizado (ffmpeg indisponível neste ambiente).');
    }
  }

  console.log('\nAssets sincronizados! Agora o Social-Engine é 100% portátil (local + GitHub Actions).');
}

main();
