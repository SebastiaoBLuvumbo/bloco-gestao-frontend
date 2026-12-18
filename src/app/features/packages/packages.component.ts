import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Package } from '../../core/models/api.models';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { PackagesService } from '../../core/services/gestao.service';
import { ToastService } from '../../core/services/toast.service';
import { apiErrorMessage } from '../../core/utils/http.utils';
import { PACKAGE_AVAILABILITY, formatDay, formatKz, luandaDay } from '../../core/utils/labels';
import { EmptyStateComponent } from '../../shared/components/empty-state.component';
import { fieldError, markAllTouched } from '../../shared/components/form-utils';
import { IconComponent } from '../../shared/components/icon.component';
import { ModalComponent } from '../../shared/components/modal.component';
import { SpinnerComponent } from '../../shared/components/spinner.component';

@Component({
  selector: 'app-packages',
  imports: [ReactiveFormsModule, IconComponent, EmptyStateComponent, ModalComponent, SpinnerComponent],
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
  protected readonly availability = PACKAGE_AVAILABILITY;

  protected readonly list = signal<Package[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly editing = signal<Package | null | undefined>(undefined);
  protected readonly saving = signal(false);
  protected readonly formError = signal<string | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],
    description: ['', [Validators.maxLength(300)]],
    credits: [10, [Validators.required, Validators.min(1), Validators.max(10000), Validators.pattern(/^\d+$/)]],
    price: [0, [Validators.required, Validators.min(0)]],
    validFrom: [''],
    validUntil: [''],
    active: [true],
  });

  /** Hoje em Luanda (AAAA-MM-DD), para comparar com as datas do formulário. */
  private today() { return luandaDay(new Date().toISOString()); }

  /** Erro das datas do formulário, ou null. */
  protected datesError(): string | null {
    const { validFrom, validUntil, active } = this.form.getRawValue();
    if (validFrom && validUntil && validUntil < validFrom) return 'A data final não pode ser anterior à data de início.';
    if (active && validUntil && validUntil < this.today()) return 'A data final já passou: escolha uma data futura ou desmarque "Activo".';
    return null;
  }

  /** "De 20/12/2026 a 31/01/2027", "Até 31/01/2027"… ou null se não tiver datas. */
  protected validity(p: Package): string | null {
    const from = luandaDay(p.validFrom), until = luandaDay(p.validUntil);
    if (from && until) return `De ${formatDay(from)} a ${formatDay(until)}`;
    if (from) return `A partir de ${formatDay(from)}`;
    if (until) return `Até ${formatDay(until)}`;
    return null;
  }

  ngOnInit() { this.load(); }

  load() {
    this.error.set(null);
    this.packages.list({ page: 1, pageSize: 100 }).subscribe({
      next: (r) => this.list.set(r.data),
      error: (e) => this.error.set(apiErrorMessage(e, 'Não foi possível carregar os pacotes.')),
    });
  }

  open(pkg: Package | null) {
    this.formError.set(null);
    this.form.reset({ name: pkg?.name ?? '', description: pkg?.description ?? '', credits: pkg?.credits ?? 10, price: pkg?.price ?? 0,
      validFrom: luandaDay(pkg?.validFrom), validUntil: luandaDay(pkg?.validUntil), active: pkg?.active ?? true });
    this.editing.set(pkg);
  }

  pricePerCredit(p: { price: number; credits: number }) { return p.credits ? p.price / p.credits : 0; }

  save() {
    if (this.form.invalid) return markAllTouched(this.form);
    const datesError = this.datesError();
    if (datesError) return this.formError.set(datesError);
    const v = this.form.getRawValue();
    const body = { name: v.name.trim(), description: v.description.trim() || null, credits: Number(v.credits), price: Number(v.price), active: v.active,
      validFrom: v.validFrom || null, validUntil: v.validUntil || null };
    const current = this.editing();
    this.saving.set(true);
    (current ? this.packages.update(current.id, body) : this.packages.create(body)).subscribe({
      next: () => { this.saving.set(false); this.editing.set(undefined); this.toast.success(current ? 'Pacote actualizado.' : 'Pacote criado.'); this.load(); },
      error: (e) => { this.saving.set(false); this.formError.set(apiErrorMessage(e)); },
    });
  }

  toggle(p: Package) {
    if (p.availability === 'expired') { this.toast.error('Este pacote já terminou a validade. Edite-o e mude a data final para o voltar a pôr à venda.'); return; }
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
