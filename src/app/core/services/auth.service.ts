import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  User, createUserWithEmailAndPassword, onAuthStateChanged, sendEmailVerification, sendPasswordResetEmail, signInWithEmailAndPassword, signOut,
} from 'firebase/auth';
import { firstValueFrom, Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { firebaseAuth, firebaseConfigured } from '../firebase';
import { Admin, ApiErrorBody, Permission } from '../models/api.models';

/** Mensagens em português para os erros do Firebase Authentication. */
const FIREBASE_ERRORS: Record<string, string> = {
  'auth/invalid-credential': 'Email ou palavra-passe incorrectos.',
  'auth/invalid-login-credentials': 'Email ou palavra-passe incorrectos.',
  'auth/wrong-password': 'Email ou palavra-passe incorrectos.',
  'auth/user-not-found': 'Email ou palavra-passe incorrectos.',
  'auth/invalid-email': 'O email não é válido.',
  'auth/user-disabled': 'Esta conta foi desactivada.',
  'auth/too-many-requests': 'Demasiadas tentativas. Aguarde uns minutos ou redefina a palavra-passe.',
  'auth/network-request-failed': 'Sem ligação à internet. Verifique a ligação e tente novamente.',
  'auth/missing-email': 'Indique o email.',
  'auth/email-already-in-use': 'Já existe uma conta com este email. Use "Entrar" ou "Esqueceu-se?" para definir a palavra-passe.',
  'auth/weak-password': 'A palavra-passe deve ter pelo menos 8 caracteres.',
  'auth/operation-not-allowed': 'O login por email e palavra-passe não está activo no Firebase.',
};

export function authErrorMessage(err: unknown, fallback = 'Não foi possível entrar. Tente novamente.'): string {
  const code = (err as { code?: string })?.code;
  if (code && FIREBASE_ERRORS[code]) return FIREBASE_ERRORS[code];
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) return 'Não foi possível contactar o servidor. Tente novamente dentro de momentos.';
    return (err.error as ApiErrorBody)?.error?.message ?? fallback;
  }
  const message = (err as Error)?.message ?? '';
  return message.startsWith('Firebase não configurado') || message.startsWith('Falta confirmar o email') ? message : fallback;
}

/**
 * Sessão dos administradores com o Firebase Authentication.
 * O Firebase guarda a sessão e renova o token sozinho; a API valida-o em cada pedido
 * e confirma que a conta é de um administrador activo do backoffice.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly url = `${environment.apiUrl}/auth`;

  private readonly user = signal<User | null>(null);
  readonly admin = signal<Admin | null>(null);
  readonly isAuthenticated = computed(() => this.user() !== null);
  readonly email = computed(() => this.user()?.email ?? null);

  /** O papel do utilizador permite esta acção? (a API verifica sempre; aqui só se esconde o que não pode fazer) */
  can(permission: Permission): boolean {
    return this.admin()?.permissions?.includes(permission) ?? false;
  }

  /** Garante que o perfil (papel e permissões) está carregado. */
  async ensureProfile(): Promise<Admin | null> {
    if (this.admin()) return this.admin();
    try {
      const { member } = await firstValueFrom(this.loadProfile());
      return member;
    } catch {
      return null;
    }
  }

  /** Resolve quando o Firebase termina de restaurar a sessão guardada (usado pelos guards). */
  readonly ready: Promise<void>;

  constructor() {
    // Limpa o token da autenticação antiga (antes do Firebase), se ainda existir
    try { localStorage.removeItem('bloco.token'); } catch { /* sem acesso ao armazenamento */ }
    if (!firebaseConfigured()) {
      this.ready = Promise.resolve();
      return;
    }
    this.ready = new Promise((resolve) => {
      onAuthStateChanged(firebaseAuth(), (user) => {
        this.user.set(user);
        if (!user) this.admin.set(null);
        resolve();
      });
    });
  }

  /** Token actual para enviar à API (renovado automaticamente pelo Firebase quando expira). */
  async getToken(): Promise<string | null> {
    if (!firebaseConfigured()) return null;
    await this.ready;
    return firebaseAuth().currentUser?.getIdToken() ?? null;
  }

  /**
   * Login: 1) email e palavra-passe no Firebase; 2) a API confirma que é administrador.
   * Se não for, a sessão do Firebase é terminada logo.
   */
  async login(email: string, password: string): Promise<Admin> {
    const credential = await signInWithEmailAndPassword(firebaseAuth(), email.trim(), password);
    this.user.set(credential.user);
    try {
      const { member } = await firstValueFrom(this.http.post<{ member: Admin }>(`${this.url}/session`, {}));
      this.admin.set(member);
      return member;
    } catch (err) {
      // Primeiro login com email por confirmar: envia o email de confirmação do Firebase
      if (err instanceof HttpErrorResponse && err.error?.error?.code === 'EMAIL_NOT_VERIFIED') {
        try {
          await sendEmailVerification(credential.user);
        } catch {
          /* ex.: demasiados pedidos; a mensagem abaixo continua válida */
        }
        await signOut(firebaseAuth());
        throw new Error(
          `Falta confirmar o email ${credential.user.email}. Enviámos uma mensagem com o link de confirmação ` +
            '(veja também o spam). Depois de confirmar, entre novamente.',
        );
      }
      await signOut(firebaseAuth());
      throw err;
    }
  }

  loadProfile(): Observable<{ member: Admin }> {
    return this.http.get<{ member: Admin }>(`${this.url}/me`).pipe(tap(({ member }) => this.admin.set(member)));
  }

  /**
   * Primeiro acesso: cria a conta no Firebase (email e palavra-passe) e envia o email de confirmação.
   * Só dá acesso ao backoffice se um Administrador tiver registado este email em Utilizadores.
   */
  async firstAccess(email: string, password: string): Promise<void> {
    const credential = await createUserWithEmailAndPassword(firebaseAuth(), email.trim(), password);
    try {
      await sendEmailVerification(credential.user);
    } finally {
      await signOut(firebaseAuth());
      this.user.set(null);
    }
  }

  /** Envia o email do Firebase para definir uma nova palavra-passe. */
  async sendPasswordReset(email: string): Promise<void> {
    await sendPasswordResetEmail(firebaseAuth(), email.trim());
  }

  async logout(reason?: 'expired' | 'forbidden') {
    this.admin.set(null);
    if (firebaseConfigured()) await signOut(firebaseAuth());
    this.user.set(null);
    const queryParams = reason === 'expired' ? { sessao: 'expirada' } : reason === 'forbidden' ? { sessao: 'sem-acesso' } : undefined;
    await this.router.navigate(['/login'], queryParams ? { queryParams } : undefined);
  }
}
