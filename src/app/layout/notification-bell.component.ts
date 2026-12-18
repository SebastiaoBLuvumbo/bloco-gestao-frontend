import { ChangeDetectionStrategy, Component, ElementRef, HostListener, computed, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NotificationSoundService } from '../core/services/notification-sound.service';
import { NOTIFICATION_TARGETS, NotificationKey, NotificationsService } from '../core/services/notifications.service';
import { IconComponent, IconName } from '../shared/components/icon.component';
import { TimeAgoPipe } from '../shared/components/time-ago.pipe';

const ICONS: Record<NotificationKey, IconName> = {
  purchases: 'receipt', companies: 'building', complaints: 'message', suggestions: 'lightbulb', rectifications: 'pin', users: 'user-plus',
};

/** Sino do cabeçalho: o que está à espera de uma decisão da equipa e as contas novas, com atalho para cada lista. */
@Component({
  selector: 'app-notification-bell',
  imports: [RouterLink, IconComponent, TimeAgoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button #trigger type="button" class="icon-btn bell" [class.on]="open()" (click)="toggle()"
            aria-controls="painel-notificacoes" [attr.aria-expanded]="open()" [attr.aria-label]="label()">
      <app-icon name="bell" [size]="20" />
      @if (n.total() > 0) { <span class="badge" aria-hidden="true">{{ n.total() > 99 ? '99+' : n.total() }}</span> }
    </button>

    @if (open()) {
      <section id="painel-notificacoes" class="pop" aria-label="Notificações">
        <header>
          <h2>Notificações</h2>
          @if (n.total() > 0) { <span class="subtle">{{ n.total() }} {{ n.total() === 1 ? 'aviso' : 'avisos' }}</span> }
        </header>

        @if (n.summary()) {
          @if (n.pending().length) {
            <ul>
              @for (item of n.pending(); track item.key) {
                <li>
                  <a [routerLink]="targets[item.key].path" [queryParams]="targets[item.key].status ? { status: targets[item.key].status } : null" (click)="pick(item.key)">
                    <span class="ic" [class.new]="item.key === 'users'"><app-icon [name]="icons[item.key]" [size]="17" /></span>
                    <span class="txt">
                      <strong>{{ item.label }}</strong>
                      @if (item.latestAt) { <span class="subtle">{{ item.latestAt | timeAgo }}</span> }
                    </span>
                    <span class="num">{{ item.count }}</span>
                  </a>
                </li>
              }
            </ul>
          } @else {
            <p class="none"><app-icon name="check" [size]="18" /> Nada por decidir nem contas novas</p>
          }
        } @else if (n.failed()) {
          <p class="none muted">Não foi possível obter as notificações. Voltamos a tentar dentro de um minuto.</p>
        } @else {
          <div class="loading" role="status"><span class="sr-only">A carregar…</span><span class="skeleton" style="width: 72%"></span><span class="skeleton" style="width: 48%"></span></div>
        }

        @if (sound.supported) {
          <footer>
            <button type="button" class="btn btn-ghost alerts" [attr.aria-pressed]="sound.enabled()" (click)="sound.toggle()">
              <app-icon [name]="sound.enabled() ? 'volume' : 'volume-off'" [size]="15" />
              {{ sound.enabled() ? 'Som dos avisos ligado' : 'Som dos avisos desligado' }}
            </button>
          </footer>
        }
        @switch (n.desktopPermission()) {
          @case ('default') {
            <footer>
              <button type="button" class="btn btn-ghost alerts" (click)="n.enableDesktopAlerts()">
                <app-icon name="bell" [size]="15" /> Activar alertas no ambiente de trabalho
              </button>
            </footer>
          }
          @case ('granted') { <footer class="hint">Alertas no ambiente de trabalho activos.</footer> }
          @case ('denied') { <footer class="hint">Os alertas no ambiente de trabalho estão bloqueados nas definições do browser.</footer> }
        }
      </section>
    }
  `,
  styles: `
    :host { position: relative; display: inline-flex; }
    .bell { position: relative; width: 38px; height: 38px; border-radius: 999px; }
    .bell.on { background: var(--canvas); color: var(--text); }
    .badge {
      position: absolute; top: 1px; right: 0; min-width: 18px; height: 18px; padding: 0 4px;
      display: grid; place-items: center; border-radius: 999px; border: 2px solid var(--surface);
      background: var(--danger); color: #fff; font-size: 10.5px; font-weight: 700; line-height: 1; font-variant-numeric: tabular-nums;
    }

    .pop {
      position: absolute; right: 0; top: calc(100% + 8px); z-index: 60; width: 340px;
      background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-lg);
      box-shadow: var(--shadow-pop); animation: rise 140ms ease-out;
    }
    header { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; padding: 14px 16px 12px; border-bottom: 1px solid var(--border); }
    h2 { font-size: 14.5px; }
    header .subtle { font-size: 12.5px; }

    ul { list-style: none; padding: 6px; display: grid; gap: 2px; }
    li a { display: flex; align-items: center; gap: 12px; padding: 10px; border-radius: var(--radius); color: var(--text); }
    li a:hover { background: var(--canvas); text-decoration: none; }
    .ic { display: grid; place-items: center; flex-shrink: 0; width: 34px; height: 34px; border-radius: 50%; background: var(--warn-soft); color: var(--warn-ink); }
    .ic.new { background: var(--accent-soft); color: var(--accent-ink); }
    .txt { flex: 1; min-width: 0; display: grid; line-height: 1.35; }
    .txt strong { font-size: 13.5px; font-weight: 580; }
    .txt .subtle { font-size: 12.5px; margin-left: 0; }
    .num {
      display: grid; place-items: center; min-width: 26px; height: 24px; padding: 0 8px; border-radius: 999px;
      background: var(--accent-soft); color: var(--accent-ink); font-weight: 650; font-size: 13px; font-variant-numeric: tabular-nums;
    }

    .none { display: flex; align-items: center; gap: 8px; padding: 22px 16px; font-size: 14px; color: var(--text-2); line-height: 1.45; }
    .none app-icon { color: var(--accent); }
    .loading { display: grid; gap: 10px; padding: 22px 16px; }

    footer { padding: 6px; border-top: 1px solid var(--border); }
    footer.hint { padding: 10px 16px; font-size: 12.5px; color: var(--text-3); line-height: 1.45; }
    .alerts { width: 100%; height: 36px; padding: 0 10px; justify-content: flex-start; font-size: 13px; }

    @keyframes rise { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: none; } }
    @media (prefers-reduced-motion: reduce) { .pop { animation: none; } }
    /* Ecrãs estreitos: o painel ocupa a largura do cabeçalho */
    @media (max-width: 560px) {
      :host { position: static; }
      .pop { left: 12px; right: 12px; width: auto; top: calc(100% - 4px); }
    }
  `,
})
export class NotificationBellComponent {
  protected readonly n = inject(NotificationsService);
  protected readonly sound = inject(NotificationSoundService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  protected readonly targets = NOTIFICATION_TARGETS;
  protected readonly icons = ICONS;
  protected readonly open = signal(false);
  protected readonly label = computed(() => {
    const total = this.n.total();
    return total > 0 ? `Notificações: ${total} ${total === 1 ? 'aviso' : 'avisos'}` : 'Notificações';
  });

  toggle() {
    this.open.update((v) => !v);
    // Ao abrir, mostra números frescos (sem repetir se o último pedido foi há segundos)
    if (this.open()) this.n.refresh();
  }

  close() {
    this.open.set(false);
  }

  /** Escolheu um contador: fecha o painel e, nas contas novas, a lista de utilizadores marca-as como vistas. */
  pick(key: NotificationKey) {
    this.close();
    this.n.opened(key);
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent) {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) this.close();
  }

  @HostListener('document:keydown.escape')
  onEscape() {
    if (!this.open()) return;
    this.close();
    this.trigger().nativeElement.focus();
  }
}
