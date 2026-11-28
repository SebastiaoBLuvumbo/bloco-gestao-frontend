import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Plan } from '../../core/models/api.models';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { PlansService } from '../../core/services/gestao.service';
import { ToastService } from '../../core/services/toast.service';
import { apiErrorMessage } from '../../core/utils/http.utils';
import { formatKz } from '../../core/utils/labels';
import { EmptyStateComponent } from '../../shared/components/empty-state.component';
import { fieldError, markAllTouched } from '../../shared/components/form-utils';
import { IconComponent } from '../../shared/components/icon.component';
import { ModalComponent } from '../../shared/components/modal.component';
import { SpinnerComponent } from '../../shared/components/spinner.component';

@Component({
  selector: 'app-plans',
  imports: [ReactiveFormsModule, IconComponent, EmptyStateComponent, ModalComponent, SpinnerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './plans.component.html',
  styleUrl: './plans.component.scss',
})
export class PlansComponent implements OnInit {
  private readonly plans = inject(PlansService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);
  protected readonly auth = inject(AuthService);
  protected readonly formatKz = formatKz;
  protected readonly fieldError = fieldError;

  protected readonly list = signal<Plan[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly editing = signal<Plan | null | undefined>(undefined);
  protected readonly saving = signal(false);
  protected readonly formError = signal<string | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],
    description: ['', [Validators.maxLength(300)]],
    credits: [10, [Validators.required, Validators.min(1), Validators.max(10000), Validators.pattern(/^\d+$/)]],
    price: [0, [Validators.required, Validators.min(0)]],
    active: [true],
  });

  ngOnInit() { this.load(); }

  load() {
    this.error.set(null);
    this.plans.list({ page: 1, pageSize: 100 }).subscribe({
      next: (r) => this.list.set(r.data),
      error: (e) => this.error.set(apiErrorMessage(e, 'Não foi possível carregar os planos.')),
    });
  }

  open(plan: Plan | null) {
    this.formError.set(null);
    this.form.reset({ name: plan?.name ?? '', description: plan?.description ?? '', credits: plan?.credits ?? 10, price: plan?.price ?? 0, active: plan?.active ?? true });
    this.editing.set(plan);
  }

  pricePerCredit(p: { price: number; credits: number }) { return p.credits ? p.price / p.credits : 0; }

  save() {
    if (this.form.invalid) return markAllTouched(this.form);
    const v = this.form.getRawValue();
    const body = { name: v.name.trim(), description: v.description.trim() || null, credits: Number(v.credits), price: Number(v.price), active: v.active };
    const current = this.editing();
    this.saving.set(true);
    (current ? this.plans.update(current.id, body) : this.plans.create(body)).subscribe({
      next: () => { this.saving.set(false); this.editing.set(undefined); this.toast.success(current ? 'Plano actualizado.' : 'Plano criado.'); this.load(); },
      error: (e) => { this.saving.set(false); this.formError.set(apiErrorMessage(e)); },
    });
  }

  toggle(p: Plan) {
    this.plans.setActive(p.id, !p.active).subscribe({
      next: () => { this.toast.success(p.active ? 'Plano desactivado: deixa de aparecer na app.' : 'Plano activado: já aparece na app.'); this.load(); },
      error: (e) => this.toast.error(apiErrorMessage(e)),
    });
  }

  async remove(p: Plan) {
    const ok = await this.confirm.ask({
      title: `Eliminar o plano ${p.name}?`,
      message: p.purchaseCount ? 'Este plano já foi comprado e não pode ser eliminado; desactive-o.' : 'O plano deixa de existir. Esta acção é permanente.',
      confirmLabel: 'Eliminar plano', danger: true,
    });
    if (!ok) return;
    this.plans.remove(p.id).subscribe({
      next: () => { this.toast.success('Plano eliminado.'); this.load(); },
      error: (e) => this.toast.error(apiErrorMessage(e)),
    });
  }
}
