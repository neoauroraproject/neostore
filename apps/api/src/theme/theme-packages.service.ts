import { Injectable, Logger, OnModuleInit, BadRequestException } from '@nestjs/common';
import { createHash } from 'crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'fs';
import { join, resolve, dirname } from 'path';
import {
  defineTheme,
  registerThemeDefinition,
  listThemeDefinitions,
  type ThemeDefinition,
  type ThemeManifest,
  type ThemeSettingField,
} from '@neostore/theme';

function themesRoot() {
  const base =
    process.env.THEMES_PATH ||
    join(process.env.STORAGE_LOCAL_PATH || join(process.cwd(), 'data'), 'themes');
  if (!existsSync(base)) mkdirSync(base, { recursive: true });
  return resolve(base);
}

function safeId(id: string) {
  if (!/^[a-z0-9][a-z0-9._-]{1,120}$/i.test(id)) {
    throw new BadRequestException('Invalid theme id');
  }
  return id;
}

function asDefinition(raw: unknown): ThemeDefinition {
  const m = raw as Partial<ThemeDefinition> & { id?: string; name?: string };
  if (!m || typeof m !== 'object') throw new BadRequestException('Invalid theme package JSON');

  // Accept either { manifest, schema, defaults } or a flat ThemeManifest + schema/defaults
  const manifest: ThemeManifest = (m as ThemeDefinition).manifest
    ? (m as ThemeDefinition).manifest
    : ({
        id: (m as any).id,
        name: (m as any).name,
        description: (m as any).description || '',
        author: (m as any).author || 'unknown',
        version: (m as any).version || '1.0.0',
        compatibility: (m as any).compatibility || { minCore: '0.5.0' },
        layouts: (m as any).layouts || ['home', 'product'],
        sections: (m as any).sections || ['header', 'hero', 'products', 'footer'],
        groups: (m as any).groups || [
          { id: 'brand', label: 'Brand' },
          { id: 'colors', label: 'Colors' },
        ],
      } as ThemeManifest);

  if (!manifest.id || !manifest.name || !manifest.version) {
    throw new BadRequestException('Theme manifest requires id, name, version');
  }
  safeId(manifest.id);

  const schema = ((m as ThemeDefinition).schema || (m as any).schema || []) as ThemeSettingField[];
  const defaults = ((m as ThemeDefinition).defaults || (m as any).defaults || {}) as Record<
    string,
    unknown
  >;

  return defineTheme({ manifest, schema, defaults });
}

@Injectable()
export class ThemePackagesService implements OnModuleInit {
  private readonly log = new Logger(ThemePackagesService.name);

  onModuleInit() {
    this.loadAllFromDisk();
  }

  listInstalled() {
    return listThemeDefinitions().map((t) => ({
      id: t.manifest.id,
      name: t.manifest.name,
      version: t.manifest.version,
      description: t.manifest.description,
      author: t.manifest.author,
      layouts: t.manifest.layouts,
      sections: t.manifest.sections,
      source: t.manifest.id.startsWith('neostore.theme.') ? 'official' : 'installed',
    }));
  }

  loadAllFromDisk() {
    const root = themesRoot();
    if (!existsSync(root)) return;
    for (const name of readdirSync(root, { withFileTypes: true })) {
      if (!name.isDirectory()) continue;
      const file = join(root, name.name, 'neostore.theme.json');
      if (!existsSync(file)) continue;
      try {
        const def = asDefinition(JSON.parse(readFileSync(file, 'utf8')));
        registerThemeDefinition(def);
        this.log.log(`Loaded theme package ${def.manifest.id}@${def.manifest.version}`);
      } catch (e: any) {
        this.log.warn(`Failed to load theme ${name.name}: ${e?.message || e}`);
      }
    }
  }

  async installFromZip(zipBuffer: Buffer) {
    if (!zipBuffer?.length) throw new BadRequestException('Empty ZIP file');
    if (zipBuffer.length > 8 * 1024 * 1024) {
      throw new BadRequestException('ZIP too large (max 8MB)');
    }

    const AdmZip = (await import('adm-zip')).default;
    const zip = new AdmZip(zipBuffer);
    const entries = zip.getEntries().filter((e) => !e.isDirectory);
    if (!entries.length) throw new BadRequestException('ZIP has no files');

    const candidates = entries.filter((e) => {
      const base = e.entryName.replace(/\\/g, '/').split('/').pop();
      return base === 'neostore.theme.json';
    });
    if (!candidates.length) {
      throw new BadRequestException(
        'ZIP must contain neostore.theme.json (theme package). For payment plugins use Plugins → Upload ZIP with neostore.extension.json.',
      );
    }
    candidates.sort(
      (a, b) =>
        a.entryName.replace(/\\/g, '/').split('/').length -
        b.entryName.replace(/\\/g, '/').split('/').length,
    );
    const manifestEntry = candidates[0];
    const manifestPath = manifestEntry.entryName.replace(/\\/g, '/');
    const slash = manifestPath.lastIndexOf('/');
    const prefix = slash >= 0 ? manifestPath.slice(0, slash + 1) : '';

    let raw: unknown;
    try {
      raw = JSON.parse(manifestEntry.getData().toString('utf8'));
    } catch {
      throw new BadRequestException('neostore.theme.json is not valid JSON');
    }
    const definition = asDefinition(raw);
    const id = safeId(definition.manifest.id);

    const dir = join(themesRoot(), id);
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });

    for (const e of entries) {
      const full = e.entryName.replace(/\\/g, '/');
      if (full.includes('..')) continue;
      if (prefix && !full.startsWith(prefix)) continue;
      const rel = prefix ? full.slice(prefix.length) : full;
      if (!rel || rel.includes('..')) continue;
      if (e.header.size > 1_500_000) throw new BadRequestException(`File too large: ${rel}`);
      const target = join(dir, rel);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, e.getData());
    }

    writeFileSync(join(dir, 'neostore.theme.json'), JSON.stringify(definition, null, 2), 'utf8');
    registerThemeDefinition(definition);

    const checksum = createHash('sha256').update(JSON.stringify(definition)).digest('hex');
    return {
      ok: true,
      theme: {
        id: definition.manifest.id,
        name: definition.manifest.name,
        version: definition.manifest.version,
        description: definition.manifest.description,
      },
      checksumSha256: checksum,
      note: 'Theme package installed. Select it in the store Theme editor to use.',
    };
  }
}
