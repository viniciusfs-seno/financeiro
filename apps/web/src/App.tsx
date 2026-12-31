import { lazy, Suspense } from 'react';
import { PreferencesProvider } from './components/preferences';

const ConnectedApp = lazy(() => import('./auth/ConnectedApp'));
export function App() {
  return <PreferencesProvider><Suspense fallback={<main className="access-page"><p role="status">Preparando seu espaço…</p></main>}><ConnectedApp /></Suspense></PreferencesProvider>;
}
