import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { IconComponent, IconName } from './icon.component';

@Component({
  selector: 'app-empty-state',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="empty">
      <span class="icon"><app-icon [name]="icon()" [size]="22" /></span>
      <h3>{{ title() }}</h3>
      @if (message()) { <p>{{ message() }}</p> }
      <ng-content />
    </div>
  `,
  styles: `
    .empty { display: grid; justify-items: center; text-align: center; gap: 6px; padding: 48px 24px; }
    .icon { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 50%; background: var(--canvas); color: var(--text-2); margin-bottom: 6px; }
    h3 { font-size: 15px; font-weight: 600; }
    p { color: var(--text-2); font-size: 14px; max-width: 42ch; line-height: 1.5; }
    :host ::ng-deep .btn { margin-top: 10px; }
  `,
})
export class EmptyStateComponent {
  readonly icon = input<IconName>('search');
  readonly title = input.required<string>();
  readonly message = input<string>();
}
