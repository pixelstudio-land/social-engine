# Pixel Social-Engine (Uso Interno — Custo Zero)

Gerador e publicador diário multi-marca e multi-conta, **100% portátil** (roda igual no Windows e no GitHub Actions na nuvem):
- **Aposento Alto** (versículos, fotos e brasão do Leão em `assets/aposento-alto/`)
- **Morada da Paz** (rodízio justo e determinístico entre as 8 tradições em `assets/morada-da-paz/`, com suporte a diacríticos Yorubá)
- **MeuZapWrapped** (10 hooks virais combinados aos 6 criativos em `assets/meuzapwrapped/`)

> A rotação diária usa o **índice da data em `America/Sao_Paulo`**, então mesmo na nuvem sem banco de dados não há repetição consecutiva (56 dias de ciclo único na Morada da Paz, 10 dias no MeuZapWrapped e todos os versículos no Aposento Alto).

## Uso rápido local (Windows)
```powershell
cd "C:\Projetos\Pixel\Social-Engine"
node src\generate.mjs
start output\latest.html
```
Ou dê dois cliques em **`run-daily.bat`**. Ele gera:
- `story_9x16.png` (1080×1920 — Stories, Reels, TikTok e WhatsApp Status)
- `feed_4x5.png` (1080×1350 — Feed do Instagram)
- `legendas.md` (Instagram, WhatsApp e TikTok com **links UTM** já prontos)
- `output/latest.html` (painel visual com botão **Copiar legenda** em 1 clique)

## Atualizar assets quando mudar os sites ou criativos
Quando editar versículos, tradições, fotos do Aposento Alto / Morada da Paz ou criativos do MeuZapWrapped no PC, rode:
```powershell
npm run sync-assets
```
Isso atualiza a pasta `assets/` com segurança (sem copiar `script.js` inteiro nem arquivos extras).

## Como ligar publicação automática em várias contas
1. Copie `.env.example` para `.env` (nunca commite o `.env`).
2. **Mais rápido e seguro (WhatsApp Status + TikTok sem risco de ban):** crie um bot no `@BotFather` no Telegram (leva 2 min), preencha `TELEGRAM_BOT_TOKEN` e `TELEGRAM_CHAT_ID`. Todo dia às `06:00` chegam os 3 cards + legendas prontas direto no celular.
3. **Instagram automático (várias contas):** conecte cada conta Business via **Meta Graph API** (`IG_APOSENTO_*`, `IG_MORADA_*`, `IG_WRAPPED_*`) + `PUBLIC_MEDIA_BASE_URL` (URL pública onde a Meta puxa os PNGs).
4. **Opcional (Postiz / Make / Zapier / n8n):** preencha `CUSTOM_PUBLISH_WEBHOOK_URL` — o motor envia o `manifest.json` completo todo dia.

## Como agendar todo dia às `06:00` no Windows (sem nuvem)
No Agendador de Tarefas do Windows:
- **Gatilho:** Diariamente às `06:00`
- **Ação:** Iniciar programa → `C:\Projetos\Pixel\Social-Engine\run-daily.bat`
- **Argumentos:** `--publish` (quando o `.env` estiver preenchido)

## Como rodar 100% na nuvem (GitHub Actions — PC desligado)
O workflow `.github/workflows/daily-posts.yml` já está pronto para `09:00 UTC` (`06:00 BRT`) e tem gatilho manual (`workflow_dispatch`).
1. Crie um repositório **privado** no GitHub (ex.: `pixelstudio-land/social-engine`) e faça push deste projeto.
2. Em **Settings → Secrets and variables → Actions**, cadastre os mesmos segredos do `.env.example` (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, e/ou `IG_*` + `PUBLIC_MEDIA_BASE_URL`, `CUSTOM_PUBLISH_WEBHOOK_URL`).
3. Na aba **Actions**, clique em **Social-Engine Daily Posts → Run workflow** para testar na hora. Os PNGs e legendas também ficam salvos como *artifact* por 14 dias.
