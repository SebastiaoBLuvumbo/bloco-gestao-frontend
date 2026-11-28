import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Permission } from '../models/api.models';
import { AuthService } from '../services/auth.service';

/** Páginas administrativas: exige sessão do Firebase (espera que seja restaurada ao abrir a app). */
export const authGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.ready;
  return auth.isAuthenticated() ? true : router.createUrlTree(['/login']);
};

/** Página de login: quem já tem sessão vai directamente para o Dashboard. */
export const guestGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.ready;
  return auth.isAuthenticated() ? router.createUrlTree(['/dashboard']) : true;
};

/** Páginas só para alguns papéis (ex.: Utilizadores e Importar só para o Administrador). */
export const permissionGuard = (permission: Permission): CanActivateFn => async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.ready;
  const profile = await auth.ensureProfile();
  return profile?.permissions.includes(permission) ? true : router.createUrlTree(['/dashboard']);
};
