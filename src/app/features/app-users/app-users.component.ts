import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { AppUser, AppUserKind, Bond, BondStatus, Company, CreditTransaction, Itinerary, Paginated, Purchase, Regularity, Status } from '../../core/models/api.models';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { NotificationsService } from '../../core/services/notifications.service';
import { AppUsersService, CompaniesService, ItinerariesService, PurchasesService } from '../../core/services/gestao.service';
import { ToastService } from '../../core/services/toast.service';
import { apiErrorMessage } from '../../core/utils/http.utils';
import { BOND_LABELS, BOND_STATUS, CREDIT_REASON, ITINERARY_STATUS, KIND_LABELS, PURCHASE_STATUS, REGULARITY_LABELS, PERIOD_LABELS, formatKz, planActive } from '../../core/utils/labels';
import { EmptyStateComponent } from '../../shared/components/empty-state.component';
import { fieldError, initials, markAllTouched } from '../../shared/components/form-utils';
import { IconComponent } from '../../shared/components/icon.component';
import { ModalComponent } from '../../shared/components/modal.component';
import { PaginationComponent } from '../../shared/components/pagination.component';
import { SpinnerComponent } from '../../shared/components/spinner.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge.component';
import { TimeAgoPipe } from '../../shared/components/time-ago.pipe';

