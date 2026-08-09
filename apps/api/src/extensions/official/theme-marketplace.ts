import type { ThemeExtension } from '../types';
import { marketplaceThemeDefinition } from '@neostore/theme';

/** Official Marketplace theme — schema & defaults live in @neostore/theme (data contract). */
export const marketplaceTheme: ThemeExtension = {
  type: 'theme',
  id: marketplaceThemeDefinition.manifest.id,
  defaultSections: marketplaceThemeDefinition.defaults,
  schema: marketplaceThemeDefinition.schema,
  defaults: marketplaceThemeDefinition.defaults,
};
