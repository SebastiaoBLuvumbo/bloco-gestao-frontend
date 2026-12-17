import { registerLocaleData } from '@angular/common';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import localePtAo from '@angular/common/locales/pt-AO';
import { ApplicationConfig, LOCALE_ID, provideBrowserGlobalErrorListeners } from '@angular/core';
import { TitleStrategy, provideRouter, withComponentInputBinding } from '@angular/router';
import { routes } from './app.routes';
import { authInterceptor } from './core/interceptors/auth.interceptor';
import { notificationsRefreshInterceptor } from './core/services/notifications.service';
import { PageTitleStrategy } from './core/services/page-title.strategy';

registerLocaleData(localePtAo);

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(withInterceptors([authInterceptor, notificationsRefreshInterceptor])),
    // Título do separador com o número de pedidos por decidir: "(3) Compras · BLOCO Gestão"
    { provide: TitleStrategy, useExisting: PageTitleStrategy },
    { provide: LOCALE_ID, useValue: 'pt-AO' },
  ],
};
