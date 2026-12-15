/**
 * API LOCAL (gestao-backend a correr neste computador): `npm start`.
 * Para usar a API de produção não edite este ficheiro: corra `npm run start:prod` (environment.production.ts).
 */
export const environment = {
  production: false,
  apiUrl: 'http://localhost:3001/api',
  /** Firebase Authentication — o MESMO projecto do sistema de Levantamentos. */
  firebase: {
    apiKey: 'AIzaSyCWeZVkdEKZMhIra0xe9tczHZH6fYm1e7Q',
    authDomain: 'centralidade-1d8c2.firebaseapp.com',
    projectId: 'centralidade-1d8c2',
    appId: '1:570023257455:web:4cf8c13b89b9b9815c349a',
  },
};
