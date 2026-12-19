# Pixel Social-Engine (Uso Interno — Custo Zero)

Gerador e publicador diário multi-marca e multi-conta, **100% portátil** (roda igual no Windows e no GitHub Actions na nuvem):
- **Aposento Alto** (versículos, fotos, brasão do Leão e trilha ambiente suave de 7,5s em `assets/aposento-alto/`)
- **Morada da Paz** (rodízio justo e determinístico entre as 8 tradições em `assets/morada-da-paz/`, com suporte a diacríticos Yorubá)
- **MeuZapWrapped** (10 hooks virais combinados aos 6 criativos em `assets/meuzapwrapped/`)

> A rotação diária usa o **índice da data em `America/Sao_Paulo`**, então mesmo na nuvem sem banco de dados não há repetição consecutiva (56 dias únicos na Morada da Paz, 10 no MeuZapWrapped e 93 no Aposento Alto).

## O que é gerado todo dia por marca
- `story_9x16.png` (`1080×1920` — Stories)
- `feed_4x5.png` (`1080×1350` — Feed Instagram)
- `reel_9x16.mp4` (`1080×1920`, H.264 + AAC, zoom suave sem tremor — **Reels, TikTok e YouTube Shorts**)
- `legendas.md` (Instagram, WhatsApp e TikTok com **links UTM**)
- `output/latest.html` (painel visual com preview das imagens, player dos vídeos e botão **Copiar legenda** em 1 clique)

## Uso rápido local (Windows)
```powershell
cd "C:\Projetos\Pixel\Social-Engine"
node src\generate.mjs
start output\latest.html
```
Ou dê dois cliques em **`run-daily.bat`**. Para atualizar fotos/textos/áudio quando editar os sites no PC:
```powershell
npm run sync-assets
```

## Postagem automática multi-conta (Instagram Reels / Feed / Stories)
Veja o passo a passo completo e simples em **[CONFIGURAR_INSTAGRAM_MULTI_CONTA.md](CONFIGURAR_INSTAGRAM_MULTI_CONTA.md)**.
- Suporta **1 conta por marca** (`IG_APOSENTO_*`, `IG_MORADA_*`, `IG_WRAPPED_*`) ou **contas ilimitadas** via `IG_ACCOUNTS_JSON`.
- Padrão `IG_MODES=reel,story` (evita duplicar o mesmo card no Feed).
- `TELEGRAM_BOT_TOKEN` / `TELEGRAM_CHAT_ID` e `CUSTOM_PUBLISH_WEBHOOK_URL` continuam disponíveis como **opcionais**.

## Rodando todo dia às `06:00` (BRT) na nuvem
O workflow `.github/workflows/daily-posts.yml` já instala `ffmpeg`, `Pillow` e fontes no Ubuntu, gera PNG + MP4 todo dia às `09:00 UTC` (`06:00 BRT`), publica nas contas configuradas nos *Secrets* e salva tudo como *artifact* por 14 dias.
