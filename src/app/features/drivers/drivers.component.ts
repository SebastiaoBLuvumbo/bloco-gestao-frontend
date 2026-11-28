import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { CreditTransaction, Driver, Itinerary, Paginated, Purchase, Status } from '../../core/models/api.models';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { DriversService, ItinerariesService, PurchasesService } from '../../core/services/gestao.service';
import { ToastService } from '../../core/services/toast.service';
import { apiErrorMessage } from '../../core/utils/http.utils';
import { CREDIT_REASON, ITINERARY_STATUS, PURCHASE_STATUS, formatKz } from '../../core/utils/labels';
import { EmptyStateComponent } from '../../shared/components/empty-state.component';
import { fieldError, initials, markAllTouched } from '../../shared/components/form-utils';
import { IconComponent } from '../../shared/components/icon.component';
import { ModalComponent } from '../../shared/components/modal.component';
import { PaginationComponent } from '../../shared/components/pagination.component';
import { SpinnerComponent } from '../../shared/components/spinner.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge.component';

@Component({
  selector: 'app-drivers',
  imports: [DatePipe, ReactiveFormsModule, RouterLink, IconComponent, EmptyStateComponent, ModalComponent, PaginationComponent, SpinnerComponent, StatusBadgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './drivers.component.html',
  styleUrl: './drivers.component.scss',
})
export class DriversComponent implements OnInit {
  private readonly drivers = inject(DriversService);
  private readonly purchasesS = inject(PurchasesService);
  private readonly itinerariesS = inject(ItinerariesService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly auth = inject(AuthService);
  protected readonly initials = initials;
  protected readonly fieldError = fieldError;
  protected readonly creditReason = CREDIT_REASON;
  protected readonly purchaseStatus = PURCHASE_STATUS;
  protected readonly itineraryStatus = ITINERARY_STATUS;
  protected readonly formatKz = formatKz;

  protected readonly result = signal<Paginated<Driver> | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly page = signal(1);
  protected readonly search = signal('');
  protected readonly status = signal<'' | Status>('');
  private readonly searchInput = new Subject<string>();

  protected readonly editing = signal<Driver | null | undefined>(undefined);
  protected readonly saving = signal(false);
  protected readonly formError = signal<string | null>(null);
  protected readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    email: ['', [Validators.email, Validators.maxLength(160)]],
    phone: ['', [Validators.required, Validators.pattern(/^[+0-9 ()-]{7,30}$/)]],
    vehiclePlate: ['', [Validators.maxLength(20)]],
  });

  // Detalhes
  protected readonly viewing = signal<Driver | null>(null);
  protected readonly ledger = signal<CreditTransaction[] | null>(null);
  protected readonly driverPurchases = signal<Purchase[] | null>(null);
  protected readonly driverItineraries = signal<Itinerary[] | null>(null);
  protected readonly adjusting = signal(false);
  protected readonly adjust = this.fb.nonNullable.group({
    delta: [1, [Validators.required, Validators.pattern(/^-?\d+$/)]],
    note: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(200)]],
  });

  ngOnInit() {
    this.searchInput.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef)).subscribe((t) => {
      this.search.set(t); this.page.set(1); this.load();
    });
    this.load();
  }

  load() {
    this.loading.set(true);
    this.error.set(null);
    this.drivers.list({ page: this.page(), pageSize: 15, search: this.search().trim(), status: this.status() }).subscribe({
      next: (r) => { this.result.set(r); this.loading.set(false); },
      error: (e) => { this.error.set(apiErrorMessage(e, 'Não foi possível carregar os motoristas.')); this.loading.set(false); },
    });
  }

  onSearch(v: string) { this.searchInput.next(v); }
  setStatus(s: '' | Status) { this.status.set(s); this.page.set(1); this.load(); }
  goTo(p: number) { this.page.set(p); this.load(); }

  open(d: Driver | null) {
    this.formError.set(null);
    this.form.reset({ name: d?.name ?? '', email: d?.email ?? '', phone: d?.phone ?? '', vehiclePlate: d?.vehiclePlate ?? '' });
    this.editing.set(d);
  }

  save() {
    if (this.form.invalid) return markAllTouched(this.form);
    const v = this.form.getRawValue();
    const body = { name: v.name.trim(), email: v.email.trim() || null, phone: v.phone.trim(), vehiclePlate: v.vehiclePlate.trim() || null };
    const current = this.editing();
    this.saving.set(true);
    (current ? this.drivers.update(current.id, body) : this.drivers.create(body)).subscribe({
      next: ({ data }) => {
        this.saving.set(false); this.editing.set(undefined); this.load();
        this.toast.success(current ? 'Motorista actualizado.' : `${data.name} registado. Ao entrar na app com o email ${data.email ?? '(sem email)'}, a conta fica associada.`);
        if (this.viewing()?.id === data.id) this.viewing.set(data);
      },
      error: (e) => { this.saving.set(false); this.formError.set(apiErrorMessage(e)); },
    });
  }

  openDetails(d: Driver) {
    this.viewing.set(d);
    this.adjusting.set(false);
    this.ledger.set(null); this.driverPurchases.set(null); this.driverItineraries.set(null);
    this.drivers.credits(d.id, { page: 1, pageSize: 10 }).subscribe({ next: (r) => this.ledger.set(r.data), error: () => this.ledger.set([]) });
    this.purchasesS.list({ driverId: d.id, page: 1, pageSize: 5 }).subscribe({ next: (r) => this.driverPurchases.set(r.data), error: () => this.driverPurchases.set([]) });
    this.itinerariesS.list({ driverId: d.id, page: 1, pageSize: 5 }).subscribe({ next: (r) => this.driverItineraries.set(r.data), error: () => this.driverItineraries.set([]) });
  }

  saveAdjust() {
    const d = this.viewing();
    if (!d || this.adjust.invalid || Number(this.adjust.value.delta) === 0) return this.adjust.markAllAsTouched();
    const { delta, note } = this.adjust.getRawValue();
    this.drivers.adjust(d.id, Number(delta), note.trim()).subscribe({
      next: ({ data }) => { this.toast.success(`Créditos ajustados. Saldo: ${data.credits}.`); this.adjust.reset({ delta: 1, note: '' }); this.openDetails(data); this.load(); },
      error: (e) => this.toast.error(apiErrorMessage(e)),
    });
  }

  async toggleStatus(d: Driver) {
    const next: Status = d.status === 'active' ? 'inactive' : 'active';
    if (next === 'inactive') {
      const ok = await this.confirm.ask({ title: `Desactivar ${d.name}?`, message: 'O motorista deixa de poder usar a app (comprar pacotes e fazer itinerários) até ser activado.', confirmLabel: 'Desactivar' });
      if (!ok) return;
    }
    this.drivers.setStatus(d.id, next).subscribe({
      next: ({ data }) => { this.toast.success(next === 'active' ? 'Motorista activado.' : 'Motorista desactivado.'); this.load(); if (this.viewing()?.id === d.id) this.viewing.set(data); },
      error: (e) => this.toast.error(apiErrorMessage(e)),
    });
  }

  async remove(d: Driver) {
    const ok = await this.confirm.ask({ title: `Eliminar ${d.name}?`, message: 'Só é possível eliminar motoristas sem compras nem itinerários. Nos restantes casos, desactive-o.', confirmLabel: 'Eliminar', danger: true });
    if (!ok) return;
    this.drivers.remove(d.id).subscribe({
      next: () => { this.toast.success('Motorista eliminado.'); this.viewing.set(null); this.load(); },
      error: (e) => this.toast.error(apiErrorMessage(e)),
    });
  }
}
