import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Dashboard, ItineraryStatus } from '../../core/models/api.models';
import { AuthService } from '../../core/services/auth.service';
import { DashboardService } from '../../core/services/gestao.service';
import { apiErrorMessage } from '../../core/utils/http.utils';
import { ITINERARY_STATUS, formatKz, packageSummary } from '../../core/utils/labels';
import { EmptyStateComponent } from '../../shared/components/empty-state.component';
import { IconComponent } from '../../shared/components/icon.component';
import { SpinnerComponent } from '../../shared/components/spinner.component';
import { TimeAgoPipe } from '../../shared/components/time-ago.pipe';

@Component({
  selector: 'app-dashboard',
  imports: [DecimalPipe, RouterLink, IconComponent, EmptyStateComponent, SpinnerComponent, TimeAgoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
})
export class DashboardComponent implements OnInit {
  private readonly service = inject(DashboardService);
  protected readonly auth = inject(AuthService);
  protected readonly formatKz = formatKz;
  protected readonly packageSummary = packageSummary;
  protected readonly statusMeta = ITINERARY_STATUS;
  protected readonly order: ItineraryStatus[] = ['planned', 'in_progress', 'completed', 'cancelled'];

  protected readonly d = signal<Dashboard | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly loading = signal(true);
  protected readonly itTotal = computed(() => { const i = this.d()?.itineraries; return i ? this.order.reduce((s, k) => s + i[k], 0) : 0; });

  ngOnInit() { this.load(); }

  load() {
    this.loading.set(true);
    this.error.set(null);
    this.service.get().subscribe({
      next: (d) => { this.d.set(d); this.loading.set(false); },
      error: (e) => { this.error.set(apiErrorMessage(e, 'Não foi possível carregar o Dashboard.')); this.loading.set(false); },
    });
  }

  protected openComplaints(d: Dashboard) { return d.feedback.complaints.open + d.feedback.complaints.in_review; }

  protected share(n: number) { return this.itTotal() ? (n / this.itTotal()) * 100 : 0; }
}
