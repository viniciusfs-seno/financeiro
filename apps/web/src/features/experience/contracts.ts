export const shortcutNames = {central: 'Ver contas a pagar', movement: 'Novo lançamento', panorama: 'Abrir Início', planning: 'Abrir Planejamento', calendar: 'Abrir calendário', recurrence: 'Nova conta de todo mês', payable: 'Nova conta de uma vez'};
export type Shortcut = keyof typeof shortcutNames;
/** Menu areas the person may hide. Início, Lançamentos and Ajustes always stay. */
export const areaNames = {payables: 'Contas a pagar', accounts: 'Contas', cards: 'Cartões', planning: 'Planejamento'};
export type Area = keyof typeof areaNames;
export interface ExperiencePreferences {
  theme: 'system' | 'light' | 'dark'; discreet: boolean; motion: 'system' | 'reduced';
  density: 'comfortable' | 'compact'; motivation: boolean; shortcuts: Shortcut[]; hidden_areas: Area[];
}
export const defaultExperience: ExperiencePreferences = {theme: 'system', discreet: false, motion: 'system', density: 'comfortable', motivation: false, shortcuts: Object.keys(shortcutNames) as Shortcut[], hidden_areas: []};
export interface PreferenceSnapshot {version: 1; user_id: string; revision: string; preferences: ExperiencePreferences;}
export function readExperience(raw: unknown, user?: string): PreferenceSnapshot {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('Preferências incompatíveis');
  const r = raw as Record<string, unknown>, p = r.preferences as Record<string, unknown>;
  if (r.version !== 1 || typeof r.user_id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(r.user_id) || (user && r.user_id !== user) || typeof r.revision !== 'string' || !/^(0|[1-9][0-9]{0,18})$/.test(r.revision) || BigInt(r.revision) > 9223372036854775807n || !p || typeof p !== 'object' || Array.isArray(p)) throw Error('Preferências incompatíveis');
  const areas = p.hidden_areas === undefined ? [] : p.hidden_areas;
  if (!Array.isArray(areas) || new Set(areas).size !== areas.length || areas.some(v => typeof v !== 'string' || !Object.hasOwn(areaNames, v))) throw Error('Preferências incompatíveis');
  if (Object.keys(p).length !== (p.hidden_areas === undefined ? 6 : 7) || typeof p.theme !== 'string' || !['system','light','dark'].includes(p.theme) || typeof p.discreet !== 'boolean' || typeof p.motion !== 'string' || !['system','reduced'].includes(p.motion) || typeof p.density !== 'string' || !['comfortable','compact'].includes(p.density) || typeof p.motivation !== 'boolean' || !Array.isArray(p.shortcuts) || p.shortcuts.length !== 7 || new Set(p.shortcuts).size !== 7 || p.shortcuts.some(v => typeof v !== 'string' || !Object.hasOwn(shortcutNames,v))) throw Error('Preferências incompatíveis');
  return {version: 1, user_id: r.user_id, revision: r.revision, preferences: {...structuredClone(p), hidden_areas: [...areas]} as unknown as ExperiencePreferences};
}
export function sameExperience(a: ExperiencePreferences, b: ExperiencePreferences) {
  return a.theme === b.theme && a.discreet === b.discreet && a.motion === b.motion && a.density === b.density && a.motivation === b.motivation && a.shortcuts.join(',') === b.shortcuts.join(',') && a.hidden_areas.join(',') === b.hidden_areas.join(',');
}
