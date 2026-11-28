import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { firebaseConfigured } from '../../core/firebase';
import { AuthService, authErrorMessage } from '../../core/services/auth.service';
import { fieldError } from '../../shared/components/form-utils';
import { IconComponent } from '../../shared/components/icon.component';
import { LogoComponent } from '../../shared/components/logo.component';
import { SpinnerComponent } from '../../shared/components/spinner.component';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, IconComponent, LogoComponent, SpinnerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss',
})
export class LoginComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);

  protected readonly fieldError = fieldError;
  protected readonly configured = firebaseConfigured();
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly info = signal<string | null>(null);
  protected readonly showPassword = signal(false);
  /** login: entrar | reset: esqueceu-se | first: primeiro acesso (criar palavra-passe) */
  protected readonly mode = signal<'login' | 'reset' | 'first'>('login');
  protected readonly confirm = this.fb.nonNullable.control('');
  private readonly reason = inject(ActivatedRoute).snapshot.queryParamMap.get('sessao');
  protected readonly expired = this.reason === 'expirada';
  protected readonly forbidden = this.reason === 'sem-acesso';

  protected readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email, Validators.maxLength(160)]],
    password: ['', [Validators.required, Validators.maxLength(128)]],
  });

  async submit() {
    this.error.set(null);
    this.info.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    const { email, password } = this.form.getRawValue();
    try {
      await this.auth.login(email, password);
      await this.router.navigateByUrl('/dashboard');
    } catch (err) {
      this.error.set(authErrorMessage(err));
      this.form.controls.password.reset();
    } finally {
      this.loading.set(false);
    }
  }

  setMode(mode: 'login' | 'reset' | 'first') {
    this.mode.set(mode);
    this.error.set(null);
    this.info.set(null);
    this.form.controls.password.reset();
    this.confirm.reset();
  }

  onSubmit() {
    const mode = this.mode();
    if (mode === 'reset') return this.sendReset();
    if (mode === 'first') return this.createAccount();
    return this.submit();
  }

  /** Primeiro acesso: cria a palavra-passe no Firebase e envia o email de confirmação. */
  async createAccount() {
    this.error.set(null);
    this.info.set(null);
    const { email, password } = this.form.controls;
    if (email.invalid || password.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    if (password.value.length < 8) {
      this.error.set('A palavra-passe deve ter pelo menos 8 caracteres.');
      return;
    }
    if (password.value !== this.confirm.value) {
      this.error.set('As duas palavras-passe não são iguais.');
      return;
    }
    this.loading.set(true);
    try {
      await this.auth.firstAccess(email.value, password.value);
      this.mode.set('login');
      this.form.controls.password.reset();
      this.confirm.reset();
      this.info.set(
        `Conta criada. Enviámos para ${email.value} um email com o link de confirmação (veja também o spam). ` +
          'Depois de confirmar, entre com o email e a palavra-passe.',
      );
    } catch (err) {
      this.error.set(authErrorMessage(err, 'Não foi possível criar a conta. Tente novamente.'));
    } finally {
      this.loading.set(false);
    }
  }

  /** Pede ao Firebase o email para definir uma nova palavra-passe. */
  async sendReset() {
    this.error.set(null);
    this.info.set(null);
    const email = this.form.controls.email;
    if (email.invalid) {
      email.markAsTouched();
      return;
    }
    this.loading.set(true);
    try {
      await this.auth.sendPasswordReset(email.value);
      // Mesmo texto exista ou não a conta, para não revelar que emails estão registados
      this.info.set(`Se existir uma conta para ${email.value}, vai receber um email com as instruções para definir uma nova palavra-passe.`);
      this.mode.set('login');
    } catch (err) {
      this.error.set(authErrorMessage(err, 'Não foi possível enviar o email. Tente novamente.'));
    } finally {
      this.loading.set(false);
    }
  }
}
