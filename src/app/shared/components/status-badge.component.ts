import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Status } from '../../core/models/api.models';

@Component({
  selector: 'app-status-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="badge" [class.off]="status() === 'inactive'">{{ status() === 'active' ? 'Activo' : 'Inactivo' }}</span>`,
  styles: `
    .badge {
      display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; font-weight: 550;
      padding: 3px 9px 3px 8px; border-radius: 999px; background: var(--accent-soft); color: var(--accent-ink);
      white-space: nowrap;
    }
    .badge::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
    .badge.off { background: var(--canvas); color: var(--text-2); box-shadow: inset 0 0 0 1px var(--border); }
  `,
})
export class StatusBadgeComponent {
  readonly status = input.required<Status>();
}