@Component({
  selector: 'app-app-users',
  imports: [DatePipe, ReactiveFormsModule, RouterLink, IconComponent, EmptyStateComponent, ModalComponent, PaginationComponent, SpinnerComponent, StatusBadgeComponent, TimeAgoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app-users.component.html',
  styleUrl: './app-users.component.scss',
})
export class AppUsersComponent implements OnInit {
  private readonly users = inject(AppUsersService);
  private readonly purchasesS = inject(PurchasesService);
  private readonly itinerariesS = inject(ItinerariesService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly notifications = inject(NotificationsService);
  protected readonly auth = inject(AuthService);
  protected readonly initials = initials;
  protected readonly fieldError = fieldError;
  protected readonly creditReason = CREDIT_REASON;
  protected readonly purchaseStatus = PURCHASE_STATUS;
  protected readonly itineraryStatus = ITINERARY_STATUS;
  protected readonly formatKz = formatKz;
  protected readonly periodLabels = PERIOD_LABELS;
  protected readonly planActive = planActive;
  protected readonly kindLabels = KIND_LABELS;
  protected readonly bondLabels = BOND_LABELS;
  protected readonly regularityLabels = REGULARITY_LABELS;
  protected readonly bondStatusMeta = BOND_STATUS;
  protected readonly kinds = Object.keys(KIND_LABELS) as AppUserKind[];
  protected readonly regularities = Object.keys(REGULARITY_LABELS) as Regularity[];
  protected readonly bondStatuses = Object.keys(BOND_STATUS) as BondStatus[];
  private readonly companiesS = inject(CompaniesService);
  protected readonly companies = signal<Company[]>([]);
  protected readonly kind = signal<'' | AppUserKind>('');
  protected readonly bond = signal<'' | Bond>('');
  protected readonly bondStatus = signal<'' | BondStatus>('');

  protected readonly result = signal<Paginated<AppUser> | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly page = signal(1);
  protected readonly search = signal('');
  protected readonly status = signal<'' | Status>('');
  private readonly searchInput = new Subject<string>();
  /** Contas criadas na app depois desta data são "novas" (o membro ainda não as tinha visto). */
  private readonly newSince = signal<number | null>(null);

  protected readonly editing = signal<AppUser | null | undefined>(undefined);
  protected readonly saving = signal(false);
  protected readonly formError = signal<string | null>(null);
  protected readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    email: ['', [Validators.email, Validators.maxLength(160)]],
    phone: ['', [Validators.required, Validators.pattern(/^[+0-9 ()-]{7,30}$/)]],
    kind: ['driver' as AppUserKind],
    regularity: ['occasional' as Regularity],
    vehiclePlate: ['', [Validators.maxLength(20)]],
    bond: ['individual' as Bond],
    companyId: [''],
    bondStatus: ['pending' as BondStatus],
  });

  // Detalhes
  protected readonly viewing = signal<AppUser | null>(null);
  protected readonly ledger = signal<CreditTransaction[] | null>(null);
  protected readonly userPurchases = signal<Purchase[] | null>(null);
  protected readonly userItineraries = signal<Itinerary[] | null>(null);
  protected readonly adjusting = signal(false);
  protected readonly adjust = this.fb.nonNullable.group({
    delta: [1, [Validators.required, Validators.pattern(/^-?\d+$/)]],
    note: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(200)]],
  });

  constructor() {
    // Escolher "Contas novas" no sino com esta página já aberta: volta ao início da lista e marca-as como vistas
    let first = true;
    effect(() => {
      this.notifications.usersOpened();
      if (first) {
        first = false;
        return;
      }
      untracked(() => {
        this.markSeen();
        this.page.set(1);
        this.load();
      });
    });
  }

  ngOnInit() {
    this.markSeen();
    this.searchInput.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef)).subscribe((t) => {
      this.search.set(t); this.page.set(1); this.load();
    });
    this.load();
  }

  load() {
    this.loading.set(true);
    this.error.set(null);
    this.users.list({ page: this.page(), pageSize: 15, search: this.search().trim(), status: this.status(), kind: this.kind(), bond: this.bond(), bondStatus: this.bondStatus() }).subscribe({
      next: (r) => { this.result.set(r); this.loading.set(false); },
      error: (e) => { this.error.set(apiErrorMessage(e, 'Não foi possível carregar os utilizadores.')); this.loading.set(false); },
    });
  }

  /** Abrir a lista conta como ver as contas novas: o sino deixa de as contar; ficam destacadas nesta visita. */
  private markSeen() {
    this.notifications.markUsersSeen().subscribe({
      next: (previous) => this.newSince.set(previous ? Date.parse(previous) : null),
      error: () => undefined,
    });
  }

  /** Créditos por origem, para a dica da lista. */
  originTitle(d: AppUser) {
    const o = d.creditsByOrigin;
    return `Pacotes ${o.packages} · Patrocínio ${o.sponsorship} · Boas-vindas ${o.bonus}` +
      (o.adjustments ? ` · Ajustes ${this.signed(o.adjustments)}` : '') + (o.refunds ? ` · Devoluções ${o.refunds}` : '') + ` · Usados ${-o.used}`;
  }

  signed(n: number) { return n > 0 ? `+${n}` : String(n); }

  isNew(d: AppUser) {
    const since = this.newSince();
    return since !== null && d.source === 'app' && Date.parse(d.createdAt) > since;
  }

  onSearch(v: string) { this.searchInput.next(v); }
  setStatus(s: '' | Status) { this.status.set(s); this.page.set(1); this.load(); }
  setFilter(which: 'kind' | 'bond' | 'bondStatus', v: string) {
    if (which === 'kind') this.kind.set(v as '' | AppUserKind);
    else if (which === 'bond') this.bond.set(v as '' | Bond);
    else this.bondStatus.set(v as '' | BondStatus);
    this.page.set(1);
    this.load();
  }
  goTo(p: number) { this.page.set(p); this.load(); }

  open(d: AppUser | null) {
    this.formError.set(null);
    this.form.reset({
      name: d?.name ?? '', email: d?.email ?? '', phone: d?.phone ?? '', kind: d?.kind ?? 'driver', regularity: d?.regularity ?? 'occasional',
      vehiclePlate: d?.vehiclePlate ?? '', bond: d?.bond ?? 'individual', companyId: d?.companyId ?? '', bondStatus: d?.bondStatus ?? 'pending',
    });
    this.editing.set(d);
    this.companiesS.list({ page: 1, pageSize: 100 }).subscribe({ next: (r) => this.companies.set(r.data), error: () => this.companies.set([]) });
  }

  save() {
    if (this.form.invalid) return markAllTouched(this.form);
    const v = this.form.getRawValue();
    if (v.bond === 'company' && !v.companyId) { this.formError.set('Escolha a empresa do vínculo empresarial.'); return; }
    const body = {
      name: v.name.trim(), email: v.email.trim() || null, phone: v.phone.trim(), kind: v.kind, regularity: v.regularity,
      vehiclePlate: v.vehiclePlate.trim() || null, bond: v.bond,
      companyId: v.bond === 'company' ? v.companyId : null, bondStatus: v.bond === 'company' ? v.bondStatus : null,
    };
    const current = this.editing();
    this.saving.set(true);
    (current ? this.users.update(current.id, body) : this.users.create(body)).subscribe({
      next: ({ data }) => {
        this.saving.set(false); this.editing.set(undefined); this.load();
        this.toast.success(current ? 'Utilizador actualizado.' : `${data.name} registado. Ao entrar na app com o email ${data.email ?? '(sem email)'}, a conta fica associada.`);
        if (this.viewing()?.id === data.id) this.viewing.set(data);
      },
      error: (e) => { this.saving.set(false); this.formError.set(apiErrorMessage(e)); },
    });
  }

  openDetails(d: AppUser) {
    this.viewing.set(d);
    this.adjusting.set(false);
    this.ledger.set(null); this.userPurchases.set(null); this.userItineraries.set(null);
    this.users.credits(d.id, { page: 1, pageSize: 10 }).subscribe({ next: (r) => this.ledger.set(r.data), error: () => this.ledger.set([]) });
    this.purchasesS.list({ userId: d.id, page: 1, pageSize: 5 }).subscribe({ next: (r) => this.userPurchases.set(r.data), error: () => this.userPurchases.set([]) });
    this.itinerariesS.list({ userId: d.id, page: 1, pageSize: 5 }).subscribe({ next: (r) => this.userItineraries.set(r.data), error: () => this.userItineraries.set([]) });
  }

  saveAdjust() {
    const d = this.viewing();
    if (!d || this.adjust.invalid || Number(this.adjust.value.delta) === 0) return this.adjust.markAllAsTouched();
    const { delta, note } = this.adjust.getRawValue();
    this.users.adjust(d.id, Number(delta), note.trim()).subscribe({
      next: ({ data }) => { this.toast.success(`Créditos ajustados. Saldo: ${data.credits}.`); this.adjust.reset({ delta: 1, note: '' }); this.openDetails(data); this.load(); },
      error: (e) => this.toast.error(apiErrorMessage(e)),
    });
  }

  async toggleStatus(d: AppUser) {
    const next: Status = d.status === 'active' ? 'inactive' : 'active';
    if (next === 'inactive') {
      const ok = await this.confirm.ask({ title: `Desactivar ${d.name}?`, message: 'O utilizador deixa de poder usar a app (comprar pacotes e fazer itinerários) até ser activado.', confirmLabel: 'Desactivar' });
      if (!ok) return;
    }
    this.users.setStatus(d.id, next).subscribe({
      next: ({ data }) => { this.toast.success(next === 'active' ? 'Utilizador activado.' : 'Utilizador desactivado.'); this.load(); if (this.viewing()?.id === d.id) this.viewing.set(data); },
      error: (e) => this.toast.error(apiErrorMessage(e)),
    });
  }

  async remove(d: AppUser) {
    const ok = await this.confirm.ask({ title: `Eliminar ${d.name}?`, message: 'Só é possível eliminar utilizadores sem compras nem itinerários. Nos restantes casos, desactive-o.', confirmLabel: 'Eliminar', danger: true });
    if (!ok) return;
    this.users.remove(d.id).subscribe({
      next: () => { this.toast.success('Utilizador eliminado.'); this.viewing.set(null); this.load(); },
      error: (e) => this.toast.error(apiErrorMessage(e)),
    });
  }
}
