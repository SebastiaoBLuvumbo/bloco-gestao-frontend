import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { PageMeta } from '../../core/models/api.models';
import { IconComponent } from './icon.component';

@Component({
  selector: 'app-pagination',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav class="pagination" aria-label="Paginação">
      <span class="range">{{ range() }}</span>
      @if (meta().totalPages > 1) {
        <div class="pages">
          <button type="button" class="icon-btn" [disabled]="meta().page <= 1" (click)="go(meta().page - 1)" aria-label="Página anterior">
            <app-icon name="chevronLeft" [size]="16" />
          </button>
          @for (p of pages(); track $index) {
            @if (p === null) { <span class="gap">…</span> }
            @else {
              <button type="button" class="page" [class.current]="p === meta().page"
                      [attr.aria-current]="p === meta().page ? 'page' : null" (click)="go(p)">{{ p }}</button>
            }
          }
          <button type="button" class="icon-btn" [disabled]="meta().page >= meta().totalPages" (click)="go(meta().page + 1)" aria-label="Página seguinte">
            <app-icon name="chevronRight" [size]="16" />
          </button>
        </div>
      }
    </nav>
  `,
  styles: `
    .pagination { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 16px; border-top: 1px solid var(--border); flex-wrap: wrap; }
    .range { font-size: 13px; color: var(--text-2); font-variant-numeric: tabular-nums; }
    .pages { display: flex; align-items: center; gap: 2px; }
    .page {
      min-width: 32px; height: 32px; padding: 0 8px; border-radius: var(--radius-sm); border: 0; background: none;
      font: inherit; font-size: 13px; color: var(--text-2); cursor: pointer; font-variant-numeric: tabular-nums;
    }
    .page:hover { background: var(--canvas); color: var(--text); }
    .page.current { background: var(--accent-soft); color: var(--accent-ink); font-weight: 600; }
    .gap { padding: 0 4px; color: var(--text-3); }
  `,
})
export class PaginationComponent {
  readonly meta = input.required<PageMeta>();
  readonly pageChange = output<number>();

  protected readonly range = computed(() => {
    const { page, pageSize, total } = this.meta();
    if (total === 0) return 'Sem resultados';
    const from = (page - 1) * pageSize + 1;
    const to = Math.min(page * pageSize, total);
    return `A mostrar ${from}–${to} de ${total}`;
  });

  protected readonly pages = computed<(number | null)[]>(() => {
    const { page, totalPages } = this.meta();
    if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
    const set = new Set([1, totalPages, page - 1, page, page + 1].filter((p) => p >= 1 && p <= totalPages));
    const sorted = [...set].sort((a, b) => a - b);
    const out: (number | null)[] = [];
    sorted.forEach((p, i) => {
      if (i > 0 && p - sorted[i - 1] > 1) out.push(null);
      out.push(p);
    });
    return out;
  });

  protected go(page: number) {
    if (page !== this.meta().page) this.pageChange.emit(page);
  }
}
