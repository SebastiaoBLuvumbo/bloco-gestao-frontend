# BLOCO Gestão — Frontend

Backoffice da Gestão da aplicação (Angular). Páginas: Dashboard, Utilizadores, Empresas, Itinerários,
Compras e comprovativos, Pacotes, Reclamações, Sugestões, Retificações de edifícios, Actividades, Definições.

```bash
npm install
npm start     # http://localhost:4300 (API em http://localhost:3001/api)
```
Configuração em `src/environments/`: `apiUrl` da API da Gestão e o bloco `firebase` (o mesmo
projecto do Levantamento). Na Vercel: projecto novo a partir deste repositório; o `vercel.json`
encaminha todas as rotas para o Angular. Acrescente o domínio em Firebase → Authentication →
Settings → Authorized domains.
