export const shortcutNames = {central: 'Consultar vencimentos', movement: 'Registrar movimentação', panorama: 'Abrir Panorama', planning: 'Abrir Planejamento', calendar: 'Abrir calendário', recurrence: 'Criar recorrência', payable: 'Criar conta avulsa'};
export type Shortcut = keyof typeof shortcutNames;
export interface ExperiencePreferences {
  theme: 'system' | 'light' | 'dark'; discreet: boolean; motion: 'system' | 'reduced';
  density: 'comfortable' | 'compact'; motivation: boolean; shortcuts: Shortcut[];
}
export const defaultExperience: ExperiencePreferences = {theme: 'system', discreet: false, motion: 'system', density: 'comfortable', motivation: false, shortcuts: Object.keys(shortcutNames) as Shortcut[]};
export interface PreferenceSnapshot {version: 1; user_id: string; revision: string; preferences: ExperiencePreferences;}
export function readExperience(raw: unknown, user?: string): PreferenceSnapshot {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('Preferências incompatíveis');
  const r = raw as Record<string, unknown>, p = r.preferences as Record<string, unknown>;
  if (r.version !== 1 || typeof r.user_id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(r.user_id) || (user && r.user_id !== user) || typeof r.revision !== 'string' || !/^(0|[1-9][0-9]{0,18})$/.test(r.revision) || BigInt(r.revision) > 9223372036854775807n || !p || typeof p !== 'object' || Array.isArray(p)) throw Error('Preferências incompatíveis');
  if (Object.keys(p).length !== 6 || typeof p.theme !== 'string' || !['system','light','dark'].includes(p.theme) || typeof p.discreet !== 'boolean' || typeof p.motion !== 'string' || !['system','reduced'].includes(p.motion) || typeof p.density !== 'string' || !['comfortable','compact'].includes(p.density) || typeof p.motivation !== 'boolean' || !Array.isArray(p.shortcuts) || p.shortcuts.length !== 7 || new Set(p.shortcuts).size !== 7 || p.shortcuts.some(v => typeof v !== 'string' || !Object.hasOwn(shortcutNames,v))) throw Error('Preferências incompatíveis');
  return {version: 1, user_id: r.user_id, revision: r.revision, preferences: structuredClone(p) as unknown as ExperiencePreferences};
}
export function sameExperience(a: ExperiencePreferences, b: ExperiencePreferences) {
  return a.theme === b.theme && a.discreet === b.discreet && a.motion === b.motion && a.density === b.density && a.motivation === b.motivation && a.shortcuts.join(',') === b.shortcuts.join(',');
}
