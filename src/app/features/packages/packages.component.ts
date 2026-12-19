import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Package, PackageType, Period, SponsorshipSettings } from '../../core/models/api.models';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { PackagesService } from '../../core/services/gestao.service';
import { ToastService } from '../../core/services/toast.service';
import { apiErrorMessage } from '../../core/utils/http.utils';
import { PERIOD_DURATION, PERIOD_LABELS, PERIODS, formatKz, formatRate, withVat } from '../../core/utils/labels';
import { EmptyStateComponent } from '../../shared/components/empty-state.component';
import { fieldError, markAllTouched } from '../../shared/components/form-utils';
import { IconComponent } from '../../shared/components/icon.component';
import { ModalComponent } from '../../shared/components/modal.component';
import { SpinnerComponent } from '../../shared/components/spinner.component';

@Component({
  selector: 'app-packages',
  imports: [DatePipe, ReactiveFormsModule, IconComponent, EmptyStateComponent, ModalComponent, SpinnerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './packages.component.html',
  styleUrl: './packages.component.scss',
})
export class PackagesComponent implements OnInit {
  private readonly packages = inject(PackagesService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);
  protected readonly auth = inject(AuthService);
  protected readonly formatKz = formatKz;
  protected readonly fieldError = fieldError;
  protected readonly periodLabels = PERIOD_LABELS;
  protected readonly periodDuration = PERIOD_DURATION;
  protected readonly periods = PERIODS;
  protected readonly descriptionMax = 300;
  protected readonly formatRate = formatRate;
  protected readonly withVat = withVat;
  /** IVA das Definições (null enquanto carrega). */
  protected readonly vatRate = signal<number | null>(null);

  protected readonly list = signal<Package[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly editing = signal<Package | null | undefined>(undefined);
  protected readonly saving = signal(false);
  protected readonly formError = signal<string | null>(null);
  /** Campos por corrigir (ao tentar guardar); some quando o formulário fica válido. */
  protected readonly invalidNotice = signal<string | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],
    description: ['', [Validators.maxLength(300)]],  // = descriptionMax e o limite da API
    /** credits: dá itinerários; periodic: itinerários ilimitados durante o período (sem créditos). */
    type: ['credits' as PackageType],
    period: ['monthly' as Period],
    credits: [10, [Validators.required, Validators.min(1), Validators.max(10000), Validators.pattern(/^\d+$/)]],
    price: [0, [Validators.required, Validators.min(0)]],
    active: [true],
  });

  // Créditos de patrocínio
  protected readonly sponsorship = signal<SponsorshipSettings | null>(null);
  protected readonly sponsorshipError = signal<string | null>(null);
  protected readonly sponsorshipSaving = signal(false);
  private readonly sponsorshipCredits = [Validators.required, Validators.min(0), Validators.max(1000), Validators.pattern(/^\d+$/)];
  protected readonly sponsorshipForm = this.fb.nonNullable.group({
    sponsorCredits: [1, this.sponsorshipCredits],
    sponsoredCredits: [1, this.sponsorshipCredits],
  });

  constructor() {
    this.form.statusChanges.pipe(takeUntilDestroyed()).subscribe((status) => { if (status === 'VALID') this.invalidNotice.set(null); });
  }

  ngOnInit() {
    this.load();
    this.loadSponsorship();
    this.packages.vat().subscribe({ next: ({ data }) => this.vatRate.set(data.rate), error: () => this.vatRate.set(null) });
  }

  loadSponsorship() {
    this.sponsorshipError.set(null);
    this.packages.sponsorship().subscribe({
      next: ({ data }) => this.showSponsorship(data),
      error: (e) => this.sponsorshipError.set(apiErrorMessage(e, 'Não foi possível carregar os créditos de patrocínio.')),
    });
  }

  private showSponsorship(data: SponsorshipSettings) {
    this.sponsorship.set(data);
    this.sponsorshipForm.reset({ sponsorCredits: data.sponsorCredits, sponsoredCredits: data.sponsoredCredits });
  }

  saveSponsorship() {
    if (this.sponsorshipForm.invalid) return markAllTouched(this.sponsorshipForm);
    const v = this.sponsorshipForm.getRawValue();
    this.sponsorshipSaving.set(true);
    this.packages.saveSponsorship({ sponsorCredits: Number(v.sponsorCredits), sponsoredCredits: Number(v.sponsoredCredits) }).subscribe({
      next: ({ data }) => { this.sponsorshipSaving.set(false); this.showSponsorship(data); this.toast.success('Créditos de patrocínio guardados. Valem para as próximas compras aprovadas.'); },
      error: (e) => { this.sponsorshipSaving.set(false); this.toast.error(apiErrorMessage(e)); },
    });
  }

  load() {
    this.error.set(null);
    this.packages.list({ page: 1, pageSize: 100 }).subscribe({
      next: (r) => this.list.set(r.data),
      error: (e) => this.error.set(apiErrorMessage(e, 'Não foi possível carregar os pacotes.')),
    });
  }

  open(pkg: Package | null) {
    this.formError.set(null);
    this.invalidNotice.set(null);
    this.form.reset({
      name: pkg?.name ?? '', description: pkg?.description ?? '', type: pkg?.type ?? 'credits', period: pkg?.period ?? 'monthly',
      credits: pkg?.type === 'periodic' ? 10 : pkg?.credits ?? 10, price: pkg?.price ?? 0, active: pkg?.active ?? true,
    });
    this.setType(this.form.controls.type.value);
    this.editing.set(pkg);
  }

  private invalidFields(): string {
    const labels: Record<string, string> = { name: 'Nome', credits: 'Itinerários incluídos', price: 'Preço', description: 'Descrição' };
    return Object.entries(this.form.controls)
      .filter(([, c]) => c.enabled && c.invalid)
      .map(([key, c]) => `${labels[key] ?? key}: ${(fieldError(c) ?? 'valor inválido').replace(/\.$/, '').toLowerCase()}`)
      .join('; ');
  }

  /** Num pacote periódico não se indicam itinerários: o campo sai da validação. */
  setType(type: PackageType) {
    this.form.controls.type.setValue(type);
    if (type === 'periodic') this.form.controls.credits.disable();
    else this.form.controls.credits.enable();
  }

  /** Por itinerário, com o IVA (o que o cliente paga). */
  pricePerCredit(p: { price: number; total?: number; credits: number }) { return p.credits ? (p.total ?? p.price) / p.credits : 0; }

  save() {
    if (this.form.invalid) {
      // Nunca falhar em silêncio: diz qual campo corrigir, mesmo que o erro fique fora de vista
      this.form.markAllAsTouched();
      this.invalidNotice.set(`Corrija antes de guardar: ${this.invalidFields()}.`);
      return markAllTouched(this.form);
    }
    this.invalidNotice.set(null);
    const v = this.form.getRawValue();
    const periodic = v.type === 'periodic';
    const body = {
      name: v.name.trim(), description: v.description.trim() || null, type: v.type, period: periodic ? v.period : null,
      credits: periodic ? 0 : Number(v.credits), price: Number(v.price), active: v.active,
    };
    const current = this.editing();
    this.saving.set(true);
    (current ? this.packages.update(current.id, body) : this.packages.create(body)).subscribe({
      next: () => { this.saving.set(false); this.editing.set(undefined); this.toast.success(current ? 'Pacote actualizado.' : 'Pacote criado.'); this.load(); },
      error: (e) => { this.saving.set(false); this.formError.set(apiErrorMessage(e)); },
    });
  }

  toggle(p: Package) {
    this.packages.setActive(p.id, !p.active).subscribe({
      next: () => { this.toast.success(p.active ? 'Pacote retirado da venda: deixa de aparecer na app.' : 'Pacote à venda: já aparece na app.'); this.load(); },
      error: (e) => this.toast.error(apiErrorMessage(e)),
    });
  }

  async remove(p: Package) {
    const ok = await this.confirm.ask({
      title: `Eliminar o pacote ${p.name}?`,
      message: p.purchaseCount ? 'Este pacote já foi vendido e não pode ser eliminado; retire-o da venda.' : 'O pacote deixa de existir. Esta acção é permanente.',
      confirmLabel: 'Eliminar pacote', danger: true,
    });
    if (!ok) return;
    this.packages.remove(p.id).subscribe({
      next: () => { this.toast.success('Pacote eliminado.'); this.load(); },
      error: (e) => this.toast.error(apiErrorMessage(e)),
    });
  }
}
