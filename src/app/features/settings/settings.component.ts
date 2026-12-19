import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { environment } from '../../../environments/environment';
import { VatSettings } from '../../core/models/api.models';
import { PackagesService } from '../../core/services/gestao.service';
import { apiErrorMessage } from '../../core/utils/http.utils';
import { formatKz, formatRate, withVat } from '../../core/utils/labels';
import { fieldError, markAllTouched } from '../../shared/components/form-utils';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { initials } from '../../shared/components/form-utils';
import { roleLabel } from '../../core/utils/labels';
import { SpinnerComponent } from '../../shared/components/spinner.component';
import { ToastService } from '../../core/services/toast.service';
import { authErrorMessage } from '../../core/services/auth.service';
import { IconComponent } from '../../shared/components/icon.component';

@Component({
  selector: 'app-settings',
  imports: [DatePipe, ReactiveFormsModule, IconComponent, SpinnerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid">
      <section class="panel">
        <header class="panel-head"><h2 class="panel-title">Conta</h2></header>
        <div class="panel-body">
          @if (auth.admin(); as a) {
            <div class="person" style="margin-bottom: 20px">
              <span class="avatar" style="width: 44px; height: 44px; font-size: 15px">{{ adminInitials() }}</span>
              <div>
                <strong style="font-size: 16px; font-weight: 600">{{ a.name }}</strong>
                <div class="muted" style="font-size: 13.5px">{{ roleLabel(a.gestaoRole) }}</div>
              </div>
            </div>
            <dl class="details">
              <dt>Papel</dt><dd>{{ roleLabel(a.gestaoRole) }}</dd>
              <dt>Email</dt><dd>{{ a.email }}</dd>
            </dl>
          } @else {
            <span class="skeleton" style="width: 60%"></span>
          }
        </div>
      </section>

      <section class="panel">
        <header class="panel-head"><h2 class="panel-title">Sessão</h2></header>
        <div class="panel-body">
          <dl class="details">
            <dt>Autenticação</dt>
            <dd>Firebase, email e palavra-passe</dd>
            <dt>Servidor</dt>
            <dd class="num">{{ apiUrl }}</dd>
          </dl>
          <p class="hint" style="margin-top: 16px">
            A sessão mantém-se neste browser até a terminar. O acesso à Gestão e o papel são definidos por um Administrador no sistema de Levantamentos, em Utilizadores.
          </p>
          <div class="actions">
            <button type="button" class="btn" (click)="changePassword()" [disabled]="sending()">
              @if (sending()) { <app-spinner [size]="14" /> } Alterar palavra-passe
            </button>
            <button type="button" class="btn" (click)="logout()">
              <app-icon name="logout" [size]="16" /> Terminar sessão
            </button>
          </div>
        </div>
      </section>

      @if (auth.can('packages.view')) {
        <section class="panel" aria-labelledby="vat-title">
          <header class="panel-head"><h2 class="panel-title" id="vat-title">IVA dos pacotes</h2></header>
          <div class="panel-body">
            <p class="hint">O preço de cada pacote é sem IVA. A app mostra e cobra o total (preço + IVA), e a validação automática dos comprovativos exige esse total. Vale para as compras feitas daqui em diante: as já feitas guardam o IVA da altura. 0 tira o IVA.</p>
            @if (vatError()) {
              <div class="form-alert" style="margin-top: 12px"><app-icon name="alert" [size]="16" /><span>{{ vatError() }}</span>
                <button type="button" class="btn sm" (click)="loadVat()">Tentar novamente</button></div>
            } @else if (vat(); as v) {
              <form [formGroup]="vatForm" (ngSubmit)="saveVat()" class="vat-form" novalidate>
                <div class="field">
                  <label for="vat-rate">Taxa de IVA (%)</label>
                  <input id="vat-rate" class="input num" type="number" min="0" max="100" step="0.01" formControlName="rate"
                    [readonly]="!auth.can('packages.manage')" [class.invalid]="fieldError(vatForm.controls.rate)" />
                  @if (vatForm.controls.rate.touched && vatForm.controls.rate.hasError('pattern')) { <span class="field-error">Use até 2 casas decimais (ex.: 14 ou 14,5).</span> }
                  @else if (fieldError(vatForm.controls.rate); as m) { <span class="field-error">{{ m }}</span> }
                  @else { <span class="hint">Exemplo: um pacote de {{ formatKz(10000) }} fica a {{ formatKz(example()) }}.</span> }
                </div>
                <p class="hint">@if (v.updatedAt) { Alterado por {{ v.updatedByName }} a {{ v.updatedAt | date: 'dd/MM/y HH:mm' }}. } @else { Ainda sem IVA definido. }</p>
                @if (auth.can('packages.manage')) {
                  <div class="actions" style="margin-top: 12px">
                    <button type="submit" class="btn btn-primary" [disabled]="vatSaving() || vatForm.pristine">
                      @if (vatSaving()) { <app-spinner [size]="14" /> } Guardar IVA
                    </button>
                  </div>
                }
              </form>
            } @else {
              <span class="skeleton" style="width: 50%; margin-top: 12px"></span>
            }
          </div>
        </section>
      }
    </div>
  `,
  styles: `.actions { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 20px; }
  .vat-form { margin-top: 14px; display: grid; gap: 8px; } .vat-form .input { max-width: 160px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 16px; align-items: start; max-width: 960px; }`,
})
export class SettingsComponent implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly confirm = inject(ConfirmService);
  private readonly packages = inject(PackagesService);
  private readonly fb = inject(FormBuilder);
  protected readonly formatKz = formatKz;
  protected readonly fieldError = fieldError;

  // IVA dos pacotes
  protected readonly vat = signal<VatSettings | null>(null);
  protected readonly vatError = signal<string | null>(null);
  protected readonly vatSaving = signal(false);
  protected readonly vatForm = this.fb.nonNullable.group({
    rate: [0, [Validators.required, Validators.min(0), Validators.max(100), Validators.pattern(/^\d+(\.\d{1,2})?$/)]],
  });
  protected example() { return withVat(10000, Number(this.vatForm.controls.rate.value) || 0).total; }

  ngOnInit() { if (this.auth.can('packages.view')) this.loadVat(); }

  loadVat() {
    this.vatError.set(null);
    this.packages.vat().subscribe({
      next: ({ data }) => this.showVat(data),
      error: (e) => this.vatError.set(apiErrorMessage(e, 'Não foi possível carregar o IVA.')),
    });
  }

  private showVat(data: VatSettings) {
    this.vat.set(data);
    this.vatForm.reset({ rate: data.rate });
  }

  async saveVat() {
    if (this.vatForm.invalid) return markAllTouched(this.vatForm);
    const rate = Number(this.vatForm.controls.rate.value);
    const ok = await this.confirm.ask({
      title: rate ? `Aplicar IVA de ${formatRate(rate)}?` : 'Tirar o IVA?',
      message: rate
        ? `Os pacotes na app passam a custar o preço mais ${formatRate(rate)} (ex.: ${formatKz(10000)} fica a ${formatKz(withVat(10000, rate).total)}). As compras já feitas não mudam.`
        : 'Os pacotes na app passam a custar só o preço, sem IVA. As compras já feitas não mudam.',
      confirmLabel: 'Guardar IVA',
    });
    if (!ok) return;
    this.vatSaving.set(true);
    this.packages.saveVat(rate).subscribe({
      next: ({ data }) => { this.vatSaving.set(false); this.showVat(data); this.toast.success(data.rate ? `IVA de ${formatRate(data.rate)} guardado. Vale para as próximas compras.` : 'IVA retirado. Vale para as próximas compras.'); },
      error: (e) => { this.vatSaving.set(false); this.toast.error(apiErrorMessage(e)); },
    });
  }
  protected readonly apiUrl = environment.apiUrl;
  protected readonly roleLabel = roleLabel;
  protected readonly adminInitials = computed(() => initials(this.auth.admin()?.name ?? ''));
  private readonly toast = inject(ToastService);

  protected readonly sending = signal(false);

  /** Envia o email do Firebase para definir uma nova palavra-passe. */
  async changePassword() {
    const email = this.auth.admin()?.email ?? this.auth.email();
    if (!email) return;
    this.sending.set(true);
    try {
      await this.auth.sendPasswordReset(email);
      this.toast.success(`Enviámos para ${email} um email para definir a nova palavra-passe.`);
    } catch (err) {
      this.toast.error(authErrorMessage(err, 'Não foi possível enviar o email.'));
    } finally {
      this.sending.set(false);
    }
  }

  async logout() {
    const ok = await this.confirm.ask({
      title: 'Terminar sessão?',
      message: 'Vai precisar de introduzir o email e a palavra-passe para voltar a entrar.',
      confirmLabel: 'Terminar sessão',
    });
    if (ok) this.auth.logout();
  }
}
