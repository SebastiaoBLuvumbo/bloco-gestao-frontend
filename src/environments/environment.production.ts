/**
 * API de PRODUÇÃO (publicada), usada a partir do computador: `npm run start:prod`.
 * Atenção: tudo o que fizer aqui mexe nos dados reais.
 * (O site publicado não usa este ficheiro: usa o environment.ts, com apiUrl '/api' atrás do nginx.)
 */
export const environment = {
  production: false,
  apiUrl: 'https://localiza-bo-api.yugagents.ao/api',
  /** Firebase Authentication — o MESMO projecto do sistema de Levantamentos. */
  firebase: {
    apiKey: 'AIzaSyCWeZVkdEKZMhIra0xe9tczHZH6fYm1e7Q',
    authDomain: 'centralidade-1d8c2.firebaseapp.com',
    projectId: 'centralidade-1d8c2',
    appId: '1:570023257455:web:4cf8c13b89b9b9815c349a',
  },
};
