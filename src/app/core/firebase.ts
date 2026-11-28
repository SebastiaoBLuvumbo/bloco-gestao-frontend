import { FirebaseApp, getApps, initializeApp } from 'firebase/app';
import { Auth, browserLocalPersistence, getAuth, setPersistence } from 'firebase/auth';
import { environment } from '../../environments/environment';

/** true quando a configuração do Firebase foi preenchida em src/environments. */
export const firebaseConfigured = (): boolean =>
  !!(environment.firebase.apiKey && environment.firebase.authDomain && environment.firebase.projectId);

let authInstance: Auth | null = null;

/** Instância única do Firebase Auth (a sessão fica guardada no browser até terminar sessão). */
export function firebaseAuth(): Auth {
  if (authInstance) return authInstance;
  if (!firebaseConfigured()) {
    throw new Error('Firebase não configurado: preencha environment.firebase em src/environments.');
  }
  const app: FirebaseApp = getApps()[0] ?? initializeApp(environment.firebase);
  authInstance = getAuth(app);
  authInstance.languageCode = 'pt';
  void setPersistence(authInstance, browserLocalPersistence);
  return authInstance;
}
