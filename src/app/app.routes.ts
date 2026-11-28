import { Routes } from '@angular/router';
import { authGuard, guestGuard, permissionGuard } from './core/guards/auth.guard';

export interface PageData { title: string; description: string }

export const routes: Routes = [
  { path: 'login', canActivate: [guestGuard], title: 'Entrar · BLOCO Gestão', loadComponent: () => import('./features/auth/login.component').then((m) => m.LoginComponent) },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./layout/shell.component').then((m) => m.ShellComponent),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      { path: 'dashboard', title: 'Dashboard · BLOCO Gestão',
        data: { title: 'Dashboard', description: 'Motoristas, vendas de pacotes e itinerários.' } satisfies PageData,
        loadComponent: () => import('./features/dashboard/dashboard.component').then((m) => m.DashboardComponent) },
      { path: 'motoristas', canActivate: [permissionGuard('drivers.view')], title: 'Motoristas · BLOCO Gestão',
        data: { title: 'Motoristas', description: 'Motoristas da aplicação, os seus créditos e histórico.' } satisfies PageData,
        loadComponent: () => import('./features/drivers/drivers.component').then((m) => m.DriversComponent) },
      { path: 'pacotes', canActivate: [permissionGuard('packages.view')], title: 'Pacotes · BLOCO Gestão',
        data: { title: 'Pacotes', description: 'Pacotes de itinerários que os motoristas compram.' } satisfies PageData,
        loadComponent: () => import('./features/packages/packages.component').then((m) => m.PackagesComponent) },
      { path: 'compras', canActivate: [permissionGuard('purchases.view')], title: 'Compras · BLOCO Gestão',
        data: { title: 'Compras e comprovativos', description: 'Compras de pacotes e validação dos comprovativos de pagamento.' } satisfies PageData,
        loadComponent: () => import('./features/purchases/purchases.component').then((m) => m.PurchasesComponent) },
      { path: 'itinerarios', canActivate: [permissionGuard('itineraries.view')], title: 'Itinerários · BLOCO Gestão',
        data: { title: 'Itinerários', description: 'Rotas pelos prédios do levantamento e histórico das viagens.' } satisfies PageData,
        loadComponent: () => import('./features/itineraries/itineraries.component').then((m) => m.ItinerariesComponent) },
      { path: 'reclamacoes', canActivate: [permissionGuard('complaints.view')], title: 'Reclamações · BLOCO Gestão',
        data: { title: 'Reclamações', description: 'Reclamações dos motoristas sobre pacotes, itinerários e outros assuntos.' } satisfies PageData,
        loadComponent: () => import('./features/complaints/complaints.component').then((m) => m.ComplaintsComponent) },
      { path: 'sugestoes', canActivate: [permissionGuard('suggestions.view')], title: 'Sugestões · BLOCO Gestão',
        data: { title: 'Sugestões de melhoria', description: 'Ideias dos motoristas para melhorar a aplicação.' } satisfies PageData,
        loadComponent: () => import('./features/suggestions/suggestions.component').then((m) => m.SuggestionsComponent) },
      { path: 'retificacoes', canActivate: [permissionGuard('rectifications.view')], title: 'Retificações · BLOCO Gestão',
        data: { title: 'Retificações de edifícios', description: 'Correcções aos edifícios do levantamento sugeridas pelos motoristas.' } satisfies PageData,
        loadComponent: () => import('./features/rectifications/rectifications.component').then((m) => m.RectificationsComponent) },
      { path: 'actividades', title: 'Actividades · BLOCO Gestão',
        data: { title: 'Actividades', description: 'Histórico das acções da equipa e dos motoristas.' } satisfies PageData,
        loadComponent: () => import('./features/activities/activities.component').then((m) => m.ActivitiesComponent) },
      { path: 'definicoes', title: 'Definições · BLOCO Gestão',
        data: { title: 'Definições', description: 'A sua conta e a sessão actual.' } satisfies PageData,
        loadComponent: () => import('./features/settings/settings.component').then((m) => m.SettingsComponent) },
    ],
  },
  { path: '**', redirectTo: 'dashboard' },
];
