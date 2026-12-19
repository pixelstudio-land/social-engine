# Guia Rápido: Conectar Várias Contas do Instagram (Custo Zero)

O `Social-Engine` já gera **todos os dias**:
- `story_9x16.png` (1080×1920 — Stories)
- `feed_4x5.png` (1080×1350 — Feed)
- `reel_9x16.mp4` (1080×1920, vídeo 6,5–7s com zoom suave — **Reels, TikTok e YouTube Shorts**)

Você pode conectar **1 ou quantas contas de Instagram quiser** usando a API oficial da Meta — sem pagar mensalidade de SaaS e sem risco de bloqueio.

---

## Passo 1 — Preparar cada conta do Instagram (1 vez por conta)
1. No app do Instagram, vá em **Configurações → Tipo de conta e ferramentas → Mudar para conta profissional** (escolha **Criador de conteúdo** ou **Empresa**).
2. Vincule cada conta do Instagram a uma **Página do Facebook** sua (pode ser 1 Página simples para cada marca/conta).

## Passo 2 — Criar 1 único app grátis na Meta
1. Acesse `https://developers.facebook.com/apps/` → **Criar app**.
2. Escolha **Outro → Empresa (Business)** e dê o nome `Pixel Social-Engine`.
3. Em **Adicionar produtos**, ative **Instagram Graph API** (ou **Facebook Login for Business**).

## Passo 3 — Pegar `userId` e `token` de cada conta
1. No **Graph API Explorer** (`https://developers.facebook.com/tools/explorer/`):
   - Selecione o app `Pixel Social-Engine`.
   - Marque as permissões: `instagram_basic`, `instagram_content_publish`, `pages_show_list`, `pages_read_engagement`.
   - Clique em **Generate Access Token** e autorize as Páginas/contas de Instagram que você quer automatizar.
2. Troque o token curto por um **token de longa duração** (60 dias, ou token de **System User** no Business Manager que não expira).
3. Consulte no Graph API Explorer:
   - `GET /me/accounts?fields=name,instagram_business_account`
   - Copie o `id` dentro de `instagram_business_account` — esse é o **`userId`** daquela conta.

> **Nunca coloque tokens reais dentro de arquivos do código!** Eles entram somente no `.env` local (ignorado pelo Git) ou em **GitHub → Settings → Secrets and variables → Actions**.

## Passo 4 — Colar 1 ou várias contas no GitHub Secrets
Você tem duas opções:

### Opção simples (1 conta por marca)
Cadastre os secrets separados:
- `IG_APOSENTO_USER_ID` e `IG_APOSENTO_ACCESS_TOKEN`
- `IG_MORADA_USER_ID` e `IG_MORADA_ACCESS_TOKEN`
- `IG_WRAPPED_USER_ID` e `IG_WRAPPED_ACCESS_TOKEN`

### Opção multi-conta ilimitada (recomendada para várias contas!)
Cadastre **um único secret** chamado `IG_ACCOUNTS_JSON` com todas as contas (1 linha):
```json
[{"label":"aposento-principal","brand":"aposento-alto","userId":"SEU_ID_1","token":"SEU_TOKEN_1","modes":["reel","story"]},{"label":"aposento-versiculos","brand":"aposento-alto","userId":"SEU_ID_2","token":"SEU_TOKEN_2","modes":["reel"]},{"label":"morada-principal","brand":"morada-da-paz","userId":"SEU_ID_3","token":"SEU_TOKEN_3","modes":["reel","story"]},{"label":"wrapped-principal","brand":"meuzapwrapped","userId":"SEU_ID_4","token":"SEU_TOKEN_4","modes":["reel","story"]}]
```
- `brand` aceita: `"aposento-alto"`, `"morada-da-paz"`, `"meuzapwrapped"`.
- `modes` aceita qualquer combinação de `"reel"`, `"feed"`, `"story"`. (O padrão `["reel","story"]` evita postar a mesma frase duas vezes no Feed.)

## Passo 5 — `PUBLIC_MEDIA_BASE_URL` (obrigatório para a Meta puxar a mídia)
Os servidores da Meta precisam de um link HTTPS público onde o `.png` e o `.mp4` do dia possam ser lidos durante a publicação. Duas opções grátis:
- **Cloudflare R2** (10 GB/mês grátis, URL pública direta) — ideal para vídeos MP4.
- Ou um repositório público separado só de mídia (`social-media`) servido via **GitHub Pages** (`https://seu-user.github.io/social-media`).

Cadastre essa URL base em `PUBLIC_MEDIA_BASE_URL` (sem barra no final).

## Sobre TikTok e YouTube Shorts
Os vídeos `reel_9x16.mp4` já saem prontos no formato **1080×1920 H.264 + AAC** exigido pelos dois!
- **TikTok:** para postar público 100% automático pela API oficial, é preciso enviar seu app em `developers.tiktok.com` para auditoria (sem auditoria, a API publica apenas como privado/rascunho). Enquanto não aprova, baixe o `reel_9x16.mp4` nos *Artifacts* do GitHub Actions (ou ative o bot do Telegram opcional se quiser receber no celular).
- **YouTube Shorts:** mesmo arquivo `reel_9x16.mp4`, aceita upload direto via Studio ou YouTube Data API v3.
