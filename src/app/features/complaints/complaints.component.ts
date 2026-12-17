import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { Complaint, ComplaintCategory, ComplaintStatus, AppUser, Itinerary, Paginated, Purchase } from '../../core/models/api.models';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { ComplaintsService, AppUsersService, ItinerariesService, PurchasesService } from '../../core/services/gestao.service';
import { ToastService } from '../../core/services/toast.service';
import { apiErrorMessage } from '../../core/utils/http.utils';
import { statusQuery } from '../../core/utils/status-query';
import { COMPLAINT_CATEGORY, COMPLAINT_STATUS } from '../../core/utils/labels';
import { EmptyStateComponent } from '../../shared/components/empty-state.component';
import { IconComponent } from '../../shared/components/icon.component';
import { ModalComponent } from '../../shared/components/modal.component';
import { PaginationComponent } from '../../shared/components/pagination.component';
import { SpinnerComponent } from '../../shared/components/spinner.component';

interface Draft { id: string | null; userId: string; category: ComplaintCategory; subject: string; description: string; purchaseId: string; itineraryId: string }

@Component({
  selector: 'app-complaints',
  imports: [DatePipe, RouterLink, IconComponent, EmptyStateComponent, ModalComponent, PaginationComponent, SpinnerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './complaints.component.html',
  styleUrl: './complaints.component.scss',
})
export class ComplaintsComponent implements OnInit {
  private readonly complaints = inject(ComplaintsService);
  private readonly appUsersS = inject(AppUsersService);
  private readonly purchasesS = inject(PurchasesService);
  private readonly itinerariesS = inject(ItinerariesService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly auth = inject(AuthService);
  protected readonly categories = COMPLAINT_CATEGORY;
  protected readonly categoryKeys = Object.keys(COMPLAINT_CATEGORY) as ComplaintCategory[];
  protected readonly statusMeta = COMPLAINT_STATUS;
  protected readonly filters: ('' | ComplaintStatus)[] = ['open', 'in_review', 'resolved', 'dismissed', ''];
  protected readonly filterLabels: Record<string, string> = { open: 'Novas', in_review: 'Em análise', resolved: 'Resolvidas', dismissed: 'Sem fundamento', '': 'Todas' };

  protected readonly result = signal<Paginated<Complaint> | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly page = signal(1);
  protected readonly status = signal<'' | ComplaintStatus>('open');
  /** ?status=<estado> abre a lista já filtrada (ex.: a partir do sino de notificações). */
  readonly statusParam = input<string | undefined>(undefined, { alias: 'status' });
  private readonly statusFromUrl = statusQuery(this.statusParam, this.filters, this.status, (s) => this.setStatus(s));
  protected readonly category = signal<'' | ComplaintCategory>('');
  protected readonly search = signal('');
  private readonly searchInput = new Subject<string>();

  protected readonly viewing = signal<Complaint | null>(null);
  protected readonly response = signal('');
  protected readonly busy = signal(false);

  protected readonly draft = signal<Draft | null>(null);
  protected readonly users = signal<AppUser[]>([]);
  protected readonly userPurchases = signal<Purchase[]>([]);
  protected readonly userItineraries = signal<Itinerary[]>([]);
  protected readonly formError = signal<string | null>(null);

  ngOnInit() {
    const requested = this.statusFromUrl.initial();
    if (requested) this.status.set(requested);
    this.searchInput.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef)).subscribe((t) => {
      this.search.set(t); this.page.set(1); this.load();
    });
    this.load();
  }

  load() {
    this.loading.set(true);
    this.error.set(null);
    this.complaints.list({ page: this.page(), pageSize: 15, status: this.status(), category: this.category(), search: this.search().trim() }).subscribe({
      next: (r) => { this.result.set(r); this.loading.set(false); },
      error: (e) => { this.error.set(apiErrorMessage(e, 'Não foi possível carregar as reclamações.')); this.loading.set(false); },
    });
  }

  setStatus(s: '' | ComplaintStatus) { this.status.set(s); this.page.set(1); this.load(); this.statusFromUrl.release(s); }
  setCategory(c: string) { this.category.set(c as '' | ComplaintCategory); this.page.set(1); this.load(); }
  onSearch(v: string) { this.searchInput.next(v); }
  goTo(p: number) { this.page.set(p); this.load(); }

  open(c: Complaint) { this.response.set(c.response ?? ''); this.viewing.set(c); }

  changeStatus(c: Complaint, status: ComplaintStatus) {
    this.busy.set(true);
    this.complaints.setStatus(c.id, status, this.response().trim() || null).subscribe({
      next: ({ data }) => {
        this.busy.set(false); this.viewing.set(data); this.load();
        this.toast.success(status === 'in_review' ? 'Reclamação em análise.' : status === 'resolved' ? 'Reclamação resolvida; o utilizador vê a resposta na app.' : 'Reclamação fechada sem fundamento.');
      },
      error: (e) => { this.busy.set(false); this.toast.error(apiErrorMessage(e)); },
    });
  }

  async remove(c: Complaint) {
    const ok = await this.confirm.ask({ title: 'Eliminar a reclamação?', message: 'Deixa de aparecer na app do utilizador. Esta acção é permanente.', confirmLabel: 'Eliminar', danger: true });
    if (!ok) return;
    this.complaints.remove(c.id).subscribe({
      next: () => { this.viewing.set(null); this.load(); this.toast.success('Reclamação eliminada.'); },
      error: (e) => this.toast.error(apiErrorMessage(e)),
    });
  }

  // ---------- registar / editar ----------
  openCreate() {
    this.formError.set(null);
    this.draft.set({ id: null, userId: '', category: 'package', subject: '', description: '', purchaseId: '', itineraryId: '' });
    this.appUsersS.list({ page: 1, pageSize: 100 }).subscribe({ next: (r) => this.users.set(r.data), error: () => this.users.set([]) });
    this.userPurchases.set([]); this.userItineraries.set([]);
  }

  openEdit(c: Complaint) {
    this.viewing.set(null);
    this.formError.set(null);
    this.draft.set({ id: c.id, userId: c.userId, category: c.category, subject: c.subject, description: c.description, purchaseId: c.purchaseId ?? '', itineraryId: c.itineraryId ?? '' });
    this.editingUserName.set(c.userName);
    this.loadUserRefs(c.userId);
  }
  protected readonly editingUserName = signal('');

  patch(p: Partial<Draft>) {
    this.draft.update((d) => (d ? { ...d, ...p } : d));
    if (p.userId !== undefined) {
      this.draft.update((d) => (d ? { ...d, purchaseId: '', itineraryId: '' } : d));
      this.loadUserRefs(p.userId);
    }
  }

  private loadUserRefs(userId: string) {
    if (!userId) { this.userPurchases.set([]); this.userItineraries.set([]); return; }
    this.purchasesS.list({ userId, page: 1, pageSize: 20 }).subscribe({ next: (r) => this.userPurchases.set(r.data), error: () => this.userPurchases.set([]) });
    this.itinerariesS.list({ userId, page: 1, pageSize: 20 }).subscribe({ next: (r) => this.userItineraries.set(r.data), error: () => this.userItineraries.set([]) });
  }

  userName(_id: string) { return this.editingUserName(); }

  save() {
    const d = this.draft();
    if (!d) return;
    if (!d.id && !d.userId) return this.formError.set('Escolha o utilizador.');
    if (d.subject.trim().length < 3) return this.formError.set('Escreva o assunto (mínimo 3 caracteres).');
    if (d.description.trim().length < 5) return this.formError.set('Descreva a reclamação (mínimo 5 caracteres).');
    const body = {
      category: d.category, subject: d.subject.trim(), description: d.description.trim(),
      purchaseId: d.category === 'package' && d.purchaseId ? d.purchaseId : null,
      itineraryId: d.category === 'itinerary' && d.itineraryId ? d.itineraryId : null,
    };
    this.busy.set(true);
    (d.id ? this.complaints.update(d.id, body) : this.complaints.create({ ...body, userId: d.userId })).subscribe({
      next: ({ data }) => { this.busy.set(false); this.draft.set(null); this.load(); this.open(data); this.toast.success(d.id ? 'Reclamação actualizada.' : 'Reclamação registada.'); },
      error: (e) => { this.busy.set(false); this.formError.set(apiErrorMessage(e)); },
    });
  }
}
