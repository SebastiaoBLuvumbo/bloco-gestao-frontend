import { DatePipe, JsonPipe } from '@angular/common';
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
import { PERIOD_DURATION, PERIOD_LABELS, PURCHASE_STATUS, formatKz, formatRate, packageSummary } from '../../core/utils/labels';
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
  imports: [DatePipe, JsonPipe, IconComponent, EmptyStateComponent, ModalComponent, PaginationComponent, ProofViewerComponent, SpinnerComponent],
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
  protected readonly packageSummary = packageSummary;
  protected readonly formatRate = formatRate;
  protected readonly periodLabels = PERIOD_LABELS;
  protected readonly periodDuration = PERIOD_DURATION;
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
  protected readonly verifying = signal(false);
  /** Enquanto a verificação automática corre no servidor, volta a ler a compra aberta. */
  private refreshTimer: ReturnType<typeof setTimeout> | null = null;
  private refreshes = 0;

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

  private show(p: Purchase, keepWatching = false) {
    this.viewing.set(p);
    // Mostra o comprovativo mais recente
    this.selectedProof.set(p.proofs.length ? p.proofs[p.proofs.length - 1] : null);
    this.watch(p, keepWatching);
  }

  /**
   * O servidor verifica o PDF logo depois de ser anexado (e de 20 em 20 s os que ficaram por ver):
   * enquanto estiver a verificar, ou o último PDF ainda não tiver resultado, relê a compra (até ~30 s).
   */
  private watch(p: Purchase, keepWatching: boolean) {
    if (this.refreshTimer) clearTimeout(this.refreshTimer);
    this.refreshTimer = null;
    if (!keepWatching) this.refreshes = 0;
    if (!this.awaitingCheck(p) || this.refreshes >= 10) return;
    this.refreshTimer = setTimeout(() => {
      this.refreshes++;
      this.purchases.get(p.id).subscribe({
        next: ({ data }) => {
          if (this.viewing()?.id !== data.id) return;
          const done = !this.awaitingCheck(data);
          this.show(data, true);
          if (done) this.load();
        },
        error: () => undefined,
      });
    }, 3000);
  }

  private awaitingCheck(p: Purchase) {
    if (p.status !== 'pending_validation') return false;
    const a = p.autoValidation;
    return a?.status === 'checking' || (this.lastIsPdf(p) && a?.proofId !== this.lastProof(p)?.id);
  }

  close() {
    if (this.refreshTimer) clearTimeout(this.refreshTimer);
    this.refreshTimer = null;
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
      message: `${p.companyName ? 'A empresa ' + p.companyName : p.userName} recebe ${this.grantText(p)} (pacote ${p.package.name}, ${this.paidText(p)}). Confirme que o pagamento foi recebido.`,
      confirmLabel: this.isPeriodic(p) ? 'Aprovar e dar o plano' : 'Aprovar e somar créditos',
    });
    if (!ok) return;
    this.busy.set(true);
    this.purchases.approve(p.id).subscribe(this.after(`Aprovado: ${this.grantedText(p)} a ${p.companyName ?? p.userName}.`));
  }

  verify(p: Purchase) {
    this.verifying.set(true);
    this.purchases.verifyProof(p.id).subscribe({
      next: ({ data }) => {
        this.verifying.set(false);
        this.show(data);
        this.load();
        if (data.status === 'approved') this.toast.success(`Comprovativo válido: compra aprovada, ${this.grantedText(data)}.`);
        else if (data.status === 'rejected') this.toast.info(`Compra rejeitada: ${data.rejectionReason ?? 'veja o resultado'}`);
        else this.toast.info('Verificação concluída: a compra continua por validar. Veja o resultado.');
      },
      error: (e) => { this.verifying.set(false); this.toast.error(apiErrorMessage(e)); },
    });
  }

  reject(p: Purchase) {
    if (this.reason().trim().length < 3) return;
    this.busy.set(true);
    this.purchases.reject(p.id, this.reason().trim()).subscribe(this.after('Comprovativo rejeitado. O utilizador pode enviar outro.'));
  }

  /** Reavaliação depois de uma reclamação do cliente: aprova a compra rejeitada e soma os créditos. */
  async reevaluate(p: Purchase) {
    const ok = await this.confirm.ask({
      title: 'Reavaliar e aprovar a compra?',
      message: `Foi rejeitada${p.rejectionReason ? ` (“${p.rejectionReason}”)` : ''}. Use quando o cliente reclamou e confirmou o pagamento: ${p.companyName ? 'a empresa ' + p.companyName : p.userName} recebe ${this.grantText(p)} (pacote ${p.package.name}, ${this.paidText(p)}).`,
      confirmLabel: 'Reavaliar e aprovar',
    });
    if (!ok) return;
    this.busy.set(true);
    this.purchases.reevaluate(p.id, 'Reavaliada depois de reclamação do cliente').subscribe(this.after(`Reavaliada e aprovada: ${this.grantedText(p)}.`));
  }

  /** Valor que o cliente tinha de transferir: o total, com o IVA da altura da compra. */
  private paidText(p: Purchase) {
    return p.package.vatRate ? `${formatKz(p.package.total)} com IVA de ${formatRate(p.package.vatRate)}` : formatKz(p.package.total);
  }

  private isPeriodic(p: Purchase) { return p.package.type === 'periodic' && !!p.package.period; }

  /** O que a aprovação dá: créditos, ou itinerários ilimitados durante o período. */
  private grantText(p: Purchase) {
    if (this.isPeriodic(p)) return `itinerários ilimitados durante ${PERIOD_DURATION[p.package.period!]}, a contar da aprovação (ou do fim do plano que ainda tiver activo)`;
    return `${p.package.credits} ${p.package.credits === 1 ? 'crédito' : 'créditos'}`;
  }

  private grantedText(p: Purchase) {
    if (this.isPeriodic(p)) return `plano ${PERIOD_LABELS[p.package.period!].toLowerCase()} dado`;
    return `${p.package.credits} crédito(s) somados`;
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
  protected lastProof(p: Purchase) { return p.proofs.length ? p.proofs[p.proofs.length - 1] : null; }
  protected lastIsPdf(p: Purchase) { return this.lastProof(p)?.contentType === 'application/pdf'; }
  /** A equipa pode pedir a verificação de uma compra por validar cujo último comprovativo é um PDF. */
  protected canVerify(p: Purchase) { return p.status === 'pending_validation' && this.lastIsPdf(p) && p.autoValidation?.status !== 'checking'; }
  /** Número (1, 2, ...) do comprovativo a que o resultado diz respeito. */
  protected proofNumber(p: Purchase, proofId: string) { return p.proofs.findIndex((f) => f.id === proofId) + 1; }
  protected autoMeta(p: Purchase): { label: string; short: string; tone: 'ok' | 'warn' | 'bad' | 'info' | 'muted' } {
    const a = p.autoValidation;
    if (!a) return { label: 'Ainda não verificado', short: '', tone: 'muted' };
    if (a.status === 'checking') return { label: 'A verificar…', short: 'Verificação automática em curso', tone: 'info' };
    if (a.status === 'approved') return { label: 'Aprovada automaticamente', short: 'Aprovada pela verificação automática', tone: 'ok' };
    if (a.status === 'rejected') return { label: 'Rejeitada automaticamente', short: 'Rejeitada pela verificação automática', tone: 'bad' };
    if (!a.verdict && a.reasons[0]?.startsWith('Falha')) return { label: 'Não foi possível verificar', short: 'Verificação automática falhou', tone: 'bad' };
    if (!a.verdict) return { label: 'Não verificável', short: 'Fotografia: sem verificação automática', tone: 'muted' };
    return { label: 'Não aprovada', short: 'Verificação automática: não aprovada', tone: 'warn' };
  }
  protected verdictLabel(v: string) {
    return ({ ACEITE: 'Autêntico (assinatura da EMIS válida)', DUPLICADO: 'Autêntico, mas já apresentado antes', SUSPEITO: 'Suspeito', REJEITADO: 'Falso (assinatura inválida)' } as Record<string, string>)[v] ?? v;
  }
  protected canAttach(p: Purchase) { return ['awaiting_proof', 'pending_validation', 'rejected'].includes(p.status) && p.proofs.length < 5; }
  protected selectedPackage() { return this.packages().find((p) => p.id === this.newPackage()); }
}
