import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { Activity, ActivityEntity, Paginated } from '../../core/models/api.models';
import { ActivitiesService } from '../../core/services/activities.service';
import { apiErrorMessage } from '../../core/utils/http.utils';
import { EmptyStateComponent } from '../../shared/components/empty-state.component';
import { IconComponent, IconName } from '../../shared/components/icon.component';
import { PaginationComponent } from '../../shared/components/pagination.component';
import { TimeAgoPipe } from '../../shared/components/time-ago.pipe';

const TYPES: { value: '' | ActivityEntity; label: string }[] = [
  { value: '', label: 'Todas' },
  { value: 'purchase', label: 'Compras' },
  { value: 'itinerary', label: 'Itinerários' },
  { value: 'user', label: 'Utilizadores' },
  { value: 'company', label: 'Empresas' },
  { value: 'package', label: 'Pacotes' },
  { value: 'bank', label: 'Bancos' },
  { value: 'complaint', label: 'Reclamações' },
  { value: 'suggestion', label: 'Sugestões' },
  { value: 'rectification', label: 'Retificações' },
  { value: 'auth', label: 'Sessões' },
  { value: 'settings', label: 'Definições' },
];

const TYPE_ICON: Record<ActivityEntity, IconName> = {
  purchase: 'receipt', itinerary: 'route', user: 'car', company: 'building', package: 'package', bank: 'bank', complaint: 'alert', suggestion: 'lightbulb', rectification: 'building', auth: 'logout', settings: 'settings',
};

@Component({
  selector: 'app-activities',
  imports: [DatePipe, IconComponent, EmptyStateComponent, PaginationComponent, TimeAgoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="panel">
      <div class="toolbar">
        <label class="search">
          <span class="sr-only">Pesquisar actividades</span>
          <app-icon name="search" [size]="16" />
          <input class="input" type="search" placeholder="Pesquisar na descrição ou pessoa"
                 [value]="search()" (input)="searchInput.next($any($event.target).value)" />
        </label>
        <div class="segmented" role="group" aria-label="Filtrar por tipo">
          @for (t of types; track t.value) {
            <button type="button" [attr.aria-pressed]="type() === t.value" (click)="setType(t.value)">{{ t.label }}</button>
          }
        </div>
      </div>

      @if (error()) {
        <app-empty-state icon="alert" title="Não foi possível carregar o histórico" [message]="error()!">
          <button type="button" class="btn" (click)="load()">Tentar novamente</button>
        </app-empty-state>
      } @else {
        <div class="table-wrap">
          <table class="data" [class.loading]="loading() && result()">
            <thead>
              <tr>
                <th scope="col">Data</th>
                <th scope="col">Actividade</th>
                <th scope="col">Por</th>
              </tr>
            </thead>
            <tbody>
              @if (!result() && loading()) {
                @for (i of [1, 2, 3, 4, 5]; track i) {
                  <tr>@for (c of [1, 2, 3]; track c) { <td><span class="skeleton"></span></td> }</tr>
                }
              }
              @for (a of result()?.data ?? []; track a.id) {
                <tr>
                  <td class="when">
                    <span class="num">{{ a.createdAt | date: 'dd/MM/y, HH:mm' }}</span>
                    <span class="subtle">{{ a.createdAt | timeAgo }}</span>
                  </td>
                  <td>
                    <div class="what">
                      <span class="type-icon" [attr.title]="label(a.entityType)"><app-icon [name]="icon(a.entityType)" [size]="15" /></span>
                      <span>{{ a.description }}</span>
                    </div>
                  </td>
                  <td>{{ a.actorName }}@if (a.actorKind === 'user') { <span class="subtle"> (utilizador, app)</span> }</td>
                </tr>
              }
            </tbody>
          </table>
          @if (result(); as r) {
            @if (r.meta.total === 0) {
              <app-empty-state icon="history" [title]="search() || type() ? 'Nenhuma actividade encontrada' : 'Ainda sem actividade registada'"
                               [message]="search() || type() ? 'Experimente outro filtro.' : 'As acções da equipa e dos utilizadores ficam registadas aqui.'" />
            }
          }
        </div>
        @if (result(); as r) { @if (r.meta.total > 0) { <app-pagination [meta]="r.meta" (pageChange)="goTo($event)" /> } }
      }
    </section>
  `,
  styles: `
    .when { white-space: nowrap; width: 1%; }
    .when span { display: block; }
    .when .subtle { font-size: 12.5px; }
    .what { display: flex; align-items: center; gap: 12px; min-width: 260px; }
    .type-icon { display: grid; place-items: center; width: 30px; height: 30px; flex-shrink: 0; border-radius: 50%; background: var(--canvas); color: var(--text-2); }
  `,
})
export class ActivitiesComponent implements OnInit {
  private readonly activities = inject(ActivitiesService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly types = TYPES;
  protected readonly result = signal<Paginated<Activity> | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly page = signal(1);
  protected readonly search = signal('');
  protected readonly type = signal<'' | ActivityEntity>('');
  protected readonly searchInput = new Subject<string>();

  ngOnInit() {
    this.searchInput.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef)).subscribe((term) => {
      this.search.set(term);
      this.page.set(1);
      this.load();
    });
    this.load();
  }

  load() {
    this.loading.set(true);
    this.error.set(null);
    this.activities.list({ page: this.page(), pageSize: 20, search: this.search().trim(), entityType: this.type() }).subscribe({
      next: (r) => {
        this.result.set(r);
        this.loading.set(false);
      },
      error: (e) => {
        this.error.set(apiErrorMessage(e, 'Não foi possível carregar o histórico.'));
        this.loading.set(false);
      },
    });
  }

  setType(value: '' | ActivityEntity) {
    this.type.set(value);
    this.page.set(1);
    this.load();
  }

  goTo(page: number) {
    this.page.set(page);
    this.load();
  }

  protected icon(type: ActivityEntity): IconName {
    return TYPE_ICON[type] ?? 'history';
  }

  protected label(type: ActivityEntity): string {
    return TYPES.find((t) => t.value === type)?.label ?? type;
  }
}
