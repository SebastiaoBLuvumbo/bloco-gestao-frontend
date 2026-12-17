import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { AppUser, Company, Paginated, Package, ProofFile, Purchase, PurchaseStatus } from '../../core/models/api.models';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { AppUsersService, CompaniesService, PackagesService, PurchasesService } from '../../core/services/gestao.service';
import { ToastService } from '../../core/services/toast.service';
import { apiErrorMessage } from '../../core/utils/http.utils';
import { statusQuery } from '../../core/utils/status-query';
import { PURCHASE_STATUS, formatKz } from '../../core/utils/labels';
import { EmptyStateComponent } from '../../shared/components/empty-state.component';
import { IconComponent } from '../../shared/components/icon.component';
import { ModalComponent } from '../../shared/components/modal.component';
import { PaginationComponent } from '../../shared/components/pagination.component';
import { ProofViewerComponent } from '../../shared/components/proof-viewer.component';
import { SpinnerComponent } from '../../shared/components/spinner.component';

const MAX_MB = 10;
const EVENT_LABEL: Record<string, string> = {
  created: 'Compra criada', proof_uploaded: 'Comprovativo anexado', approved: 'Aprovada', rejected: 'Rejeitada', cancelled: 'Cancelada',
};

@Component({
  selector: 'app-purchases',
  imports: [DatePipe, IconComponent, EmptyStateComponent, ModalComponent, PaginationComponent, ProofViewerComponent, SpinnerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './purchases.component.html',
  styleUrl: './purchases.component.scss',
})
export class PurchasesComponent implements OnInit {
  private readonly purchases = inject(PurchasesService);
  private readonly appUsersS = inject(AppUsersService);
  private readonly packagesS = inject(PackagesService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly auth = inject(AuthService);
  protected readonly statusMeta = PURCHASE_STATUS;
  protected readonly eventLabel = EVENT_LABEL;
  protected readonly formatKz = formatKz;
  protected readonly filters: ('' | PurchaseStatus)[] = ['pending_validation', 'awaiting_proof', 'approved', 'rejected', ''];

  /** ?ver=<id> abre uma compra; ?utilizador=<id> filtra por utilizador. */
  readonly ver = input<string>();
  readonly utilizador = input<string>();

  protected readonly result = signal<Paginated<Purchase> | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly page = signal(1);
  protected readonly status = signal<'' | PurchaseStatus>('pending_validation');
  /** ?status=<estado> abre a lista já filtrada (ex.: a partir do sino de notificações). */
  readonly statusParam = input<string | undefined>(undefined, { alias: 'status' });
  private readonly statusFromUrl = statusQuery(this.statusParam, this.filters, this.status, (s) => this.setStatus(s));
  protected readonly search = signal('');
  private readonly searchInput = new Subject<string>();

  protected readonly viewing = signal<Purchase | null>(null);
  protected readonly selectedProof = signal<ProofFile | null>(null);
  protected readonly busy = signal(false);
  protected readonly rejecting = signal(false);
  protected readonly reason = signal('');
  protected readonly uploading = signal(false);

  protected readonly creating = signal(false);
  protected readonly users = signal<AppUser[]>([]);
  protected readonly packages = signal<Package[]>([]);
  protected readonly newUser = signal('');
  /** Quem compra: um utilizador (créditos próprios) ou uma empresa (pacote da empresa). */
  protected readonly buyerType = signal<'user' | 'company'>('user');
  protected readonly newCompany = signal('');
  protected readonly companies = signal<Company[]>([]);
  private readonly companiesS = inject(CompaniesService);
  protected readonly newPackage = signal('');

  ngOnInit() {
    if (this.utilizador()) this.status.set('');
    const requested = this.statusFromUrl.initial();
    if (requested) this.status.set(requested);
    this.searchInput.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef)).subscribe((t) => {
      this.search.set(t); this.page.set(1); this.load();
    });
    this.load();
    if (this.ver()) this.open(this.ver()!);
  }

  load() {
    this.loading.set(true);
    this.error.set(null);
    this.purchases.list({ page: this.page(), pageSize: 15, status: this.status(), search: this.search().trim(), userId: this.utilizador() }).subscribe({
      next: (r) => { this.result.set(r); this.loading.set(false); },
      error: (e) => { this.error.set(apiErrorMessage(e, 'Não foi possível carregar as compras.')); this.loading.set(false); },
    });
  }

  setStatus(s: '' | PurchaseStatus) { this.status.set(s); this.page.set(1); this.load(); this.statusFromUrl.release(s); }
  onSearch(v: string) { this.searchInput.next(v); }
  goTo(p: number) { this.page.set(p); this.load(); }
  clearUserFilter() { this.router.navigate([], { queryParams: { utilizador: null } }).then(() => this.load()); }

  open(id: string) {
    this.rejecting.set(false);
    this.reason.set('');
    this.purchases.get(id).subscribe({
      next: ({ data }) => this.show(data),
      error: (e) => this.toast.error(apiErrorMessage(e)),
    });
  }

  private show(p: Purchase) {
    this.viewing.set(p);
    // Mostra o comprovativo mais recente
    this.selectedProof.set(p.proofs.length ? p.proofs[p.proofs.length - 1] : null);
  }

  close() {
    this.viewing.set(null);
    if (this.ver()) this.router.navigate([], { queryParams: { ver: null }, queryParamsHandling: 'merge', replaceUrl: true });
  }

  private after(message: string) {
    return {
      next: ({ data }: { data: Purchase }) => { this.busy.set(false); this.rejecting.set(false); this.show(data); this.toast.success(message); this.load(); },
      error: (e: unknown) => { this.busy.set(false); this.toast.error(apiErrorMessage(e)); },
    };
  }

  async approve(p: Purchase) {
    const ok = await this.confirm.ask({
      title: 'Aprovar o comprovativo?',
      message: `${p.companyName ? 'A empresa ' + p.companyName : p.userName} recebe ${p.package.credits} ${p.package.credits === 1 ? 'crédito' : 'créditos'} (pacote ${p.package.name}, ${formatKz(p.package.price)}). Confirme que o pagamento foi recebido.`,
      confirmLabel: 'Aprovar e somar créditos',
    });
    if (!ok) return;
    this.busy.set(true);
    this.purchases.approve(p.id).subscribe(this.after(`Aprovado: ${p.package.credits} crédito(s) somados a ${p.userName}.`));
  }

  reject(p: Purchase) {
    if (this.reason().trim().length < 3) return;
    this.busy.set(true);
    this.purchases.reject(p.id, this.reason().trim()).subscribe(this.after('Comprovativo rejeitado. O utilizador pode enviar outro.'));
  }

  async cancel(p: Purchase) {
    const ok = await this.confirm.ask({ title: 'Cancelar a compra?', message: 'A compra deixa de poder ser validada.', confirmLabel: 'Cancelar compra', danger: true });
    if (!ok) return;
    this.busy.set(true);
    this.purchases.cancel(p.id).subscribe(this.after('Compra cancelada.'));
  }

  uploadProof(p: Purchase, input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > MAX_MB * 1024 * 1024) { this.toast.error(`O ficheiro tem mais de ${MAX_MB} MB.`); return; }
    this.uploading.set(true);
    this.purchases.uploadProof(p.id, file).subscribe({
      next: ({ data }) => { this.uploading.set(false); this.show(data); this.toast.success('Comprovativo anexado. A compra fica por validar.'); this.load(); },
      error: (e) => { this.uploading.set(false); this.toast.error(apiErrorMessage(e)); },
    });
  }

  openCreate() {
    this.newUser.set(this.utilizador() ?? '');
    this.newPackage.set('');
    this.creating.set(true);
    this.appUsersS.all().subscribe({ next: (d) => this.users.set(d), error: () => this.users.set([]) });
    this.buyerType.set('user');
    this.newCompany.set('');
    this.companiesS.list({ page: 1, pageSize: 100, status: 'active' }).subscribe({ next: (r) => this.companies.set(r.data), error: () => this.companies.set([]) });
    this.packagesS.list({ page: 1, pageSize: 100, active: true }).subscribe({ next: (r) => this.packages.set(r.data), error: () => this.packages.set([]) });
  }

  create() {
    const buyer = this.buyerType() === 'company' ? { companyId: this.newCompany() } : { userId: this.newUser() };
    if (!(buyer.companyId || buyer.userId) || !this.newPackage()) return;
    this.busy.set(true);
    this.purchases.create(buyer, this.newPackage()).subscribe({
      next: ({ data }) => { this.busy.set(false); this.creating.set(false); this.toast.success('Compra registada. Anexe o comprovativo.'); this.load(); this.show(data); },
      error: (e) => { this.busy.set(false); this.toast.error(apiErrorMessage(e)); },
    });
  }

  protected size(bytes: number) { return bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`; }
  protected canAttach(p: Purchase) { return ['awaiting_proof', 'pending_validation', 'rejected'].includes(p.status) && p.proofs.length < 5; }
  protected selectedPackage() { return this.packages().find((p) => p.id === this.newPackage()); }
}
