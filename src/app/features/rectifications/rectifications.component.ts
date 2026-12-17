import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { Paginated, Rectification, ReviewStatus } from '../../core/models/api.models';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { RectificationsService } from '../../core/services/gestao.service';
import { ToastService } from '../../core/services/toast.service';
import { apiErrorMessage } from '../../core/utils/http.utils';
import { statusQuery } from '../../core/utils/status-query';
import { REVIEW_STATUS, distanceMeters, mapsLink } from '../../core/utils/labels';
import { EmptyStateComponent } from '../../shared/components/empty-state.component';
import { IconComponent } from '../../shared/components/icon.component';
import { ModalComponent } from '../../shared/components/modal.component';
import { PaginationComponent } from '../../shared/components/pagination.component';
import { RouteMapComponent } from '../../shared/components/route-map.component';
import { SpinnerComponent } from '../../shared/components/spinner.component';

/** Retificações de edifícios sugeridas pelos utilizadores; aprovar aplica-as ao levantamento oficial. */
@Component({
  selector: 'app-rectifications',
  imports: [DatePipe, DecimalPipe, IconComponent, EmptyStateComponent, ModalComponent, PaginationComponent, RouteMapComponent, SpinnerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './rectifications.component.html',
  styleUrl: './rectifications.component.scss',
})
export class RectificationsComponent implements OnInit {
  private readonly rectifications = inject(RectificationsService);
  private readonly toast = inject(ToastService);
  private readonly confirmS = inject(ConfirmService);
  protected readonly auth = inject(AuthService);
  protected readonly meta = REVIEW_STATUS;
  protected readonly mapsLink = mapsLink;
  protected readonly labels: Record<ReviewStatus, string> = { pending: 'Pendentes', approved: 'Aprovadas', rejected: 'Rejeitadas' };
  protected readonly filters: ('' | ReviewStatus)[] = ['pending', 'approved', 'rejected', ''];

  protected readonly result = signal<Paginated<Rectification> | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly page = signal(1);
  protected readonly status = signal<'' | ReviewStatus>('pending');
  /** ?status=<estado> abre a lista já filtrada (ex.: a partir do sino de notificações). */
  readonly statusParam = input<string | undefined>(undefined, { alias: 'status' });
  private readonly statusFromUrl = statusQuery(this.statusParam, this.filters, this.status, (s) => this.setStatus(s));

  protected readonly viewing = signal<Rectification | null>(null);
  protected readonly lat = signal('');
  protected readonly lon = signal('');
  protected readonly floors = signal('');
  protected readonly rejecting = signal(false);
  protected readonly reason = signal('');
  protected readonly busy = signal(false);

  /** Pontos para o mini-mapa: 1 = posição actual, 2 = posição proposta. */
  protected readonly mapStops = computed(() => {
    const r = this.viewing();
    if (!r) return [];
    const out = [];
    if (r.building.latitude != null && r.building.longitude != null) out.push({ name: 'Posição actual', latitude: r.building.latitude, longitude: r.building.longitude, arrivedAt: 'x' });
    const la = Number(this.lat()), lo = Number(this.lon());
    if (this.lat() && this.lon() && !isNaN(la) && !isNaN(lo)) out.push({ name: 'Posição proposta', latitude: la, longitude: lo, arrivedAt: null });
    return out;
  });

  ngOnInit() {
    const requested = this.statusFromUrl.initial();
    if (requested) this.status.set(requested);
    this.load();
  }

  load() {
    this.loading.set(true);
    this.rectifications.list({ page: this.page(), pageSize: 15, status: this.status() }).subscribe({
      next: (r) => { this.result.set(r); this.loading.set(false); this.error.set(null); },
      error: (e) => { this.error.set(apiErrorMessage(e, 'Não foi possível carregar as retificações.')); this.loading.set(false); },
    });
  }

  setStatus(s: '' | ReviewStatus) { this.status.set(s); this.page.set(1); this.load(); this.statusFromUrl.release(s); }
  goTo(p: number) { this.page.set(p); this.load(); }

  open(r: Rectification) {
    const v = r.applied ?? r.proposed;
    this.lat.set(v.latitude != null ? String(v.latitude) : '');
    this.lon.set(v.longitude != null ? String(v.longitude) : '');
    this.floors.set(v.floors != null ? String(v.floors) : '');
    this.rejecting.set(false);
    this.reason.set('');
    this.viewing.set(r);
  }

  /** Distância entre a posição actual e a proposta (metros). */
  shift(r: Rectification) {
    if (r.building.latitude == null || r.building.longitude == null || r.proposed.latitude == null || r.proposed.longitude == null) return null;
    return distanceMeters(r.building as { latitude: number; longitude: number }, r.proposed as { latitude: number; longitude: number });
  }

  summary(r: Rectification) {
    const parts: string[] = [];
    if (r.proposed.latitude != null) {
      const d = this.shift(r);
      parts.push(d === null ? 'coordenadas novas' : `posição ${d} m ao lado`);
    }
    if (r.proposed.floors != null) parts.push(`pisos ${r.building.floors ?? '?'} → ${r.proposed.floors}`);
    return parts.join(' · ');
  }

  async approve(r: Rectification) {
    const body: { latitude?: number | null; longitude?: number | null; floors?: number | null } = {};
    if (this.lat() || this.lon()) {
      const la = Number(this.lat()), lo = Number(this.lon());
      if (!this.lat() || !this.lon() || isNaN(la) || isNaN(lo)) { this.toast.error('Indique a latitude e a longitude em conjunto (números).'); return; }
      body.latitude = la; body.longitude = lo;
    } else { body.latitude = null; body.longitude = null; }
    if (this.floors()) {
      const f = Number(this.floors());
      if (!Number.isInteger(f) || f < 0 || f > 200) { this.toast.error('Número de pisos inválido.'); return; }
      body.floors = f;
    } else body.floors = null;
    const ok = await this.confirmS.ask({
      title: `Aplicar a retificação ao edifício ${r.building.name}?`,
      message: 'Os dados oficiais do levantamento são alterados (coordenadas e/ou pisos). A alteração fica registada no histórico do Levantamento.',
      confirmLabel: 'Aprovar e aplicar',
    });
    if (!ok) return;
    this.busy.set(true);
    this.rectifications.approve(r.id, body).subscribe({
      next: ({ data }) => { this.busy.set(false); this.viewing.set(data); this.load(); this.toast.success(`Retificação aplicada ao edifício ${data.building.name}.`); },
      error: (e) => { this.busy.set(false); this.toast.error(apiErrorMessage(e)); },
    });
  }

  reject(r: Rectification) {
    if (this.reason().trim().length < 3) return;
    this.busy.set(true);
    this.rectifications.reject(r.id, this.reason().trim()).subscribe({
      next: ({ data }) => { this.busy.set(false); this.viewing.set(data); this.load(); this.toast.success('Retificação rejeitada.'); },
      error: (e) => { this.busy.set(false); this.toast.error(apiErrorMessage(e)); },
    });
  }
}
