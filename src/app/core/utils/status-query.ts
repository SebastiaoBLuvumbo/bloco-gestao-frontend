import { Signal, effect, inject, untracked } from '@angular/core';
import { Router } from '@angular/router';

/**
 * Filtro de estado pedido no endereço (?status=…), usado pelo sino de notificações para abrir
 * uma lista já filtrada pelos pedidos pendentes. Chamar na criação do componente.
 *
 * - `initial()`: estado pedido no endereço, para aplicar antes do primeiro carregamento;
 * - com a página já aberta, um novo ?status= chama `apply` (ex.: escolher o item no sino estando na lista);
 * - `release(escolhido)`: quando o utilizador escolhe outro filtro, retira ?status= do endereço,
 *   para que voltar a escolher o item no sino volte a filtrar a lista.
 */
export function statusQuery<S extends string>(
  param: Signal<string | undefined>,
  allowed: readonly (S | '')[],
  current: Signal<S | ''>,
  apply: (status: S) => void,
) {
  const router = inject(Router);
  const valid = (value: string | undefined): value is S => !!value && (allowed as readonly string[]).includes(value);
  let first = true;
  effect(() => {
    const value = param();
    // O valor inicial é tratado por initial(); aqui só as mudanças com a página aberta
    if (first) {
      first = false;
      return;
    }
    untracked(() => {
      if (valid(value) && value !== current()) apply(value);
    });
  });
  return {
    initial(): S | null {
      const value = untracked(param);
      return valid(value) ? value : null;
    },
    release(chosen: S | '') {
      const value = untracked(param);
      if (value && value !== chosen) void router.navigate([], { queryParams: { status: null }, queryParamsHandling: 'merge', replaceUrl: true });
    },
  };
}
