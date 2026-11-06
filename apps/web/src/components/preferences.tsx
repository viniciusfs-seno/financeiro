import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import {defaultExperience, type ExperiencePreferences} from '../features/experience/contracts';

export type DemoState = 'ready' | 'loading' | 'empty' | 'error';
type Theme = 'light' | 'dark';
interface Preferences {
  theme: Theme; setTheme: (theme: Theme) => void;
  hidden: boolean; setHidden: (hidden: boolean) => void;
  scenario: DemoState; setScenario: (state: DemoState) => void;
  experience: ExperiencePreferences;
  applyExperience: (value: ExperiencePreferences) => void;
}
const Context = createContext<Preferences | null>(null);

export function PreferencesProvider({ children, initial = defaultExperience }: { children: ReactNode; initial?: ExperiencePreferences }) {
  const [experience, setExperience] = useState(() => structuredClone(initial));
  const [systemDark, setSystemDark] = useState(() => !!window.matchMedia?.('(prefers-color-scheme: dark)').matches);
  const [systemReduced, setSystemReduced] = useState(() => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const theme: Theme = experience.theme === 'system' ? (systemDark ? 'dark' : 'light') : experience.theme;
  const hidden = experience.discreet;
  const applyExperience = useCallback((value: ExperiencePreferences) => setExperience(structuredClone(value)), []);
  const setTheme = useCallback((theme: Theme) => setExperience(value => ({...value, theme})), []);
  const setHidden = useCallback((discreet: boolean) => setExperience(value => ({...value, discreet})), []);
  const [scenario, setScenario] = useState<DemoState>('ready');
  useEffect(() => {
    const dark = window.matchMedia?.('(prefers-color-scheme: dark)'), reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const changedDark = () => setSystemDark(!!dark?.matches), changedMotion = () => setSystemReduced(!!reduced?.matches);
    dark?.addEventListener('change', changedDark); reduced?.addEventListener('change', changedMotion);
    return () => {dark?.removeEventListener('change', changedDark); reduced?.removeEventListener('change', changedMotion);};
  }, []);
  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  useEffect(() => () => {document.documentElement.dataset.theme = window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'; document.documentElement.dataset.motion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'reduced' : 'system'; document.documentElement.dataset.density = 'comfortable';}, []);
  useEffect(() => { document.documentElement.dataset.motion = experience.motion === 'reduced' || systemReduced ? 'reduced' : 'system'; document.documentElement.dataset.density = experience.density; }, [experience.motion, experience.density, systemReduced]);
  // Changes preview in memory. Authenticated users explicitly save through the M4 RPC.
  return <Context.Provider value={{ theme, setTheme, hidden, setHidden, scenario, setScenario, experience, applyExperience }}>{children}</Context.Provider>;
}
export function usePreferences() {
  const preferences = useContext(Context);
  if (!preferences) throw new Error('PreferencesProvider ausente');
  return preferences;
}
