import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { AppUser, BondStatus, Company, CompanyStatus, CompanyType, CreditTransaction, Paginated } from '../../core/models/api.models';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { AppUsersService, CompaniesService } from '../../core/services/gestao.service';
import { ToastService } from '../../core/services/toast.service';
import { apiErrorMessage } from '../../core/utils/http.utils';
import { statusQuery } from '../../core/utils/status-query';
import { BOND_STATUS, COMPANY_STATUS, COMPANY_TYPE_LABELS, CREDIT_REASON, KIND_LABELS, PERIOD_LABELS, planActive } from '../../core/utils/labels';
import { EmptyStateComponent } from '../../shared/components/empty-state.component';
import { fieldError, markAllTouched } from '../../shared/components/form-utils';
import { IconComponent } from '../../shared/components/icon.component';
import { ModalComponent } from '../../shared/components/modal.component';
import { PaginationComponent } from '../../shared/components/pagination.component';
import { SpinnerComponent } from '../../shared/components/spinner.component';

/**
 * Empresas de transporte e de entrega. São criadas na app pelo responsável;
 * no backoffice listam-se, editam-se (incluindo aprovar/suspender a conta) e eliminam-se.
 */
@Component({
  selector: 'app-companies',
  imports: [DatePipe, ReactiveFormsModule, RouterLink, IconComponent, EmptyStateComponent, ModalComponent, PaginationComponent, SpinnerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './companies.component.html',
  styleUrl: './companies.component.scss',
})
export class CompaniesComponent implements OnInit {
  private readonly companiesS = inject(CompaniesService);
  private readonly usersS = inject(AppUsersService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly auth = inject(AuthService);
  protected readonly fieldError = fieldError;
  protected readonly typeLabels = COMPANY_TYPE_LABELS;
  protected readonly statusMeta = COMPANY_STATUS;
  protected readonly bondMeta = BOND_STATUS;
  protected readonly kindLabels = KIND_LABELS;
  protected readonly creditReason = CREDIT_REASON;
  protected readonly periodLabels = PERIOD_LABELS;
  protected readonly planActive = planActive;
  protected readonly statuses = Object.keys(COMPANY_STATUS) as CompanyStatus[];
  protected readonly types = Object.keys(COMPANY_TYPE_LABELS) as CompanyType[];

  protected readonly result = signal<Paginated<Company> | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly page = signal(1);
  protected readonly status = signal<'' | CompanyStatus>('');
  /** ?status=<estado> abre a lista já filtrada (ex.: a partir do sino de notificações). */
  readonly statusParam = input<string | undefined>(undefined, { alias: 'status' });
  private readonly statusFromUrl = statusQuery(this.statusParam, this.statuses, this.status, (s) => this.setStatus(s));
  protected readonly type = signal<'' | CompanyType>('');
  protected readonly search = signal('');
  private readonly searchInput = new Subject<string>();

  protected readonly viewing = signal<Company | null>(null);
  protected readonly collaborators = signal<AppUser[] | null>(null);
  protected readonly ledger = signal<CreditTransaction[] | null>(null);
  protected readonly editing = signal<Company | null>(null);
  protected readonly busy = signal(false);
  protected readonly formError = signal<string | null>(null);
  protected readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    phone: ['', [Validators.required, Validators.pattern(/^[+0-9 ()-]{7,30}$/)]],
    nif: ['', [Validators.required, Validators.pattern(/^[A-Za-z0-9 ]{9,20}$/)]],
    address: ['', [Validators.required, Validators.minLength(5), Validators.maxLength(300)]],
    type: ['delivery' as CompanyType],
    accountStatus: ['pending' as CompanyStatus],
  });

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
    this.companiesS.list({ page: this.page(), pageSize: 15, status: this.status(), type: this.type(), search: this.search().trim() }).subscribe({
      next: (r) => { this.result.set(r); this.loading.set(false); },
      error: (e) => { this.error.set(apiErrorMessage(e, 'Não foi possível carregar as empresas.')); this.loading.set(false); },
    });
  }

  setStatus(s: '' | CompanyStatus) { this.status.set(s); this.page.set(1); this.load(); this.statusFromUrl.release(s); }
  setType(t: string) { this.type.set(t as '' | CompanyType); this.page.set(1); this.load(); }
  onSearch(v: string) { this.searchInput.next(v); }
  goTo(p: number) { this.page.set(p); this.load(); }

  open(c: Company) {
    this.viewing.set(c);
    this.collaborators.set(null);
    this.ledger.set(null);
    this.companiesS.collaborators(c.id, { page: 1, pageSize: 100 }).subscribe({ next: (r) => this.collaborators.set(r.data), error: () => this.collaborators.set([]) });
    this.companiesS.credits(c.id, { page: 1, pageSize: 8 }).subscribe({ next: (r) => this.ledger.set(r.data), error: () => this.ledger.set([]) });
  }

  private refresh(c: Company) {
    this.load();
    if (this.viewing()?.id === c.id) this.open(c);
  }

  changeStatus(c: Company, status: CompanyStatus) {
    this.busy.set(true);
    this.companiesS.setStatus(c.id, status).subscribe({
      next: ({ data }) => {
        this.busy.set(false); this.refresh(data);
        this.toast.success(status === 'active' ? `Conta da empresa ${data.name} activada.` : status === 'suspended' ? `Conta da empresa ${data.name} suspensa.` : 'Estado actualizado.');
      },
      error: (e) => { this.busy.set(false); this.toast.error(apiErrorMessage(e)); },
    });
  }

  /** Aceitar/rejeitar o vínculo de um colaborador (edição do utilizador). */
  decideBond(c: Company, u: AppUser, bondStatus: BondStatus) {
    this.usersS.update(u.id, {
      name: u.name, email: u.email, phone: u.phone, kind: u.kind, regularity: u.regularity, vehiclePlate: u.vehiclePlate,
      bond: 'company', companyId: c.id, bondStatus,
    }).subscribe({
      next: () => { this.toast.success(`Vínculo de ${u.name} ${bondStatus === 'accepted' ? 'aceite' : 'rejeitado'}.`); this.companiesS.get(c.id).subscribe(({ data }) => this.refresh(data)); },
      error: (e) => this.toast.error(apiErrorMessage(e)),
    });
  }

  edit(c: Company) {
    this.formError.set(null);
    this.form.reset({ name: c.name, phone: c.phone, nif: c.nif, address: c.address, type: c.type, accountStatus: c.accountStatus });
    this.editing.set(c);
  }

  save() {
    const c = this.editing();
    if (!c) return;
    if (this.form.invalid) return markAllTouched(this.form);
    const v = this.form.getRawValue();
    this.busy.set(true);
    this.companiesS.update(c.id, { ...v, name: v.name.trim(), address: v.address.trim() }).subscribe({
      next: ({ data }) => { this.busy.set(false); this.editing.set(null); this.toast.success('Empresa actualizada.'); this.refresh(data); },
      error: (e) => { this.busy.set(false); this.formError.set(apiErrorMessage(e)); },
    });
  }

  async remove(c: Company) {
    const ok = await this.confirm.ask({
      title: `Eliminar a empresa ${c.name}?`,
      message: 'Só se eliminam empresas sem compras nem itinerários (as restantes suspendem-se). Os colaboradores passam a vínculo individual.',
      confirmLabel: 'Eliminar empresa', danger: true,
    });
    if (!ok) return;
    this.companiesS.remove(c.id).subscribe({
      next: () => { this.viewing.set(null); this.load(); this.toast.success('Empresa eliminada.'); },
      error: (e) => this.toast.error(apiErrorMessage(e)),
    });
  }
}
