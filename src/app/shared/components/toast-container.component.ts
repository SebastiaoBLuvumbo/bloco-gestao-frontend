import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from './icon.component';

@Component({
  selector: 'app-toast-container',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="stack" aria-live="polite">
      @for (t of toast.toasts(); track t.id) {
        <div class="toast" [class.error]="t.kind === 'error'" [attr.role]="t.kind === 'error' ? 'alert' : 'status'">
          <span class="dot"><app-icon [name]="t.kind === 'error' ? 'alert' : t.kind === 'info' ? 'bell' : 'check'" [size]="15" [stroke]="2.2" /></span>
          <span class="msg">{{ t.message }}</span>
          <button type="button" class="icon-btn sm" (click)="toast.dismiss(t.id)" aria-label="Fechar notificação">
            <app-icon name="x" [size]="14" />
          </button>
        </div>
      }
    </div>
  `,
  styles: `
    .stack { position: fixed; right: 20px; top: 76px; z-index: 200; display: grid; gap: 8px; width: min(380px, calc(100vw - 40px)); }
    .toast {
      display: flex; align-items: flex-start; gap: 10px; padding: 12px 10px 12px 14px;
      background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius);
      box-shadow: var(--shadow-pop); font-size: 14px; animation: in 180ms ease-out;
    }
    .dot { color: var(--accent); margin-top: 1px; }
    .toast.error .dot { color: var(--danger); }
    .msg { flex: 1; line-height: 1.45; }
    @keyframes in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
    @media (prefers-reduced-motion: reduce) { .toast { animation: none; } }
  `,
})
export class ToastContainerComponent {
  protected readonly toast = inject(ToastService);
}
