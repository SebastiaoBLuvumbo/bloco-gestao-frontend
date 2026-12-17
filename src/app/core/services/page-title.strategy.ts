import { Injectable, effect, inject, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';

/**
 * Título do separador: o da página (definido nas rotas) com o número de pedidos por decidir
 * à frente, ex.: "(3) Compras · BLOCO Gestão".
 */
@Injectable({ providedIn: 'root' })
export class PageTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly page = signal(this.title.getTitle());
  /** Número a mostrar entre parênteses (0 = sem número). */
  readonly badge = signal(0);

  constructor() {
    super();
    effect(() => {
      const n = this.badge();
      this.title.setTitle(n > 0 ? `(${n > 99 ? '99+' : n}) ${this.page()}` : this.page());
    });
  }

  override updateTitle(snapshot: RouterStateSnapshot) {
    const title = this.buildTitle(snapshot);
    if (title !== undefined) this.page.set(title);
  }
}
