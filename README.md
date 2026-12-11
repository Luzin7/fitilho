# Fitilho

O Fitilho é um app web instalável para acompanhar leituras individuais e participar de clubes de leitura sem spoilers. [Abra o Fitilho](https://fitilho.lvictor-dutra.workers.dev).

## O que dá para fazer

- Organizar uma estante pessoal que funciona offline e sincroniza com a nuvem quando há sessão e conexão.
- Guardar notas e citações e criar um card vertical 9:16 para compartilhar.
- Participar de clubes online com mural protegido pela página alcançada por cada leitor, votação do próximo livro e marcos de leitura.
- Instalar o aplicativo no Android ou no iOS pelo navegador.

## Tecnologia

A interface usa React 19, Vite e TypeScript. A API usa Hono em Cloudflare Workers, com os arquivos estáticos servidos na mesma origem e dados em Cloudflare D1, baseado em SQLite. Há sessões de convidado e suporte a Google OAuth. Na instância pública, o login Google depende da configuração das credenciais e pode estar indisponível.

## Rodar no computador

Com Docker e Docker Compose instalados:

```bash
docker compose up --build
```

Acesse http://localhost:4173. O banco local fica em um volume Docker e as migrations são aplicadas na inicialização.

Para desenvolver sem Docker, instale Node.js 22 e execute em um terminal:

```bash
npm ci
cd worker
npm ci
npx wrangler d1 migrations apply fitilho --config wrangler.local.toml --local
npx wrangler dev --config wrangler.local.toml --local --port 8787 --var APP_BASE_URL:http://localhost:5173
```

Em outro terminal, na raiz, inicie a interface com a API local:

```bash
VITE_API_BASE_URL=http://localhost:8787 VITE_PUBLIC_APP_URL=http://localhost:5173 npm run dev
```

Para autenticação Google local, crie `worker/.dev.vars` a partir de `worker/.dev.vars.example` e configure um cliente OAuth com o endereço de retorno apropriado. Nunca publique esse arquivo. Sessões de navegador exigem que frontend e API usem o mesmo hostname, por exemplo `localhost` em ambos.

## Testes

```bash
npm test
cd worker
npm test
```

## Publicação na Cloudflare

Crie um banco D1 próprio, ajuste `database_id` e `APP_BASE_URL` em `worker/wrangler.toml` e configure a origem e a URL de retorno `/api/auth/google/callback` no Google OAuth. Cadastre `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` com `npx wrangler secret put` dentro de `worker/`. Não reutilize o identificador de banco deste projeto em outra conta.

```bash
VITE_API_BASE_URL=https://SEU-DOMINIO VITE_PUBLIC_APP_URL=https://SEU-DOMINIO VITE_BILLING_ENABLED=false npm run build -- --base=/
cd worker
npx wrangler d1 migrations apply fitilho --remote
npx wrangler deploy
```

Aplique migrations apenas ao banco e à conta pretendidos, depois valide `/api/health` e o login no navegador. A cobrança fica desativada por padrão.

Veja a [arquitetura](./ARCHITECTURE.md) para os fluxos e o modelo de dados.
