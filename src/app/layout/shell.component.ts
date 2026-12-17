import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { PageData } from '../app.routes';
import { Permission } from '../core/models/api.models';
import { AuthService } from '../core/services/auth.service';
import { roleLabel } from '../core/utils/labels';
import { ConfirmService } from '../core/services/confirm.service';
import { initials } from '../shared/components/form-utils';
import { IconComponent, IconName } from '../shared/components/icon.component';
import { LogoComponent } from '../shared/components/logo.component';
import { NotificationBellComponent } from './notification-bell.component';

interface NavItem {
  label: string;
  path: string;
  icon: IconName;
  /** Só aparece a quem tem esta permissão. */
  permission?: Permission;
}

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, IconComponent, LogoComponent, NotificationBellComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.scss',
})
export class ShellComponent implements OnInit {
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmService);
  protected readonly auth = inject(AuthService);

  protected readonly menuOpen = signal(false);

  protected readonly nav: NavItem[] = [
    { label: 'Dashboard', path: '/dashboard', icon: 'dashboard' },
    { label: 'Utilizadores', path: '/utilizadores', icon: 'users', permission: 'users.view' },
    { label: 'Empresas', path: '/empresas', icon: 'building', permission: 'companies.view' },
    { label: 'Itinerários', path: '/itinerarios', icon: 'route', permission: 'itineraries.view' },
    { label: 'Compras', path: '/compras', icon: 'receipt', permission: 'purchases.view' },
    { label: 'Pacotes', path: '/pacotes', icon: 'package', permission: 'packages.view' },
    { label: 'Bancos', path: '/bancos', icon: 'bank', permission: 'banks.view' },
    { label: 'Reclamações', path: '/reclamacoes', icon: 'message', permission: 'complaints.view' },
    { label: 'Sugestões', path: '/sugestoes', icon: 'lightbulb', permission: 'suggestions.view' },
    { label: 'Retificações', path: '/retificacoes', icon: 'pin', permission: 'rectifications.view' },
    { label: 'Actividades', path: '/actividades', icon: 'history' },
    { label: 'Definições', path: '/definicoes', icon: 'settings' },
  ];

  protected readonly page = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      startWith(null),
      map(() => {
        let s = this.router.routerState.snapshot.root;
        while (s.firstChild) s = s.firstChild;
        return (s.data ?? {}) as Partial<PageData>;
      }),
    ),
    { initialValue: {} as Partial<PageData> },
  );

  protected readonly adminInitials = computed(() => initials(this.auth.admin()?.name ?? ''));
  protected readonly roleLabel = computed(() => roleLabel(this.auth.admin()?.gestaoRole));
  /** Itens do menu visíveis para o papel actual. */
  protected readonly visibleNav = computed(() => {
    const admin = this.auth.admin();
    return this.nav.filter((i) => !i.permission || (admin?.permissions ?? []).includes(i.permission));
  });

  constructor() {
    // Fecha o menu lateral (mobile) sempre que se muda de página
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => this.menuOpen.set(false));
  }

  ngOnInit() {
    if (!this.auth.admin()) this.auth.loadProfile().subscribe({ error: () => undefined });
  }

  async logout() {
    const ok = await this.confirm.ask({
      title: 'Terminar sessão?',
      message: 'Vai precisar de introduzir o email e a palavra-passe para voltar a entrar.',
      confirmLabel: 'Terminar sessão',
    });
    if (ok) this.auth.logout();
  }
}
