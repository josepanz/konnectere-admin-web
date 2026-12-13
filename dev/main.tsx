import { createEventBus, createFetchHttpClient, hasPermission } from '@konnectere/contracts';
import {
  authModule,
  createSessionReader,
  RequireAuth,
  SessionProvider,
  useSession,
} from '@konnectere/auth-web';
import { Button, I18nProvider, LocaleSwitcher, ThemeProvider, Toaster } from '@konnectere/ui';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import {
  createBrowserRouter,
  Link,
  Navigate,
  Outlet,
  RouterProvider,
  type RouteObject,
} from 'react-router';
import { adminModule } from '../src';
import './styles.css';

const queryClient = new QueryClient();
const ctx = (id: string) => ({
  http: createFetchHttpClient({ moduleId: id }),
  env: {},
  events: createEventBus(),
  session: createSessionReader(queryClient),
});
void authModule.init?.(ctx('auth'));
void adminModule.init?.(ctx('admin'));

function Layout() {
  const { status, session, logout } = useSession();
  const links = (adminModule.navigation[0]?.children ?? []).filter(
    (item) =>
      !item.permission || (session !== null && hasPermission(session.permissions, item.permission)),
  );
  return (
    <div className="min-h-screen">
      <header className="flex flex-wrap items-center gap-4 border-b border-border p-3 text-sm">
        <strong>admin-web (dev)</strong>
        {links.map((item) => (
          <Link key={item.id} to={item.path}>
            {item.label}
          </Link>
        ))}
        <span className="ml-auto text-muted-foreground">
          {status === 'authenticated' ? session?.username : status}
        </span>
        <LocaleSwitcher />
        {status === 'authenticated' ? (
          <Button size="sm" variant="outline" onClick={() => void logout()}>
            Salir
          </Button>
        ) : (
          <Link to="/auth/login">Ingresar</Link>
        )}
      </header>
      <Outlet />
      <Toaster />
    </div>
  );
}

const routes: RouteObject[] = [
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: <Navigate to="/admin" replace /> },
      {
        path: 'auth',
        children: [...(authModule.routes.public ?? []), ...authModule.routes.private],
      },
      {
        path: adminModule.basePath.slice(1),
        element: (
          <RequireAuth>
            <Outlet />
          </RequireAuth>
        ),
        children: adminModule.routes.private,
      },
    ],
  },
];
const router = createBrowserRouter(routes);

const root = document.getElementById('root');
if (!root) throw new Error('#root no encontrado');
createRoot(root).render(
  <StrictMode>
    <I18nProvider>
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <SessionProvider onLoggedOut={() => void router.navigate('/auth/logged-out')}>
            <RouterProvider router={router} />
          </SessionProvider>
        </QueryClientProvider>
      </ThemeProvider>
    </I18nProvider>
  </StrictMode>,
);
