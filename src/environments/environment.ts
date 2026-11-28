export const environment = {
  production: true,
  // Endereço público da API da Gestão (ex.: https://bloco-gestao-api.onrender.com/api)
  apiUrl: 'https://bloco-gestao-backend.onrender.com/api',
  /**
   * Firebase Authentication — o MESMO projecto do sistema de Levantamentos.
   * Firebase Console → Definições do projecto → Geral → As suas apps → App Web → Configuração.
   */
  firebase: {
    apiKey: 'AIzaSyCWeZVkdEKZMhIra0xe9tczHZH6fYm1e7Q',
    authDomain: 'centralidade-1d8c2.firebaseapp.com',
    projectId: 'centralidade-1d8c2',
    appId: '1:570023257455:web:4cf8c13b89b9b9815c349a',
  },
};
