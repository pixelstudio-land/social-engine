# Pixel Social-Engine (Uso Interno — Custo Zero)

Gerador e publicador diário multi-marca e multi-conta para:
- **Aposento Alto** (lê versículos reais direto de `Aposento Alto/script.js` + fotos + brasão do Leão)
- **Morada da Paz** (rodízio justo diário entre as 8 tradições, lendo textos, termos, cores e fotos icônicas direto de `Aposento Alto/morada/`)
- **MeuZapWrapped** (10 hooks virais de fim de ano combinados aos criativos reais em `Criativos_MeuZapWrapped/`)

## Uso rápido local (Windows)
```powershell
cd "C:\Projetos\Pixel\Social-Engine"
node src\generate.mjs
start output\latest.html
```
Ou dê dois cliques em **`run-daily.bat`**. Ele gera:
- `story_9x16.png` (1080×1920 — Stories, Reels, TikTok e WhatsApp Status)
- `feed_4x5.png` (1080×1350 — Feed do Instagram)
- `legendas.md` (Instagram, WhatsApp e TikTok com **links UTM** já prontos!)
- `output/latest.html` (painel visual com botão **Copiar legenda** em 1 clique!)

## Como ligar publicação automática em várias contas
1. Copie `.env.example` para `.env`.
2. **Mais rápido e seguro (WhatsApp Status + TikTok sem risco de ban):** crie um bot no `@BotFather` no Telegram (leva 2 min), coloque `TELEGRAM_BOT_TOKEN` e `TELEGRAM_CHAT_ID`. Todo dia às 06:00 chegam os 3 cards + legendas prontas direto no seu celular!
3. **Instagram automático (várias contas):** conecte cada conta Business via **Meta Graph API** (`IG_APOSENTO_*`, `IG_MORADA_*`, `IG_WRAPPED_*`) + `PUBLIC_MEDIA_BASE_URL` (onde as imagens PNG estão hospedadas publicamente para a Meta puxar).
4. **Opcional (Postiz / Make / Zapier / n8n):** preencha `CUSTOM_PUBLISH_WEBHOOK_URL` — o motor envia o `manifest.json` completo todo dia para qualquer ferramenta!

## Como agendar todo dia às 06:00 no Windows (sem nuvem)
No Agendador de Tarefas do Windows:
- **Gatilho:** Diariamente às `06:00`
- **Ação:** Iniciar programa → `C:\Projetos\Pixel\Social-Engine\run-daily.bat`
- **Argumentos:** `--publish` (quando o `.env` estiver preenchido!)

## Como rodar na nuvem (GitHub Actions)
O workflow `.github/workflows/daily-posts.yml` já está pronto (`09:00 UTC` = `06:00 BRT`). Basta ajustar os caminhos das fontes/imagens para estarem acessíveis no repositório e preencher os *Secrets* no GitHub.
