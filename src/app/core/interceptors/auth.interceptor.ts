import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../services/auth.service';

/**
 * Anexa o ID token do Firebase aos pedidos à API.
 * 401 (sessão inválida) ou 403 (conta sem acesso) terminam a sessão.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  if (!req.url.startsWith(environment.apiUrl)) return next(req);
  const isSession = req.url.endsWith('/auth/session');

  return from(auth.getToken()).pipe(
    switchMap((token) => next(token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req)),
    catchError((err: HttpErrorResponse) => {
      // No login, o próprio formulário mostra o erro
      if (!isSession) {
        if (err.status === 401) void auth.logout('expired');
        const code = err.error?.error?.code;
        if (err.status === 403 && ['NOT_A_MEMBER', 'NO_ACCESS', 'ADMIN_INACTIVE', 'ACCOUNT_MISMATCH', 'EMAIL_NOT_VERIFIED'].includes(code)) {
          void auth.logout('forbidden');
        }
      }
      return throwError(() => err);
    }),
  );
};
