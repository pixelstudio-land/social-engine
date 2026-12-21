# Guia Rápido: Conectar Contas do Instagram (Sem Página do Facebook)

O `Social-Engine` usa a API oficial **Instagram API with Instagram Login** (`graph.instagram.com`):
- **Não precisa criar Página do Facebook.**
- Basta cada conta do Instagram ser **Profissional (Criador ou Empresa)** e **Pública**.
- Gera tokens de **60 dias** direto pelo painel da Meta (perfeito para validar rápido sem burocracia).

*(Se no futuro quiser tokens que não expiram via Business Manager, o `publish.mjs` também continua aceitando tokens `EAA...` de Página do Facebook automaticamente.)*

---

## Passo 1 — Criar 1 único app grátis na Meta
1. Acesse `https://developers.facebook.com/apps/` → **Criar app**.
2. Em caso de uso, escolha **Gerenciar mensagens e conteúdo no Instagram** *(ou **Outro → Empresa** e adicione o produto **Instagram**)* e dê o nome `Pixel Social-Engine`.

## Passo 2 — Adicionar suas 3 contas como testadoras
No painel esquerdo do app:
1. Vá em **Funções do app → Funções** (ou **Instagram → API setup with Instagram login → Add account**).
2. Em **Testadores do Instagram (Instagram Testers)**, adicione o `@` de cada conta:
   - `Aposento Alto`
   - `Morada da Paz`
   - `MeuZapWrapped`
3. Em **cada conta do Instagram** (app ou navegador), aceite o convite em:
   - **Configurações → Permissões do site → Apps e sites → Convites de testador → Aceitar**.

## Passo 3 — Gerar o `userId` e o `token` (1 clique por conta!)
1. Volte ao painel do app → **Instagram → API setup with Instagram login**.
2. Na lista das contas que aceitaram o convite, clique em **Generate token**, faça login na conta e permita o acesso.
3. Copie:
   - o **Instagram Account ID** (`userId`)
   - o **Token** (começa com **`IG...`** — o `Social-Engine` detecta sozinho e usa `graph.instagram.com`!).

> **Nunca cole tokens reais em arquivos do código ou no chat!** Eles vão somente no `.env` local ou em **GitHub → Settings → Secrets and variables → Actions**.

## Passo 4 — Colar no GitHub Secrets
Em **Settings → Secrets and variables → Actions** no repo `pixelstudio-land/social-engine`:

### Opção simples (1 conta por marca)
- `IG_APOSENTO_USER_ID` e `IG_APOSENTO_ACCESS_TOKEN`
- `IG_MORADA_USER_ID` e `IG_MORADA_ACCESS_TOKEN`
- `IG_WRAPPED_USER_ID` e `IG_WRAPPED_ACCESS_TOKEN`

### Opção multi-conta ilimitada (2+ contas por marca)
Cadastre um único secret `IG_ACCOUNTS_JSON` em 1 linha:
```json
[{"label":"aposento-1","brand":"aposento-alto","userId":"SEU_ID_1","token":"IG_TOKEN_1","modes":["reel","story"]},{"label":"morada-1","brand":"morada-da-paz","userId":"SEU_ID_2","token":"IG_TOKEN_2","modes":["reel","story"]},{"label":"wrapped-1","brand":"meuzapwrapped","userId":"SEU_ID_3","token":"IG_TOKEN_3","modes":["reel","story"]}]
```

## Passo 5 — Link público para a Meta baixar os arquivos (`PUBLIC_MEDIA_BASE_URL`)
A Meta precisa puxar o `.png`/`.mp4` do dia de uma URL HTTPS pública na hora de postar:
- **Cloudflare R2** (10 GB/mês grátis) — ou um repo público separado servido via **GitHub Pages**.
- Cadastre a URL base (sem barra no final) no secret `PUBLIC_MEDIA_BASE_URL`.
