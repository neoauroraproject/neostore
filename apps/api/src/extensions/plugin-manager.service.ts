import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { join, resolve } from 'path';
import { ExtensionStatus, Prisma } from '@prisma/client';
import {
  CORE_VERSION,
  canonicalPackagePayload,
  cmpVersion,
  validateExtensionManifest,
  type ExtensionManifest,
  type ExtensionType,
} from '@neostore/sdk';
import { PrismaService } from '../prisma/prisma.service';
import { ExtensionHost } from './extension-host';
import { EventBus } from './event-bus';

function extensionsRoot() {
  const base =
    process.env.EXTENSIONS_PATH ||
    join(process.env.STORAGE_LOCAL_PATH || join(process.cwd(), 'data'), 'extensions');
  if (!existsSync(base)) mkdirSync(base, { recursive: true });
  return resolve(base);
}

function registryPath() {
  const p =
    process.env.EXTENSION_REGISTRY_PATH ||
    join(process.cwd(), 'extensions', 'registry', 'catalog.json');
  return resolve(p);
}

function safeId(id: string) {
  if (!/^[a-z0-9][a-z0-9._-]{1,120}$/i.test(id)) {
    throw new BadRequestException('Invalid extension id');
  }
  return id;
}

function safeEqualHex(a: string, b: string) {
  try {
    const ba = Buffer.from(a, 'hex');
    const bb = Buffer.from(b, 'hex');
    if (ba.length !== bb.length || ba.length === 0) return false;
    return timingSafeEqual(ba, bb);
  } catch {
    return a === b;
  }
}

export type RegistryPackage = {
  id: string;
  name: string;
  description: string;
  version: string;
  type: string;
  author: string;
  channel: 'official' | 'community';
  permissions: string[];
  checksumSha256: string;
  signature?: string | null;
  packageUrl?: string | null;
  homepage?: string;
  deprecated?: { since: string; message: string; successor?: string };
  manifest: ExtensionManifest;
  files?: Record<string, string>;
};

