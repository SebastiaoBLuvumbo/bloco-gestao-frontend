import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { Bank, BankPayload } from '../../core/models/api.models';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { BanksService } from '../../core/services/gestao.service';
import { ToastService } from '../../core/services/toast.service';
import { apiErrorMessage } from '../../core/utils/http.utils';
import { EmptyStateComponent } from '../../shared/components/empty-state.component';
import { fieldError, markAllTouched } from '../../shared/components/form-utils';
import { IconComponent } from '../../shared/components/icon.component';
import { ModalComponent } from '../../shared/components/modal.component';
import { SpinnerComponent } from '../../shared/components/spinner.component';

type ActiveFilter = '' | 'true' | 'false';

// Os mesmos formatos que a API valida (os espaços são ignorados)
const IBAN = /^ *[A-Za-z]{2} *[0-9]{2}( *[A-Za-z0-9]){11,30} *$/;
const SWIFT = /^( *[A-Za-z0-9]){8}(( *[A-Za-z0-9]){3})? *$/;
const EXPRESS = /^[+0-9 ()-]{7,30}$/;
const ACCOUNT = /^[0-9A-Za-z .-]{4,40}$/;

@Component({
  selector: 'app-banks',
  imports: [ReactiveFormsModule, IconComponent, EmptyStateComponent, ModalComponent, SpinnerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './banks.component.html',
  styleUrl: './banks.component.scss',
})
export class BanksComponent implements OnInit {
  private readonly banks = inject(BanksService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly auth = inject(AuthService);
  protected readonly fieldError = fieldError;

  protected readonly list = signal<Bank[] | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly active = signal<ActiveFilter>('');
  protected readonly search = signal('');
  private readonly searchInput = new Subject<string>();

  /** undefined: fechado; null: novo banco; Bank: a editar. */
  protected readonly editing = signal<Bank | null | undefined>(undefined);
  protected readonly saving = signal(false);
  protected readonly formError = signal<string | null>(null);

  protected readonly filters: { value: ActiveFilter; label: string }[] = [
    { value: '', label: 'Todos' }, { value: 'true', label: 'Activos' }, { value: 'false', label: 'Desactivados' },
  ];

  protected readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],
    accountHolder: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    accountNumber: ['', [Validators.required, Validators.pattern(ACCOUNT)]],
    iban: ['', [Validators.required, Validators.maxLength(42), Validators.pattern(IBAN)]],
    swift: ['', [Validators.pattern(SWIFT)]],
    expressNumber: ['', [Validators.pattern(EXPRESS)]],
    notes: ['', [Validators.maxLength(300)]],
    active: [true],
  });

  ngOnInit() {
    this.searchInput.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef)).subscribe((t) => {
      this.search.set(t); this.load();
    });
    this.load();
  }

  load() {
    this.error.set(null);
    this.loading.set(true);
    this.banks.list({ page: 1, pageSize: 100, search: this.search().trim(), active: this.active() }).subscribe({
      next: (r) => { this.list.set(r.data); this.loading.set(false); },
      error: (e) => { this.loading.set(false); this.error.set(apiErrorMessage(e, 'Não foi possível carregar os bancos.')); },
    });
  }

  setActiveFilter(v: ActiveFilter) { this.active.set(v); this.load(); }
  onSearch(v: string) { this.searchInput.next(v); }
  protected filtered() { return !!this.search().trim() || this.active() !== ''; }

  /** "AO06004000001234567891015" → "AO06 0040 0000 1234 5678 9101 5". */
  protected iban(v: string) { return v.replace(/(.{4})/g, '$1 ').trim(); }

  open(b: Bank | null) {
    this.formError.set(null);
    this.form.reset({
      name: b?.name ?? '', accountHolder: b?.accountHolder ?? '', accountNumber: b?.accountNumber ?? '', iban: b ? this.iban(b.iban) : '',
      swift: b?.swift ?? '', expressNumber: b?.expressNumber ?? '', notes: b?.notes ?? '', active: b?.active ?? true,
    });
    this.editing.set(b);
  }

  save() {
    if (this.form.invalid) return markAllTouched(this.form);
    const v = this.form.getRawValue();
    const body: BankPayload = {
      name: v.name.trim(), accountHolder: v.accountHolder.trim(), accountNumber: v.accountNumber.trim(), iban: v.iban.trim(),
      swift: v.swift.trim() || null, expressNumber: v.expressNumber.trim() || null, notes: v.notes.trim() || null, active: v.active,
    };
    const current = this.editing();
    this.saving.set(true);
    (current ? this.banks.update(current.id, body) : this.banks.create(body)).subscribe({
      next: () => { this.saving.set(false); this.editing.set(undefined); this.toast.success(current ? 'Banco actualizado.' : 'Banco registado.'); this.load(); },
      error: (e) => { this.saving.set(false); this.formError.set(apiErrorMessage(e)); },
    });
  }

  toggle(b: Bank) {
    this.banks.setActive(b.id, !b.active).subscribe({
      next: () => { this.toast.success(b.active ? 'Banco desactivado: deixa de aparecer na app.' : 'Banco activado: já aparece na app.'); this.load(); },
      error: (e) => this.toast.error(apiErrorMessage(e)),
    });
  }

  async copyExpress(b: Bank) {
    try { await navigator.clipboard.writeText(b.expressNumber ?? ''); this.toast.success('Número do Express copiado.'); }
    catch { this.toast.error('Não foi possível copiar o número.'); }
  }

  async copyIban(b: Bank) {
    try { await navigator.clipboard.writeText(b.iban); this.toast.success('IBAN copiado.'); }
    catch { this.toast.error('Não foi possível copiar o IBAN.'); }
  }

  async remove(b: Bank) {
    const ok = await this.confirm.ask({
      title: `Eliminar o banco ${b.name}?`,
      message: `A conta ${this.iban(b.iban)} deixa de existir e de aparecer na app. Esta acção é permanente; para a esconder sem a perder, desactive-a.`,
      confirmLabel: 'Eliminar banco', danger: true,
    });
    if (!ok) return;
    this.banks.remove(b.id).subscribe({
      next: () => { this.toast.success('Banco eliminado.'); this.load(); },
      error: (e) => this.toast.error(apiErrorMessage(e)),
    });
  }
}
