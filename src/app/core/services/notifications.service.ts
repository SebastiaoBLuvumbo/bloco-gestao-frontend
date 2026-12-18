import { HttpClient, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { DestroyRef, Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, Subscription, map, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';
import { NotificationSoundService } from './notification-sound.service';
import { PageTitleStrategy } from './page-title.strategy';
import { ToastService } from './toast.service';

export type NotificationKey = 'purchases' | 'companies' | 'complaints' | 'suggestions' | 'rectifications' | 'users';

/** Um contador do resumo: quantos pedidos esperam decisão (ou contas novas por ver) e quando chegou o mais recente. */
export interface NotificationItem {
  key: NotificationKey;
  label: string;
  count: number;
  latestAt: string | null;
}

/** GET /notifications/summary — só traz as chaves que o membro da equipa pode ver. */
export interface NotificationsSummary {
  total: number;
  items: NotificationItem[];
}

/** Lista que cada contador abre (já filtrada pelo estado pendente, quando há) e como se anuncia um pedido novo. */
export const NOTIFICATION_TARGETS: Record<NotificationKey, { path: string; status?: string; one: string; many: string }> = {
  purchases: { path: '/compras', status: 'pending_validation', one: 'Novo comprovativo por validar', many: 'novos comprovativos por validar' },
  companies: { path: '/empresas', status: 'pending', one: 'Nova empresa por aprovar', many: 'novas empresas por aprovar' },
  complaints: { path: '/reclamacoes', status: 'open', one: 'Nova reclamação por responder', many: 'novas reclamações por responder' },
  suggestions: { path: '/sugestoes', status: 'pending', one: 'Nova sugestão por decidir', many: 'novas sugestões por decidir' },
  rectifications: { path: '/retificacoes', status: 'pending', one: 'Nova retificação por decidir', many: 'novas retificações por decidir' },
  // Contas criadas na app desde a última vez que o membro abriu a lista de utilizadores
  users: { path: '/utilizadores', one: 'Nova conta criada na app', many: 'novas contas criadas na app' },
};

const POLL_MS = 60_000;
/** Intervalo mínimo entre pedidos feitos ao voltar o foco à janela ou ao abrir o painel. */
const MIN_GAP_MS = 5_000;

export type DesktopPermission = NotificationPermission | 'unsupported';

function desktopPermission(): DesktopPermission {
  return typeof window !== 'undefined' && 'Notification' in window && window.isSecureContext ? Notification.permission : 'unsupported';
}

/**
 * Pedidos à espera de uma decisão da equipa (comprovativos, empresas, reclamações, sugestões, retificações)
 * e contas novas criadas na app.
 * Com sessão iniciada, pede o resumo ao entrar, a cada minuto e quando a janela volta a ter foco;
 * avisa (toast, som e, com o separador escondido, notificação do sistema) quando um contador sobe.
 */
@Injectable({ providedIn: 'root' })
export class NotificationsService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly pageTitle = inject(PageTitleStrategy);
  private readonly sound = inject(NotificationSoundService);
  private readonly url = `${environment.apiUrl}/notifications/summary`;

  /** Último resumo recebido (null até ao primeiro pedido com sucesso). */
  readonly summary = signal<NotificationsSummary | null>(null);
  /** O último pedido falhou (sem rede, API indisponível…). */
  readonly failed = signal(false);
  /** Permissão do browser para notificações do sistema. */
  readonly desktopPermission = signal<DesktopPermission>(desktopPermission());
  /** Contadores com pedidos à espera (só os que o backoffice sabe abrir). */
  readonly pending = computed(() => (this.summary()?.items ?? []).filter((i) => Object.hasOwn(NOTIFICATION_TARGETS, i.key) && i.count > 0));
  readonly total = computed(() => this.pending().reduce((sum, i) => sum + i.count, 0));
  /** Sobe sempre que se abre a lista das contas novas pelo sino; a página, se já estiver aberta, recarrega. */
  readonly usersOpened = signal(0);

  private readonly signedIn = computed(() => this.auth.admin() !== null);
  private running = false;
  private timer: ReturnType<typeof setInterval> | null = null;
  private soon: ReturnType<typeof setTimeout> | null = null;
  private request: Subscription | null = null;
  private inFlight = false;
  private again = false;
  private lastRequestAt = 0;

  constructor() {
    // Só há pedidos com o perfil da equipa carregado; terminar a sessão pára tudo
    effect(() => {
      const on = this.signedIn();
      untracked(() => (on ? this.start() : this.stop()));
    });
    effect(() => this.pageTitle.badge.set(this.total()));
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  /** Pede o resumo à API. Sem `force`, não repete se o último pedido foi há poucos segundos. */
  refresh(force = false) {
    if (!this.running) return;
    if (this.inFlight) {
      this.again ||= force;
      return;
    }
    if (!force && Date.now() - this.lastRequestAt < MIN_GAP_MS) return;
    this.inFlight = true;
    this.lastRequestAt = Date.now();
    this.request = this.http.get<{ data: NotificationsSummary }>(this.url).subscribe({
      next: ({ data }) => {
        this.done();
        this.failed.set(false);
        this.apply(data);
      },
      // Sem rede ou API indisponível: fica calado e tenta no próximo ciclo
      error: () => {
        this.done();
        this.failed.set(true);
      },
    });
  }

  /** Depois de uma decisão (aprovar, rejeitar…), actualiza os contadores sem esperar pelo minuto seguinte. */
  refreshSoon() {
    if (!this.running) return;
    if (this.soon) clearTimeout(this.soon);
    this.soon = setTimeout(() => {
      this.soon = null;
      this.refresh(true);
    }, 800);
  }

  /** Pede ao browser autorização para notificações do sistema (só a pedido do utilizador). */
  async enableDesktopAlerts() {
    if (desktopPermission() === 'unsupported') return;
    try {
      await Notification.requestPermission();
    } catch {
      /* browser sem suporte para o pedido */
    }
    this.desktopPermission.set(desktopPermission());
    if (this.desktopPermission() === 'granted') this.toast.success('Alertas no ambiente de trabalho activados.');
  }

  /** Abre a lista do contador, já filtrada pelo estado pendente. */
  open(key: NotificationKey) {
    const target = NOTIFICATION_TARGETS[key];
    this.opened(key);
    return this.router.navigate([target.path], { queryParams: target.status ? { status: target.status } : {} });
  }

  /** Um contador foi aberto (pelo sino ou por uma notificação do sistema). */
  opened(key: NotificationKey) {
    if (key === 'users') this.usersOpened.update((n) => n + 1);
  }

  /** A lista de utilizadores foi aberta: as contas novas deixam de contar. Devolve quando tinham sido vistas antes. */
  markUsersSeen(): Observable<string | null> {
    return this.http
      .post<{ data: { previousSeenAt: string | null } }>(`${environment.apiUrl}/notifications/users/seen`, {})
      .pipe(map(({ data }) => data.previousSeenAt));
  }

  private start() {
    if (this.running) return;
    this.running = true;
    this.timer = setInterval(() => this.refresh(true), POLL_MS);
    window.addEventListener('focus', this.onFocus);
    this.refresh(true);
  }

  private stop() {
    this.running = false;
    if (this.timer) clearInterval(this.timer);
    if (this.soon) clearTimeout(this.soon);
    this.timer = this.soon = null;
    if (typeof window !== 'undefined') window.removeEventListener('focus', this.onFocus);
    this.request?.unsubscribe();
    this.request = null;
    this.inFlight = this.again = false;
    this.summary.set(null);
    this.failed.set(false);
  }

  private readonly onFocus = () => {
    this.desktopPermission.set(desktopPermission());
    this.refresh();
  };

  private done() {
    this.inFlight = false;
    this.request = null;
    if (this.again) {
      this.again = false;
      this.refresh(true);
    }
  }

  private apply(data: NotificationsSummary) {
    const before = this.summary();
    this.summary.set(data);
    // No primeiro pedido só se mostram os números; avisa-se apenas do que chega depois
    if (!before) return;
    let announced = false;
    for (const item of data.items) {
      const prev = before.items.find((i) => i.key === item.key);
      if (Object.hasOwn(NOTIFICATION_TARGETS, item.key) && prev && item.count > prev.count) {
        this.announce(item.key, item.count - prev.count);
        announced = true;
      }
    }
    // Um só som por ronda, mesmo que tenham chegado avisos de vários tipos
    if (announced) this.sound.play();
  }

  private announce(key: NotificationKey, added: number) {
    const target = NOTIFICATION_TARGETS[key];
    const message = added === 1 ? target.one : `${added} ${target.many}`;
    this.toast.info(message);
    if (document.visibilityState !== 'hidden' || desktopPermission() !== 'granted') return;
    try {
      const notification = new Notification('BLOCO Gestão', {
        body: message,
        tag: `bloco-${key}`,
        icon: new URL('favicon.svg', document.baseURI).href,
        // Com o som do backoffice ligado, a notificação do sistema não toca o seu próprio som
        silent: this.sound.enabled(),
      });
      notification.onclick = () => {
        window.focus();
        notification.close();
        void this.open(key);
      };
    } catch {
      /* alguns browsers (ex.: Chrome no Android) só mostram notificações através de um service worker */
    }
  }
}

/** Depois de uma alteração bem-sucedida na API, actualiza o sino (a decisão pode ter reduzido um contador). */
export const notificationsRefreshInterceptor: HttpInterceptorFn = (req, next) => {
  if (req.method === 'GET' || !req.url.startsWith(environment.apiUrl) || req.url.includes('/auth/')) return next(req);
  const notifications = inject(NotificationsService);
  return next(req).pipe(
    tap((event) => {
      if (event instanceof HttpResponse) notifications.refreshSoon();
    }),
  );
};
