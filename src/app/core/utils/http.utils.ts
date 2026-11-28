import { HttpErrorResponse, HttpParams } from '@angular/common/http';
import { ApiErrorBody, ListParams } from '../models/api.models';

/** Converte parâmetros de listagem em HttpParams, ignorando valores vazios. */
export function toParams(params: ListParams = {}): HttpParams {
  let httpParams = new HttpParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      httpParams = httpParams.set(key, String(value));
    }
  }
  return httpParams;
}

/** Mensagem legível a partir de um erro HTTP da API. */
export function apiErrorMessage(err: unknown, fallback = 'Ocorreu um erro inesperado.'): string {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) return 'Não foi possível contactar o servidor. Verifique a ligação e se a API está em execução.';
    const body = err.error as ApiErrorBody | null;
    if (body?.error?.message) return body.error.message;
  }
  return fallback;
}

export function apiErrorStatus(err: unknown): number | null {
  return err instanceof HttpErrorResponse ? err.status : null;
}
