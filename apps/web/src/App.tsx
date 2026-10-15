import { lazy, Suspense } from 'react';
import { useLocation } from 'react-router-dom';
import { DemoApp } from './DemoApp';
import { PreferencesProvider } from './components/preferences';

const ConnectedApp = lazy(() => import('./auth/ConnectedApp'));
export function App() {
  const { pathname } = useLocation();
  if (pathname === '/demo' || pathname.startsWith('/demo/')) return <DemoApp />;
  return <PreferencesProvider><Suspense fallback={<main className="access-page"><p role="status">Preparando seu espaço…</p></main>}><ConnectedApp /></Suspense></PreferencesProvider>;
}
