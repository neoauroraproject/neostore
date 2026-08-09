export * from './types';
export { marketplaceThemeDefinition } from './marketplace';

import { marketplaceThemeDefinition } from './marketplace';
import type { ThemeDefinition } from './types';

const REGISTRY: Record<string, ThemeDefinition> = {
  [marketplaceThemeDefinition.manifest.id]: marketplaceThemeDefinition,
};

export function getThemeDefinition(id: string | null | undefined): ThemeDefinition {
  const key = id || marketplaceThemeDefinition.manifest.id;
  return REGISTRY[key] || marketplaceThemeDefinition;
}

export function listThemeDefinitions(): ThemeDefinition[] {
  return Object.values(REGISTRY);
}

export function registerThemeDefinition(theme: ThemeDefinition) {
  REGISTRY[theme.manifest.id] = theme;
}