@Injectable()
export class PluginManagerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly host: ExtensionHost,
    private readonly events: EventBus,
  ) {}

  listAvailable() {
    return this.host.list().map((e) => ({
      id: e.id,
      name: e.name,
      type: e.type,
      version: e.version,
      official: Boolean(e.official),
      enabled: e.enabled,
      contributes: e.contributes,
      channel: e.official ? 'official' : 'community',
      permissions: e.permissions,
    }));
  }

  async listInstalled() {
    return this.prisma.installedExtension.findMany({ orderBy: { name: 'asc' } });
  }

  loadRegistryCatalog(): RegistryPackage[] {
    const p = registryPath();
    if (!existsSync(p)) return [];
    try {
      const raw = JSON.parse(readFileSync(p, 'utf8'));
      return Array.isArray(raw?.packages) ? raw.packages : Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  }

  /**
   * Manager views: installed | available | updates | disabled | official | community
   */
  async manager(tab: string = 'installed') {
    const installed = await this.listInstalled();
    const runtime = this.host.list();
    const registry = this.loadRegistryCatalog();
    const installedIds = new Set(installed.map((i) => i.extensionId));
    const runtimeById = new Map(runtime.map((r) => [r.id, r]));

    const withMeta = installed.map((row) => {
      const rt = runtimeById.get(row.extensionId);
      const reg = registry.find((p) => p.id === row.extensionId);
      const updateAvailable = reg
        ? cmpVersion(reg.version, row.version) > 0
        : false;
      return {
        ...row,
        official: Boolean((row.manifest as any)?.official) || row.channel === 'official',
        runtimeEnabled: rt?.enabled ?? row.status === ExtensionStatus.enabled,
        updateAvailable,
        latestVersion: reg?.version || row.version,
        permissionsDisplay: row.permissions,
      };
    });

    switch (tab) {
      case 'available':
        return {
          tab,
          coreVersion: CORE_VERSION,
          items: registry
            .filter((p) => !installedIds.has(p.id))
            .map((p) => ({
              id: p.id,
              name: p.name,
              version: p.version,
              type: p.type,
              channel: p.channel,
              description: p.description,
              permissions: p.permissions,
              author: p.author,
              checksumSha256: p.checksumSha256,
              signatureRequired: Boolean(p.signature),
              deprecated: p.deprecated,
            })),
        };
      case 'updates':
        return {
          tab,
          coreVersion: CORE_VERSION,
          items: withMeta.filter((i) => i.updateAvailable),
        };
      case 'disabled':
        return {
          tab,
          coreVersion: CORE_VERSION,
          items: withMeta.filter((i) => i.status === ExtensionStatus.disabled || i.runtimeEnabled === false),
        };
      case 'official':
        return {
          tab,
          coreVersion: CORE_VERSION,
          items: [
            ...withMeta.filter((i) => i.official || i.channel === 'official'),
            ...registry
              .filter((p) => p.channel === 'official' && !installedIds.has(p.id))
              .map((p) => ({
                extensionId: p.id,
                name: p.name,
                version: p.version,
                type: p.type,
                channel: 'official',
                status: 'available',
                description: p.description,
                permissions: p.permissions,
              })),
          ],
        };
      case 'community':
        return {
          tab,
          coreVersion: CORE_VERSION,
          items: [
            ...withMeta.filter((i) => !i.official && i.channel !== 'official'),
            ...registry
              .filter((p) => p.channel === 'community' && !installedIds.has(p.id))
              .map((p) => ({
                extensionId: p.id,
                name: p.name,
                version: p.version,
                type: p.type,
                channel: 'community',
                status: 'available',
                description: p.description,
                permissions: p.permissions,
              })),
          ],
        };
      case 'installed':
      default:
        return { tab: 'installed', coreVersion: CORE_VERSION, items: withMeta };
    }
  }

  async audit(action: string, extensionId: string, actor?: string, meta?: object) {
    await this.prisma.extensionAuditLog.create({
      data: {
        action,
        extensionId,
        actor: actor || 'system',
        meta: meta || {},
      },
    });
  }

  validateManifest(raw: unknown): ExtensionManifest {
    const result = validateExtensionManifest(raw, CORE_VERSION);
    if (!result.ok || !result.manifest) {
      throw new BadRequestException({
        message: 'Invalid extension manifest',
        errors: result.errors,
        warnings: result.warnings,
      });
    }
    return result.manifest;
  }

  private verifyIntegrity(payload: string, checksumSha256: string, signature?: string | null) {
    const actual = createHash('sha256').update(payload).digest('hex');
    if (!safeEqualHex(actual, checksumSha256.toLowerCase()) && actual !== checksumSha256) {
      throw new BadRequestException('Package integrity check failed (checksum mismatch)');
    }
    const secret = process.env.EXTENSION_REGISTRY_SIGNING_SECRET;
    if (signature) {
      if (!secret) {
        throw new BadRequestException(
          'Package is signed but EXTENSION_REGISTRY_SIGNING_SECRET is not configured',
        );
      }
      const expected = createHmac('sha256', secret).update(payload).digest('hex');
      if (!safeEqualHex(expected, signature.toLowerCase()) && expected !== signature) {
        throw new BadRequestException('Package signature verification failed');
      }
    } else if (process.env.EXTENSION_REQUIRE_SIGNATURE === '1') {
      throw new BadRequestException('Unsigned packages are not allowed on this instance');
    }
    return actual;
  }

  /**
   * Controlled package install — never clones arbitrary git.
   * Body: manifest + files map + checksumSha256 + optional signature.
   */
  async installPackage(
    body: {
      manifest: unknown;
      files?: Record<string, string>;
      checksumSha256: string;
      signature?: string;
      channel?: 'official' | 'community';
      source?: string;
    },
    actor?: string,
  ) {
    const manifest = this.validateManifest(body.manifest);
    if (!body.checksumSha256) throw new BadRequestException('checksumSha256 required');

    // Dependency check
    for (const dep of manifest.dependencies || []) {
      const depId = dep.includes('@') ? dep.split('@')[0] : dep;
      const installed = await this.prisma.installedExtension.findUnique({ where: { extensionId: depId } });
      const inHost = this.host.getManifest(depId);
      if (!installed && !inHost) {
        throw new BadRequestException(`Missing dependency: ${dep}`);
      }
    }

    const files = body.files || {
      'neostore.extension.json': JSON.stringify(manifest, null, 2),
    };
    if (!files['neostore.extension.json']) {
      files['neostore.extension.json'] = JSON.stringify(manifest, null, 2);
    }

    const payload = canonicalPackagePayload({ manifest, files });
    const checksum = this.verifyIntegrity(payload, body.checksumSha256, body.signature);

    const dir = join(extensionsRoot(), safeId(manifest.id));
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    for (const [rel, content] of Object.entries(files)) {
      const safeRel = rel.replace(/\.\./g, '').replace(/^\/+/, '');
      const target = join(dir, safeRel);
      mkdirSync(join(target, '..'), { recursive: true });
      writeFileSync(target, content, 'utf8');
    }

    const channel = body.channel || manifest.channel || (manifest.official ? 'official' : 'community');
    const row = await this.prisma.installedExtension.upsert({
      where: { extensionId: manifest.id },
      create: {
        extensionId: manifest.id,
        name: manifest.name,
        version: manifest.version,
        type: manifest.type,
        status: ExtensionStatus.installed,
        manifest: manifest as object,
        sourceRepo: body.source || `registry://${manifest.id}@${manifest.version}`,
        permissions: manifest.permissions,
        checksumSha256: checksum,
        signature: body.signature || null,
        channel,
        packagePath: dir,
        integrityOk: true,
      },
      update: {
        name: manifest.name,
        version: manifest.version,
        type: manifest.type,
        manifest: manifest as object,
        sourceRepo: body.source || undefined,
        permissions: manifest.permissions,
        checksumSha256: checksum,
        signature: body.signature || null,
        channel,
        packagePath: dir,
        integrityOk: true,
      },
    });

    if (!this.host.getManifest(manifest.id)) {
      // Metadata-only registration — community JS is NOT executed in-process
      this.host.register(manifest, { type: manifest.type, id: manifest.id }, false, 'installed');
    }

    await this.audit('install_package', manifest.id, actor, {
      version: manifest.version,
      channel,
      integrityOk: true,
      permissions: manifest.permissions,
    });
    await this.events.emit('ExtensionInstalled', {
      extensionId: manifest.id,
      version: manifest.version,
      channel,
    });

    return {
      ok: true,
      extension: row,
      warnings: [
        ...(manifest.deprecated ? [`Deprecated: ${manifest.deprecated.message}`] : []),
        'Community package code is not executed in the API process. Official APIs only; see docs/EXTENSION-DEVELOPERS.md.',
      ],
      permissions: manifest.permissions,
    };
  }

  /**
   * WordPress-style ZIP upload: finds neostore.extension.json, writes package files,
   * validates manifest, then installs metadata (community JS is not executed in-process).
   */
  async installFromZip(zipBuffer: Buffer, actor?: string) {
    if (!zipBuffer?.length) throw new BadRequestException('Empty ZIP file');
    if (zipBuffer.length > 8 * 1024 * 1024) {
      throw new BadRequestException('ZIP too large (max 8MB)');
    }

    // Dynamic import keeps typing simple if package layout changes
    const AdmZip = (await import('adm-zip')).default;
    const zip = new AdmZip(zipBuffer);
    const entries = zip.getEntries().filter((e) => !e.isDirectory);
    if (!entries.length) throw new BadRequestException('ZIP has no files');
    if (entries.length > 200) throw new BadRequestException('ZIP has too many files (max 200)');

    const manifestCandidates = entries.filter((e) => {
      const name = e.entryName.replace(/\\/g, '/');
      const base = name.split('/').pop();
      return base === 'neostore.extension.json';
    });
    if (!manifestCandidates.length) {
      throw new BadRequestException(
        'ZIP must contain neostore.extension.json (at root or one folder deep)',
      );
    }
    // Prefer shallowest path
    manifestCandidates.sort(
      (a, b) => a.entryName.replace(/\\/g, '/').split('/').length - b.entryName.replace(/\\/g, '/').split('/').length,
    );
    const manifestEntry = manifestCandidates[0];
    const manifestPath = manifestEntry.entryName.replace(/\\/g, '/');
    const slash = manifestPath.lastIndexOf('/');
    const prefix = slash >= 0 ? manifestPath.slice(0, slash + 1) : '';

    let manifestRaw: unknown;
    try {
      manifestRaw = JSON.parse(manifestEntry.getData().toString('utf8'));
    } catch {
      throw new BadRequestException('neostore.extension.json is not valid JSON');
    }
    const manifest = this.validateManifest(manifestRaw);

    const files: Record<string, string> = {};
    for (const e of entries) {
      const full = e.entryName.replace(/\\/g, '/');
      if (full.includes('..')) continue;
      if (prefix && !full.startsWith(prefix)) continue;
      const rel = prefix ? full.slice(prefix.length) : full;
      if (!rel || rel.includes('..')) continue;
      if (e.header.size > 1_500_000) {
        throw new BadRequestException(`File too large in ZIP: ${rel}`);
      }
      // Text package contents only — binaries are not needed for metadata install
      files[rel] = e.getData().toString('utf8');
    }
    if (!files['neostore.extension.json']) {
      files['neostore.extension.json'] = JSON.stringify(manifest, null, 2);
    }

    const payload = canonicalPackagePayload({ manifest, files });
    const checksumSha256 = createHash('sha256').update(payload).digest('hex');

    return this.installPackage(
      {
        manifest,
        files,
        checksumSha256,
        channel: manifest.official ? 'official' : 'community',
        source: `upload://zip/${manifest.id}@${manifest.version}`,
      },
      actor,
    );
  }

  async installFromRegistry(packageId: string, version?: string, actor?: string) {
    const catalog = this.loadRegistryCatalog();
    const pkg = catalog.find(
      (p) => p.id === packageId && (!version || p.version === version),
    );
    if (!pkg) throw new NotFoundException('Package not found in registry catalog');
    return this.installPackage(
      {
        manifest: pkg.manifest || pkg,
        files: pkg.files,
        checksumSha256: pkg.checksumSha256,
        signature: pkg.signature || undefined,
        channel: pkg.channel,
        source: pkg.packageUrl || `registry://${pkg.id}@${pkg.version}`,
      },
      actor,
    );
  }

  /** Install from pasted manifest JSON (local/dev). Still validates manifest + deps. */
  async installFromManifest(body: { manifest: unknown; sourceRepo?: string }, actor?: string) {
    const manifest = this.validateManifest(body.manifest);
    const files = { 'neostore.extension.json': JSON.stringify(manifest, null, 2) };
    const payload = canonicalPackagePayload({ manifest, files });
    const checksum = createHash('sha256').update(payload).digest('hex');
    // Dev path: allow unsigned with warning unless REQUIRE_SIGNATURE
    return this.installPackage(
      {
        manifest,
        files,
        checksumSha256: checksum,
        channel: manifest.official ? 'official' : 'community',
        source: body.sourceRepo || `local://${manifest.id}`,
      },
      actor,
    );
  }

  async installFromGit(_repository: string, _actor?: string) {
    throw new BadRequestException({
      message:
        'Raw GitHub/git install is disabled. Publish a signed registry package (manifest + files + checksumSha256).',
      docs: '/docs/EXTENSION-DEVELOPERS.md#installation',
      use: 'POST /api/admin/extensions/install/package or /install/registry',
    });
  }

  async previewInstall(manifestRaw: unknown) {
    const result = validateExtensionManifest(manifestRaw, CORE_VERSION);
    if (!result.ok || !result.manifest) {
      return {
        ok: false as const,
        errors: result.errors,
        warnings: result.warnings,
      };
    }
    const missingDeps: string[] = [];
    for (const dep of result.manifest.dependencies || []) {
      const depId = dep.includes('@') ? dep.split('@')[0] : dep;
      if (!this.host.getManifest(depId)) {
        const installed = await this.prisma.installedExtension.findUnique({ where: { extensionId: depId } });
        if (!installed) missingDeps.push(dep);
      }
    }
    return {
      ok: true as const,
      errors: result.errors,
      warnings: result.warnings,
      manifest: result.manifest,
      permissions: result.manifest.permissions,
      missingDependencies: missingDeps,
      coreVersion: CORE_VERSION,
    };
  }

  async setGlobalEnabled(extensionId: string, enabled: boolean, actor?: string) {
    const row = await this.prisma.installedExtension.findUnique({ where: { extensionId } });
    if (!row) throw new NotFoundException('Extension not installed');
    if (enabled) this.host.enable(extensionId);
    else this.host.disable(extensionId);
    await this.prisma.installedExtension.update({
      where: { extensionId },
      data: { status: enabled ? ExtensionStatus.enabled : ExtensionStatus.disabled },
    });
    await this.audit(enabled ? 'enable' : 'disable', extensionId, actor);
    await this.events.emit(enabled ? 'ExtensionEnabled' : 'ExtensionDisabled', { extensionId });
    return { ok: true, enabled, note: enabled ? undefined : 'Disabled — workspace settings retained' };
  }

  async setWorkspaceEnabled(workspaceId: string, extensionId: string, enabled: boolean, actor?: string) {
    const installed = await this.prisma.installedExtension.findUnique({ where: { extensionId } });
    if (!installed) throw new NotFoundException('Extension not installed');

    if (installed.type === 'theme' && enabled) {
      const themes = await this.prisma.installedExtension.findMany({ where: { type: 'theme' } });
      for (const t of themes) {
        if (t.extensionId === extensionId) continue;
        await this.prisma.workspaceExtension.upsert({
          where: {
            workspaceId_installedExtensionId: {
              workspaceId,
              installedExtensionId: t.id,
            },
          },
          create: {
            workspaceId,
            installedExtensionId: t.id,
            enabled: false,
            settings: {},
          },
          update: { enabled: false },
        });
        this.host.setWorkspaceEnabled(workspaceId, t.extensionId, false);
      }
      await this.prisma.storeProfile.updateMany({
        where: { workspaceId },
        data: { themeId: extensionId },
      });
    }

    const we = await this.prisma.workspaceExtension.upsert({
      where: {
        workspaceId_installedExtensionId: {
          workspaceId,
          installedExtensionId: installed.id,
        },
      },
      create: {
        workspaceId,
        installedExtensionId: installed.id,
        enabled,
        settings: {},
      },
      update: { enabled },
    });
    const existingSettings = (we.settings || {}) as Record<string, unknown>;
    const nextSettings = { ...existingSettings, enabled };
    const updated = await this.prisma.workspaceExtension.update({
      where: { id: we.id },
      data: {
        enabled,
        settings: nextSettings as Prisma.InputJsonValue,
      },
    });
    this.host.setWorkspaceEnabled(workspaceId, extensionId, enabled);
    this.host.setWorkspaceSettings(workspaceId, extensionId, {
      ...this.host.getWorkspaceSettings(workspaceId, extensionId),
      enabled,
    });
    await this.audit(enabled ? 'workspace_enable' : 'workspace_disable', extensionId, actor, {
      workspaceId,
    });
    return updated;
  }

  async updateWorkspaceSettings(
    workspaceId: string,
    extensionId: string,
    settings: Record<string, unknown>,
    actor?: string,
  ) {
    const installed = await this.prisma.installedExtension.findUnique({ where: { extensionId } });
    if (!installed) throw new NotFoundException('Extension not installed');
    const manifest = (installed.manifest || {}) as unknown as ExtensionManifest;
    const fields = manifest.contributes?.settings || [];
    const next: Record<string, unknown> = {
      ...(await this.getWorkspaceSettings(workspaceId, extensionId)),
    };
    for (const f of fields) {
      if (settings[f.key] === undefined) continue;
      if (f.type === 'secret' && settings[f.key]) {
        next[f.key] = this.encryptSecret(String(settings[f.key]));
        next[`${f.key}Set`] = true;
      } else {
        next[f.key] = settings[f.key];
      }
    }
    for (const [k, v] of Object.entries(settings)) {
      if (fields.some((f) => f.key === k)) continue;
      next[k] = v;
    }
    // Keep "Offer at checkout" in sync with workspace enable when the plugin exposes `enabled`.
    let enabledFlag: boolean | undefined;
    if (typeof next.enabled === 'boolean') enabledFlag = next.enabled;
    else if (next.enabled === 'true' || next.enabled === 'false') {
      enabledFlag = next.enabled === 'true';
      next.enabled = enabledFlag;
    }

    const we = await this.prisma.workspaceExtension.upsert({
      where: {
        workspaceId_installedExtensionId: {
          workspaceId,
          installedExtensionId: installed.id,
        },
      },
      create: {
        workspaceId,
        installedExtensionId: installed.id,
        enabled: enabledFlag ?? true,
        settings: next as Prisma.InputJsonValue,
      },
      update: {
        settings: next as Prisma.InputJsonValue,
        ...(enabledFlag === undefined ? {} : { enabled: enabledFlag }),
      },
    });
    const runtimeSettings = this.decryptSettingsForRuntime(next, fields);
    this.host.setWorkspaceSettings(workspaceId, extensionId, runtimeSettings);
    this.host.setWorkspaceEnabled(workspaceId, extensionId, we.enabled);
    await this.audit('settings_update', extensionId, actor, { workspaceId });
    return { ok: true, settings: this.redactSecrets(next, fields), workspaceEnabled: we.enabled };
  }

  async getWorkspaceSettings(workspaceId: string, extensionId: string) {
    const installed = await this.prisma.installedExtension.findUnique({ where: { extensionId } });
    if (!installed) return {};
    const we = await this.prisma.workspaceExtension.findUnique({
      where: {
        workspaceId_installedExtensionId: {
          workspaceId,
          installedExtensionId: installed.id,
        },
      },
    });
    return (we?.settings || {}) as Record<string, unknown>;
  }

  /** Disable/uninstall keeps data unless purgeData=true. */
  async uninstall(extensionId: string, opts: { purgeData?: boolean }, actor?: string) {
    const installed = await this.prisma.installedExtension.findUnique({
      where: { extensionId },
      include: { workspaces: true },
    });
    if (!installed) throw new NotFoundException('Not found');
    if (installed.sourceRepo?.startsWith('local://official') || (installed.manifest as any)?.official) {
      throw new BadRequestException('Cannot uninstall official bundled extensions — disable instead');
    }
    if (installed.workspaces.some((w) => w.enabled)) {
      throw new BadRequestException('Disable on all workspaces before uninstall');
    }

    if (opts.purgeData) {
      await this.prisma.workspaceExtension.deleteMany({ where: { installedExtensionId: installed.id } });
      await this.prisma.installedExtension.delete({ where: { id: installed.id } });
      const dir = join(extensionsRoot(), extensionId);
      if (existsSync(dir) && dir.startsWith(extensionsRoot())) {
        rmSync(dir, { recursive: true, force: true });
      }
    } else {
      // Retain workspace settings for re-install; mark uninstalled
      await this.prisma.workspaceExtension.updateMany({
        where: { installedExtensionId: installed.id },
        data: { enabled: false },
      });
      await this.prisma.installedExtension.update({
        where: { id: installed.id },
        data: { status: 'uninstalled' },
      });
    }

    try {
      this.host.disable(extensionId);
    } catch {
      /* not in memory */
    }
    await this.audit('uninstall', extensionId, actor, { purgeData: Boolean(opts.purgeData) });
    await this.events.emit('ExtensionUninstalled', { extensionId, purgeData: opts.purgeData });
    return {
      ok: true,
      dataPurged: Boolean(opts.purgeData),
      warning: opts.purgeData
        ? 'Workspace settings and package files were permanently removed.'
        : 'Extension marked uninstalled. Workspace settings were retained.',
    };
  }

  async menusForWorkspace(workspaceId: string, location: string) {
    return this.host.getMenuContributions(location, workspaceId).map((m) => ({
      ...m,
      href: String(m.href || '')
        .replace(/:workspaceId/g, workspaceId)
        .replace(/:id/g, workspaceId),
    }));
  }

  private encryptSecret(value: string) {
    const key = process.env.JWT_SECRET || (process.env.NODE_ENV === 'production' ? '' : 'neostore-dev-secret');
    if (!key) throw new Error('JWT_SECRET required to encrypt extension secrets');
    const iv = randomBytes(8).toString('hex');
    const mac = createHmac('sha256', key).update(iv + value).digest('hex').slice(0, 32);
    return `enc:${iv}:${mac}:${Buffer.from(value, 'utf8').toString('base64url')}`;
  }

  private tryDecryptSecret(value: string) {
    if (!value?.startsWith('enc:')) return value;
    const key = process.env.JWT_SECRET || (process.env.NODE_ENV === 'production' ? '' : 'neostore-dev-secret');
    if (!key) throw new Error('JWT_SECRET required to decrypt extension secrets');
    const parts = value.split(':');
    if (parts.length < 4) return '';
    const iv = parts[1];
    const mac = parts[2];
    const raw = Buffer.from(parts.slice(3).join(':'), 'base64url').toString('utf8');
    const expect = createHmac('sha256', key).update(iv + raw).digest('hex').slice(0, 32);
    if (mac !== expect) return '';
    return raw;
  }

  private decryptSettingsForRuntime(
    settings: Record<string, unknown>,
    fields: { key: string; type: string }[],
  ) {
    const out = { ...settings };
    for (const f of fields) {
      if (f.type === 'secret' && typeof out[f.key] === 'string') {
        out[f.key] = this.tryDecryptSecret(String(out[f.key]));
      }
    }
    return out;
  }

  private redactSecrets(settings: Record<string, unknown>, fields: { key: string; type: string }[]) {
    const out = { ...settings };
    for (const f of fields) {
      if (f.type === 'secret' && out[f.key]) {
        out[f.key] = '••••••••';
      }
    }
    return out;
  }

  readLocalManifest(extensionId: string) {
    const p = join(extensionsRoot(), safeId(extensionId), 'neostore.extension.json');
    if (!existsSync(p)) return null;
    return JSON.parse(readFileSync(p, 'utf8'));
  }
}
