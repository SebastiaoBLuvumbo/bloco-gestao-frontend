import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { environment } from '../../../environments/environment';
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
  imports: [IconComponent, SpinnerComponent],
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
    </div>
  `,
  styles: `.actions { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 20px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 16px; align-items: start; max-width: 960px; }`,
})
export class SettingsComponent {
  protected readonly auth = inject(AuthService);
  private readonly confirm = inject(ConfirmService);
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
