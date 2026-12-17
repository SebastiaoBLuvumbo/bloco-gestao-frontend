import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import { Paginated, ReviewStatus, Suggestion } from '../../core/models/api.models';
import { AuthService } from '../../core/services/auth.service';
import { SuggestionsService } from '../../core/services/gestao.service';
import { ToastService } from '../../core/services/toast.service';
import { apiErrorMessage } from '../../core/utils/http.utils';
import { statusQuery } from '../../core/utils/status-query';
import { REVIEW_STATUS } from '../../core/utils/labels';
import { EmptyStateComponent } from '../../shared/components/empty-state.component';
import { IconComponent } from '../../shared/components/icon.component';
import { ModalComponent } from '../../shared/components/modal.component';
import { PaginationComponent } from '../../shared/components/pagination.component';

/** Sugestões de melhoria da aplicação enviadas pelos utilizadores. */
@Component({
  selector: 'app-suggestions',
  imports: [DatePipe, IconComponent, EmptyStateComponent, ModalComponent, PaginationComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="panel">
      <div class="toolbar">
        <div class="segmented" role="group" aria-label="Estado">
          @for (f of filters; track f) { <button type="button" [attr.aria-pressed]="status() === f" (click)="setStatus(f)">{{ f ? labels[f] : 'Todas' }}</button> }
        </div>
        <p class="hint">Os utilizadores enviam sugestões na app. Aprovar significa que a ideia entra nos planos da aplicação.</p>
      </div>
      @if (error()) {
        <app-empty-state icon="alert" title="Não foi possível carregar as sugestões" [message]="error()!"><button type="button" class="btn" (click)="load()">Tentar novamente</button></app-empty-state>
      } @else {
        <ul class="cards" [class.loading]="loading() && result()">
          @for (s of result()?.data ?? []; track s.id) {
            <li class="card">
              <header>
                <span class="ico"><app-icon name="lightbulb" [size]="18" /></span>
                <div><h3>{{ s.title }}</h3><span class="subtle">{{ s.userName }} · {{ s.createdAt | date: 'dd/MM/y HH:mm' }}</span></div>
                <span class="tone" [class]="meta[s.status].tone">{{ meta[s.status].label }}</span>
              </header>
              <p class="desc">{{ s.description }}</p>
              @if (s.response) { <p class="resp"><strong>{{ s.status === 'rejected' ? 'Motivo' : 'Resposta' }}:</strong> {{ s.response }} <span class="subtle">({{ s.reviewedByName }})</span></p> }
              @if (s.status === 'pending' && auth.can('suggestions.review')) {
                <footer>
                  <button type="button" class="btn sm" (click)="decide(s, 'reject')">Rejeitar</button>
                  <button type="button" class="btn btn-primary sm" (click)="decide(s, 'approve')"><app-icon name="check" [size]="15" /> Aprovar</button>
                </footer>
              }
            </li>
          }
        </ul>
        @if (result(); as r) {
          @if (r.meta.total === 0) {
            <app-empty-state [icon]="status() === 'pending' ? 'check' : 'lightbulb'" [title]="status() === 'pending' ? 'Nenhuma sugestão por decidir' : 'Nenhuma sugestão'" message="As ideias dos utilizadores para melhorar a aplicação aparecem aqui." />
          } @else { <app-pagination [meta]="r.meta" (pageChange)="goTo($event)" /> }
        }
      }
    </section>

    @if (deciding(); as d) {
      <app-modal [title]="d.action === 'approve' ? 'Aprovar sugestão' : 'Rejeitar sugestão'" [subtitle]="d.item.title" (closed)="deciding.set(null)">
        <div class="field">
          <label for="s-text">{{ d.action === 'approve' ? 'Resposta ao utilizador (opcional)' : 'Motivo (o utilizador vê-o na app)' }}</label>
          <textarea id="s-text" class="textarea" rows="3" maxlength="1000" [value]="text()" (input)="text.set($any($event.target).value)"
                    [placeholder]="d.action === 'approve' ? 'Ex.: obrigado, vamos incluir numa próxima versão' : 'Ex.: já existe uma funcionalidade parecida'"></textarea>
        </div>
        <div modal-footer class="modal-actions">
          <button type="button" class="btn btn-ghost" (click)="deciding.set(null)">Cancelar</button>
          @if (d.action === 'approve') { <button type="button" class="btn btn-primary" (click)="confirm()" [disabled]="busy()">Aprovar</button> }
          @else { <button type="button" class="btn btn-danger" (click)="confirm()" [disabled]="busy() || text().trim().length < 3">Rejeitar</button> }
        </div>
      </app-modal>
    }
  `,
  styles: `
    .toolbar .hint { margin: 0; font-size: 13px; }
    .cards { list-style: none; margin: 0; padding: 16px 20px; display: grid; gap: 12px; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); }
    .cards.loading { opacity: .6; }
    .card { border: 1px solid var(--border); border-radius: var(--radius); padding: 14px 16px; display: grid; gap: 8px; align-content: start;
      header { display: grid; grid-template-columns: auto 1fr auto; gap: 10px; align-items: start; }
      .ico { display: grid; place-items: center; width: 32px; height: 32px; border-radius: 8px; background: var(--warn-soft); color: var(--warn-ink); }
      h3 { font-size: 14.5px; font-weight: 600; } .subtle { font-size: 12px; }
      .desc { font-size: 13.5px; color: var(--text-2); line-height: 1.5; white-space: pre-line; }
      .resp { font-size: 13px; padding: 8px 10px; background: var(--canvas); border-radius: var(--radius-sm); }
      footer { display: flex; justify-content: flex-end; gap: 8px; } }
    .btn.sm { height: 32px; padding: 0 12px; font-size: 13px; }
  `,
})
export class SuggestionsComponent implements OnInit {
  private readonly suggestions = inject(SuggestionsService);
  private readonly toast = inject(ToastService);
  protected readonly auth = inject(AuthService);
  protected readonly meta = REVIEW_STATUS;
  protected readonly labels: Record<ReviewStatus, string> = { pending: 'Pendentes', approved: 'Aprovadas', rejected: 'Rejeitadas' };
  protected readonly filters: ('' | ReviewStatus)[] = ['pending', 'approved', 'rejected', ''];

  protected readonly result = signal<Paginated<Suggestion> | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly page = signal(1);
  protected readonly status = signal<'' | ReviewStatus>('pending');
  /** ?status=<estado> abre a lista já filtrada (ex.: a partir do sino de notificações). */
  readonly statusParam = input<string | undefined>(undefined, { alias: 'status' });
  private readonly statusFromUrl = statusQuery(this.statusParam, this.filters, this.status, (s) => this.setStatus(s));
  protected readonly deciding = signal<{ item: Suggestion; action: 'approve' | 'reject' } | null>(null);
  protected readonly text = signal('');
  protected readonly busy = signal(false);

  ngOnInit() {
    const requested = this.statusFromUrl.initial();
    if (requested) this.status.set(requested);
    this.load();
  }

  load() {
    this.loading.set(true);
    this.suggestions.list({ page: this.page(), pageSize: 20, status: this.status() }).subscribe({
      next: (r) => { this.result.set(r); this.loading.set(false); this.error.set(null); },
      error: (e) => { this.error.set(apiErrorMessage(e, 'Não foi possível carregar as sugestões.')); this.loading.set(false); },
    });
  }

  setStatus(s: '' | ReviewStatus) { this.status.set(s); this.page.set(1); this.load(); this.statusFromUrl.release(s); }
  goTo(p: number) { this.page.set(p); this.load(); }
  decide(item: Suggestion, action: 'approve' | 'reject') { this.text.set(''); this.deciding.set({ item, action }); }

  confirm() {
    const d = this.deciding();
    if (!d) return;
    this.busy.set(true);
    const req = d.action === 'approve' ? this.suggestions.approve(d.item.id, this.text().trim() || null) : this.suggestions.reject(d.item.id, this.text().trim());
    req.subscribe({
      next: () => { this.busy.set(false); this.deciding.set(null); this.load(); this.toast.success(d.action === 'approve' ? 'Sugestão aprovada.' : 'Sugestão rejeitada.'); },
      error: (e) => { this.busy.set(false); this.toast.error(apiErrorMessage(e)); },
    });
  }
}
