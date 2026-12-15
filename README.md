# BLOCO Gestão — Frontend

Backoffice da Gestão da aplicação (Angular). Páginas: Dashboard, Utilizadores, Empresas, Itinerários,
Compras e comprovativos, Pacotes, Reclamações, Sugestões, Retificações de edifícios, Actividades, Definições.

```bash
npm install
npm start            # http://localhost:4300 com a API local (http://localhost:3001/api)
npm run start:prod   # http://localhost:4300 com a API de produção (dados reais)
```
Ambientes (não é preciso comentar linhas, escolhe-se pelo comando):

| Ficheiro | API | Usado por |
| --- | --- | --- |
| `environment.development.ts` | local | `npm start` / `npm run start:dev` |
| `environment.production.ts` | de produção | `npm run start:prod` |
| `environment.ts` | `/api` (atrás do nginx) | `ng build` do deploy; não mudar |

Configuração em `src/environments/`: `apiUrl` da API da Gestão e o bloco `firebase` (o mesmo
projecto do Levantamento). Na Vercel: projecto novo a partir deste repositório; o `vercel.json`
encaminha todas as rotas para o Angular. Acrescente o domínio em Firebase → Authentication →
Settings → Authorized domains.

## Publicar na VPS (localiza-bo.yugagents.ao)

Na VPS da YugAgents (Docker Swarm + Traefik), com a Cloudflare à frente: stack `localiza_bo_web`, em
**https://localiza-bo.yugagents.ao**. A imagem compila o Angular e serve-o com nginx, que reencaminha
`/api` para a `localiza_bo_api` pela rede interna (`environment.apiUrl` = `/api`, sem CORS).
A API publica-se à parte, com `../localiza_bo_api/deploy.sh`.

```bash
./deploy.sh              # envia o código, constrói a imagem na VPS e faz o deploy
./deploy.sh --check      # só verifica os ficheiros, o apiUrl e o DNS no Mac
./deploy.sh --status     # estado da stack e versões guardadas
./deploy.sh --rollback 20261215-020000
```

Cloudflare (zona `yugagents.ao`): `CNAME localiza-bo → vps.yugagents.ao`, **Proxied**.
Firebase → Authentication → Settings → Authorized domains: acrescentar `localiza-bo.yugagents.ao`.
