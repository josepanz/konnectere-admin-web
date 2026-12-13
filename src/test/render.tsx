import { SessionProvider } from '@konnectere/auth-web';
import { I18nProvider, ThemeProvider, Toaster } from '@konnectere/ui';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, type RenderResult } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { bff, sessionFor } from './bff';

export function makeQueryClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
}

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{`${location.pathname}${location.search}`}</output>;
}

export interface RenderOptions {
  route?: string;
  /** Patrón de ruta de la página (para `useParams`). Por defecto `*`. */
  path?: string;
  permissions?: string[];
  /** Idioma del `I18nProvider` de prueba. Por defecto `es`. */
  locale?: string;
}

/** Monta providers reales (Theme, Query, Router, Session de auth-web) con el BFF simulado por MSW. */
export function renderPage(ui: ReactElement, options: RenderOptions = {}): RenderResult {
  if (options.permissions) bff.session = sessionFor(options.permissions);
  return render(
    <I18nProvider locale={options.locale ?? 'es'} disablePersistence>
      <ThemeProvider disablePersistence>
        <QueryClientProvider client={makeQueryClient()}>
          <MemoryRouter initialEntries={[options.route ?? '/']}>
            <SessionProvider refetchInterval={false} refetchOnWindowFocus={false} refreshSkewMs={0}>
              <Routes>
                <Route path={options.path ?? '*'} element={ui} />
              </Routes>
              <LocationProbe />
              <Toaster />
            </SessionProvider>
          </MemoryRouter>
        </QueryClientProvider>
      </ThemeProvider>
    </I18nProvider>,
  );
}

/** Espera a que la sesión del BFF simulado esté resuelta (los guards devuelven `null` mientras carga). */
export async function sessionReady(): Promise<void> {
  await screen.findByTestId('location');
}
