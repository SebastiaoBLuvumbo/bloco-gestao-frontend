import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ConfirmService } from '../../core/services/confirm.service';
import { ModalComponent } from './modal.component';

@Component({
  selector: 'app-confirm-dialog',
  imports: [ModalComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (confirm.pending(); as p) {
      <app-modal [title]="p.title" (closed)="confirm.answer(false)">
        <p class="message">{{ p.message }}</p>
        <div modal-footer class="modal-actions">
          <button type="button" class="btn btn-ghost" (click)="confirm.answer(false)">Cancelar</button>
          <button type="button" class="btn" [class.btn-danger]="p.danger" [class.btn-primary]="!p.danger"
                  (click)="confirm.answer(true)">{{ p.confirmLabel }}</button>
        </div>
      </app-modal>
    }
  `,
  styles: `.message { color: var(--text-2); line-height: 1.55; }`,
})
export class ConfirmDialogComponent {
  protected readonly confirm = inject(ConfirmService);
}
