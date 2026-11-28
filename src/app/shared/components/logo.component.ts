import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Marca BLOCO: quatro blocos numa grelha, um deles destacado — o destino. */
@Component({
  selector: 'app-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg [attr.width]="size()" [attr.height]="size()" viewBox="0 0 28 28" aria-hidden="true">
      <rect x="2" y="2" width="11" height="11" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/>
      <rect x="15" y="2" width="11" height="11" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/>
      <rect x="2" y="15" width="11" height="11" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/>
      <rect x="15" y="15" width="11" height="11" rx="2.5" fill="var(--accent)"/>
    </svg>
    @if (showWordmark()) { <span class="wordmark">BLOCO</span><span class="product">Gestão</span> }
  `,
  styles: `
    :host { display: inline-flex; align-items: center; gap: 10px; color: var(--text); }
    .wordmark { font-weight: 650; font-size: 17px; letter-spacing: 0.14em; }
    .product { font-size: 12px; font-weight: 600; color: var(--accent-ink); background: var(--accent-soft); padding: 2px 7px; border-radius: 999px; margin-left: -2px; }
  `,
})
export class LogoComponent {
  readonly size = input(26);
  readonly showWordmark = input(true);
}
