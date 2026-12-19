import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { BlockRef, BuildingRef, AppUser, Itinerary, ItineraryStatus, Paginated } from '../../core/models/api.models';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { AppUsersService, ItinerariesService, SurveyDataService } from '../../core/services/gestao.service';
import { ToastService } from '../../core/services/toast.service';
import { apiErrorMessage } from '../../core/utils/http.utils';
import { ITINERARY_STATUS, PERIOD_LABELS, formatDistance, formatDuration, mapsLink, routeLink, planActive, tripMode } from '../../core/utils/labels';
import { EmptyStateComponent } from '../../shared/components/empty-state.component';
import { IconComponent } from '../../shared/components/icon.component';
import { ModalComponent } from '../../shared/components/modal.component';
import { PaginationComponent } from '../../shared/components/pagination.component';
import { RouteMapComponent } from '../../shared/components/route-map.component';
import { SpinnerComponent } from '../../shared/components/spinner.component';

interface Draft { id: string | null; name: string; userId: string; scheduledFor: string; notes: string; stops: BuildingRef[] }

@Component({
  selector: 'app-itineraries',
  imports: [DatePipe, IconComponent, EmptyStateComponent, ModalComponent, PaginationComponent, RouteMapComponent, SpinnerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './itineraries.component.html',
  styleUrl: './itineraries.component.scss',
})
export class ItinerariesComponent implements OnInit {
  private readonly itineraries = inject(ItinerariesService);
  private readonly appUsersS = inject(AppUsersService);
  private readonly survey = inject(SurveyDataService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly auth = inject(AuthService);
  protected readonly statusMeta = ITINERARY_STATUS;
  protected readonly mapsLink = mapsLink;
  protected readonly routeLink = routeLink;
  protected readonly distance = formatDistance;
  protected readonly duration = formatDuration;
  protected readonly tripMode = tripMode;
  protected readonly filters: ('' | ItineraryStatus)[] = ['', 'planned', 'in_progress', 'completed', 'cancelled'];

  /** ?utilizador=<id> filtra; ?novo=<id> abre a criação para esse utilizador. */
  readonly utilizador = input<string>();
  readonly novo = input<string>();

  protected readonly result = signal<Paginated<Itinerary> | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly page = signal(1);
  protected readonly status = signal<'' | ItineraryStatus>('');
  protected readonly source = signal('');
  protected readonly search = signal('');
  private readonly searchInput = new Subject<string>();

  protected readonly viewing = signal<Itinerary | null>(null);

  // Criação / edição
  protected readonly draft = signal<Draft | null>(null);
  protected readonly users = signal<AppUser[]>([]);
  protected readonly blocks = signal<BlockRef[]>([]);
  protected readonly results = signal<BuildingRef[]>([]);
  protected readonly bSearch = signal('');
  protected readonly bBlock = signal('');
  private readonly bSearchInput = new Subject<string>();
  protected readonly saving = signal(false);
  protected readonly formError = signal<string | null>(null);
  protected readonly selectedUser = computed(() => this.users().find((d) => d.id === this.draft()?.userId) ?? null);

  ngOnInit() {
    this.searchInput.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef)).subscribe((t) => {
      this.search.set(t); this.page.set(1); this.load();
    });
    this.bSearchInput.pipe(debounceTime(250), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef)).subscribe((t) => {
      this.bSearch.set(t); this.findBuildings();
    });
    this.load();
    if (this.novo()) this.openCreate(this.novo()!);
  }

  load() {
    this.loading.set(true);
    this.error.set(null);
    this.itineraries.list({ page: this.page(), pageSize: 15, status: this.status(), source: this.source(), search: this.search().trim(), userId: this.utilizador() }).subscribe({
      next: (r) => { this.result.set(r); this.loading.set(false); },
      error: (e) => { this.error.set(apiErrorMessage(e, 'Não foi possível carregar os itinerários.')); this.loading.set(false); },
    });
  }

  setStatus(s: '' | ItineraryStatus) { this.status.set(s); this.page.set(1); this.load(); }
  setSource(s: string) { this.source.set(s); this.page.set(1); this.load(); }
  onSearch(v: string) { this.searchInput.next(v); }
  goTo(p: number) { this.page.set(p); this.load(); }
  clearUserFilter() { this.router.navigate([], { queryParams: { utilizador: null } }).then(() => this.load()); }

  open(it: Itinerary) {
    this.itineraries.get(it.id).subscribe({ next: ({ data }) => this.viewing.set(data), error: (e) => this.toast.error(apiErrorMessage(e)) });
  }

  /** "de carro · 2,7 km · 9 min" (só nas rotas da app). */
  tripSummary(it: Itinerary) {
    if (!it.trip) return '';
    return [tripMode(it.trip.mode), it.trip.distanceMeters != null ? formatDistance(it.trip.distanceMeters) : null, it.trip.durationSeconds != null ? formatDuration(it.trip.durationSeconds) : null]
      .filter(Boolean).join(' · ');
  }
  credits(it: Itinerary) {
    if (it.coveredByPlan) return 'Nenhum (plano periódico)';
    return it.creditsUsed === 1 ? '1 crédito' : `${it.creditsUsed} créditos`;
  }
  protected readonly planActive = planActive;
  protected readonly periodLabels = PERIOD_LABELS;

  visited(it: Itinerary) { return it.stops.filter((s) => s.arrivedAt).length; }

  // ---------- criação / edição ----------
  private loadOptions() {
    this.appUsersS.all().subscribe({ next: (d) => this.users.set(d), error: () => this.users.set([]) });
    this.survey.blocks().subscribe({ next: (b) => this.blocks.set(b), error: () => this.blocks.set([]) });
    this.findBuildings();
  }

  openCreate(userId = '') {
    this.formError.set(null);
    this.draft.set({ id: null, name: '', userId, scheduledFor: '', notes: '', stops: [] });
    this.loadOptions();
    if (this.novo()) this.router.navigate([], { queryParams: { novo: null }, replaceUrl: true });
  }

  openEdit(it: Itinerary) {
    this.viewing.set(null);
    this.formError.set(null);
    const local = it.scheduledFor ? new Date(new Date(it.scheduledFor).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '';
    this.draft.set({
      id: it.id, name: it.name, userId: it.userId, scheduledFor: local, notes: it.notes ?? '',
      stops: it.stops.map((s) => ({ id: s.buildingId, name: s.name, blockId: '', blockCode: s.blockCode, latitude: s.latitude, longitude: s.longitude, floors: null, storeCount: 0 })),
    });
    this.loadOptions();
  }

  viewingUserName(d: Draft) {
    return this.result()?.data.find((i) => i.id === d.id)?.userName ?? this.users().find((x) => x.id === d.userId)?.name ?? '';
  }

  patch(p: Partial<Draft>) { this.draft.update((d) => (d ? { ...d, ...p } : d)); }
  onBuildingSearch(v: string) { this.bSearchInput.next(v); }
  setBlock(v: string) { this.bBlock.set(v); this.findBuildings(); }

  findBuildings() {
    this.survey.buildings({ page: 1, pageSize: 30, search: this.bSearch().trim(), blockId: this.bBlock() }).subscribe({
      next: (r) => this.results.set(r.data), error: () => this.results.set([]),
    });
  }

  isAdded(b: BuildingRef) { return !!this.draft()?.stops.some((s) => s.id === b.id); }
  add(b: BuildingRef) { if (!this.isAdded(b) && (this.draft()?.stops.length ?? 0) < 25) this.patch({ stops: [...this.draft()!.stops, b] }); }
  removeStop(i: number) { this.patch({ stops: this.draft()!.stops.filter((_, j) => j !== i) }); }
  move(i: number, dir: -1 | 1) {
    const s = [...this.draft()!.stops];
    const j = i + dir;
    if (j < 0 || j >= s.length) return;
    [s[i], s[j]] = [s[j], s[i]];
    this.patch({ stops: s });
  }

  previewStops() {
    return (this.draft()?.stops ?? []).filter((s) => s.latitude !== null && s.longitude !== null)
      .map((s) => ({ name: s.name, latitude: s.latitude!, longitude: s.longitude! }));
  }

  save() {
    const d = this.draft();
    if (!d) return;
    if (d.name.trim().length < 2) return this.formError.set('Dê um nome ao itinerário.');
    if (!d.id && !d.userId) return this.formError.set('Escolha o utilizador.');
    if (!d.stops.length) return this.formError.set('Acrescente pelo menos uma paragem.');
    const body = {
      name: d.name.trim(), stops: d.stops.map((s) => s.id), notes: d.notes.trim() || null,
      scheduledFor: d.scheduledFor ? new Date(d.scheduledFor).toISOString() : null,
    };
    this.saving.set(true);
    this.formError.set(null);
    (d.id ? this.itineraries.update(d.id, body) : this.itineraries.create({ ...body, userId: d.userId })).subscribe({
      next: ({ data }) => {
        this.saving.set(false); this.draft.set(null); this.load(); this.viewing.set(data);
        this.toast.success(d.id ? 'Itinerário actualizado.' : `Itinerário criado para ${data.userName}: foi usado 1 crédito.`);
      },
      error: (e) => { this.saving.set(false); this.formError.set(apiErrorMessage(e)); },
    });
  }

  async cancel(it: Itinerary) {
    const ok = await this.confirm.ask({
      title: `Cancelar o itinerário ${it.name}?`,
      message: it.status === 'planned' ? 'Ainda não começou: o crédito é devolvido ao utilizador.' : 'Já está em curso: o crédito não é devolvido.',
      confirmLabel: 'Cancelar itinerário', danger: true,
    });
    if (!ok) return;
    this.itineraries.cancel(it.id).subscribe({
      next: ({ data }) => { this.viewing.set(data); this.load(); this.toast.success(data.creditRefunded ? 'Itinerário cancelado; crédito devolvido.' : 'Itinerário cancelado.'); },
      error: (e) => this.toast.error(apiErrorMessage(e)),
    });
  }
}
