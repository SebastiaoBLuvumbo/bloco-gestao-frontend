import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export interface MapStop { name: string; latitude: number; longitude: number; arrivedAt?: string | null }

/**
 * Mini-mapa do itinerário em SVG (sem serviços externos): posição relativa das paragens,
 * pela ordem da rota. Paragens já visitadas aparecem preenchidas.
 */
@Component({
  selector: 'app-route-map',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (points().length) {
      <svg [attr.viewBox]="'0 0 ' + W + ' ' + H" role="img" [attr.aria-label]="'Mapa com ' + points().length + ' paragens'">
        <rect x="0" y="0" [attr.width]="W" [attr.height]="H" rx="10" class="bg" />
        <polyline [attr.points]="line()" class="route" />
        @for (p of points(); track $index) {
          <g [attr.transform]="'translate(' + p.x + ',' + p.y + ')'">
            <circle r="11" [class.visited]="p.visited" class="stop"><title>{{ p.name }}</title></circle>
            <text text-anchor="middle" dy="4" [class.visited]="p.visited">{{ $index + 1 }}</text>
          </g>
        }
      </svg>
      @if (legend()) { <p class="legend"><span class="dot visited"></span> visitada <span class="dot"></span> por visitar</p> }
    }
  `,
  styles: `
    svg { width: 100%; height: auto; display: block; }
    .bg { fill: var(--canvas); }
    .route { fill: none; stroke: var(--accent); stroke-width: 2.5; stroke-dasharray: 6 5; stroke-linecap: round; opacity: .7; }
    .stop { fill: var(--surface); stroke: var(--accent); stroke-width: 2.5; }
    .stop.visited { fill: var(--accent); }
    text { font: 600 11px var(--font); fill: var(--accent-ink); }
    text.visited { fill: #fff; }
    .legend { display: flex; align-items: center; gap: 6px; margin-top: 6px; font-size: 12px; color: var(--text-3); }
    .dot { width: 10px; height: 10px; border-radius: 50%; border: 2px solid var(--accent); display: inline-block; margin-left: 8px; }
    .dot.visited { background: var(--accent); margin-left: 0; }
  `,
})
export class RouteMapComponent {
  readonly stops = input.required<MapStop[]>();
  /** Legenda "visitada / por visitar" (itinerários). */
  readonly legend = input(true);
  readonly W = 360;
  readonly H = 220;

  protected readonly points = computed(() => {
    const s = this.stops();
    if (!s.length) return [];
    const k = Math.cos(((s.reduce((a, p) => a + p.latitude, 0) / s.length) * Math.PI) / 180); // escala da longitude
    const xs = s.map((p) => p.longitude * k);
    const ys = s.map((p) => -p.latitude);
    const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const pad = 26;
    const span = Math.max(maxX - minX, maxY - minY) || 1;
    const scale = Math.min((this.W - 2 * pad) / span, (this.H - 2 * pad) / span);
    const offX = (this.W - (maxX - minX) * scale) / 2;
    const offY = (this.H - (maxY - minY) * scale) / 2;
    return s.map((p, i) => ({
      x: Math.round(offX + (xs[i] - minX) * scale), y: Math.round(offY + (ys[i] - minY) * scale),
      name: p.name, visited: !!p.arrivedAt,
    }));
  });

  protected readonly line = computed(() => this.points().map((p) => `${p.x},${p.y}`).join(' '));
}
