import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type DemoState = 'ready' | 'loading' | 'empty' | 'error';
type Theme = 'light' | 'dark';
interface Preferences {
  theme: Theme; setTheme: (theme: Theme) => void;
  hidden: boolean; setHidden: (hidden: boolean) => void;
  scenario: DemoState; setScenario: (state: DemoState) => void;
}
const Context = createContext<Preferences | null>(null);

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() =>
    window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const [hidden, setHidden] = useState(false);
  const [scenario, setScenario] = useState<DemoState>('ready');
  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  // All preferences and financial drafts are in memory. No browser storage.
  return <Context.Provider value={{ theme, setTheme, hidden, setHidden, scenario, setScenario }}>{children}</Context.Provider>;
}
export function usePreferences() {
  const preferences = useContext(Context);
  if (!preferences) throw new Error('PreferencesProvider ausente');
  return preferences;
}
