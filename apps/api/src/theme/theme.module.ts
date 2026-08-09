import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Injectable,
  Module,
  Param,
  Post,
  Put,
  Query,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { Prisma } from '@prisma/client';
import {
  getThemeDefinition,
  findThemeDefinition,
  sanitizeThemeConfig,
  validateThemeConfig,
  deepMerge,
} from '@neostore/theme';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspaceGuardService, CatalogModule } from '../catalog/catalog.module';
import { ExtensionHost } from '../extensions/extension-host';
import { ExtensionsModule } from '../extensions/extensions.module';
import { AuditService } from '../auth/audit.service';
import { AuthModule } from '../auth/auth.module';
import { resolveStoreTheme } from './resolve-helpers';
import { ThemePackagesService } from './theme-packages.service';

function asRecord(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

@Injectable()
export class ThemeEngineService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: WorkspaceGuardService,
    private readonly host: ExtensionHost,
    private readonly audit: AuditService,
    private readonly packages: ThemePackagesService,
  ) {}

  listThemes() {
    return this.packages.listInstalled().map((t) => ({
      id: t.id,
      name: t.name,
      version: t.version,
      description: t.description,
      layouts: t.layouts,
      sections: t.sections,
      source: t.source,
    }));
  }

  async selectTheme(userId: string, workspaceId: string, themeId: string) {
    await this.access.requireMember(userId, workspaceId);
    const definition = findThemeDefinition(themeId);
    if (!definition) throw new BadRequestException(`Unknown theme: ${themeId}`);
    await this.prisma.storeProfile.update({
      where: { workspaceId },
      data: {
        themeId,
        themeDraft: definition.defaults as Prisma.InputJsonValue,
      },
    });
    await this.audit.log({
      actorUserId: userId,
      action: 'theme.select',
      entityType: 'StoreProfile',
      entityId: workspaceId,
      meta: { themeId },
    });
    return this.editorState(userId, workspaceId);
  }

  async installThemeZip(userId: string, workspaceId: string, file?: Express.Multer.File) {
    await this.access.requireMember(userId, workspaceId);
    if (!file?.buffer?.length) throw new BadRequestException('Upload a .zip theme package');
    const result = await this.packages.installFromZip(file.buffer);
    await this.audit.log({
      actorUserId: userId,
      action: 'theme.install_zip',
      entityType: 'ThemePackage',
      entityId: result.theme.id,
      meta: { workspaceId, version: result.theme.version },
    });
    return { ...result, availableThemes: this.listThemes() };
  }

  async getStore(workspaceId: string) {
    return this.prisma.storeProfile.findUniqueOrThrow({ where: { workspaceId } });
  }

  resolveForStore(
    store: {
      themeId?: string | null;
      themeConfig?: unknown;
      themeDraft?: unknown;
      homepageConfig?: unknown;
      branding?: unknown;
    },
    mode: 'published' | 'draft' = 'published',
  ) {
    return resolveStoreTheme(store, mode);
  }

  async editorState(userId: string, workspaceId: string) {
    await this.access.requireMember(userId, workspaceId);
    const store = await this.getStore(workspaceId);
    const definition = getThemeDefinition(store.themeId);
    const published = this.resolveForStore(store, 'published');
    const draft = this.resolveForStore(store, 'draft');
    const dirty =
      JSON.stringify(asRecord(store.themeDraft)) !== '{}' &&
      JSON.stringify(asRecord(store.themeDraft)) !== JSON.stringify(asRecord(store.themeConfig));

    return {
      themeId: store.themeId || definition.manifest.id,
      availableThemes: this.listThemes(),
      manifest: definition.manifest,
      schema: definition.schema,
      groups: definition.manifest.groups,
      defaults: definition.defaults,
      published: published.config,
      draft: draft.config,
      publishedAt: store.themePublishedAt,
      dirty: dirty || (Object.keys(asRecord(store.themeDraft)).length > 0 && JSON.stringify(store.themeDraft) !== JSON.stringify(store.themeConfig)),
      cssVars: draft.cssVars,
      previewRoutes: definition.manifest.previewRoutes || [],
      source: draft.source,
    };
  }

  async saveDraft(userId: string, workspaceId: string, body: { config?: Record<string, unknown>; themeId?: string }) {
    await this.access.requireMember(userId, workspaceId);
    const store = await this.getStore(workspaceId);
    const themeId = body.themeId || store.themeId || 'neostore.theme.marketplace';
    const definition = getThemeDefinition(themeId);
    const sanitized = sanitizeThemeConfig(definition.schema, body.config || {});
    const validation = validateThemeConfig(definition.schema, deepMerge(definition.defaults, sanitized));
    if (!validation.ok) {
      throw new BadRequestException({ message: 'Theme config invalid', errors: validation.errors });
    }

    const updated = await this.prisma.storeProfile.update({
      where: { workspaceId },
      data: {
        themeId,
        themeDraft: sanitized as Prisma.InputJsonValue,
      },
    });
    await this.audit.log({
      actorUserId: userId,
      action: 'theme.draft_save',
      entityType: 'StoreProfile',
      entityId: updated.id,
      meta: { themeId },
    });
    return this.editorState(userId, workspaceId);
  }

  async publish(userId: string, workspaceId: string) {
    await this.access.requireMember(userId, workspaceId);
    const store = await this.getStore(workspaceId);
    const definition = getThemeDefinition(store.themeId);
    const draftRaw = asRecord(store.themeDraft);
    const publishedRaw = asRecord(store.themeConfig);
    const toPublish = Object.keys(draftRaw).length ? draftRaw : publishedRaw;
    const sanitized = sanitizeThemeConfig(definition.schema, toPublish);
    const merged = deepMerge(definition.defaults, sanitized);
    const validation = validateThemeConfig(definition.schema, merged);
    if (!validation.ok) {
      throw new BadRequestException({ message: 'Theme config invalid', errors: validation.errors });
    }

    // Sync navigation / homepage presentation slots for backward-compatible consumers
    const homepagePatch = themeConfigToHomepage(merged);

    await this.prisma.storeProfile.update({
      where: { workspaceId },
      data: {
        themeConfig: sanitized as Prisma.InputJsonValue,
        themeDraft: sanitized as Prisma.InputJsonValue,
        themePublishedAt: new Date(),
        homepageConfig: {
          ...asRecord(store.homepageConfig),
          ...homepagePatch,
        } as Prisma.InputJsonValue,
        branding: {
          ...asRecord(store.branding),
          logoUrl: (asRecord(merged.brand).logoUrl as string) || undefined,
        } as Prisma.InputJsonValue,
      },
    });

    // Ensure theme extension marked active
    try {
      const themeId = store.themeId || definition.manifest.id;
      if (this.host.getTheme(themeId)) {
        /* activation via profile themeId is enough for resolve */
      }
    } catch {
      /* ignore */
    }

    await this.audit.log({
      actorUserId: userId,
      action: 'theme.publish',
      entityType: 'StoreProfile',
      entityId: store.id,
      meta: { themeId: store.themeId },
    });
    return this.editorState(userId, workspaceId);
  }

  async reset(userId: string, workspaceId: string, mode: 'draft' | 'defaults' = 'draft') {
    await this.access.requireMember(userId, workspaceId);
    const store = await this.getStore(workspaceId);
    if (mode === 'defaults') {
      const definition = getThemeDefinition(store.themeId);
      await this.prisma.storeProfile.update({
        where: { workspaceId },
        data: {
          themeDraft: definition.defaults as Prisma.InputJsonValue,
        },
      });
    } else {
      await this.prisma.storeProfile.update({
        where: { workspaceId },
        data: {
          themeDraft: asRecord(store.themeConfig) as Prisma.InputJsonValue,
        },
      });
    }
    await this.audit.log({
      actorUserId: userId,
      action: 'theme.reset',
      entityType: 'StoreProfile',
      entityId: store.id,
      meta: { mode },
    });
    return this.editorState(userId, workspaceId);
  }

  async previewCatalog(userId: string, workspaceId: string, mode: 'draft' | 'published' = 'draft') {
    await this.access.requireMember(userId, workspaceId);
    const store = await this.getStore(workspaceId);
    const theme = this.resolveForStore(store, mode);
    const [categories, products] = await Promise.all([
      this.prisma.category.findMany({
        where: { workspaceId, visible: true, enabled: true },
        orderBy: { sortOrder: 'asc' },
        take: 24,
      }),
      this.prisma.product.findMany({
        where: { workspaceId, visible: true, status: 'active' },
        include: { category: true },
        orderBy: [{ featured: 'desc' }, { sortOrder: 'asc' }],
        take: 24,
      }),
    ]);
    return {
      store: {
        title: store.title,
        slug: store.slug,
        description: store.description,
        defaultCurrency: store.defaultCurrency,
        themeId: store.themeId,
        theme: {
          id: theme.id,
          version: theme.version,
          name: theme.name,
          config: theme.config,
          cssVars: theme.cssVars,
          sections: theme.sections,
          layouts: theme.layouts,
          source: theme.source,
        },
      },
      categories,
      products: products.map((p) => ({
        ...p,
        quotaUnits: p.quotaUnits.toString(),
      })),
      previewMode: mode,
    };
  }
}

function themeConfigToHomepage(config: Record<string, unknown>) {
  const hero = asRecord(config.hero);
  const header = asRecord(config.header);
  const homepage = asRecord(config.homepage);
  const nav = Array.isArray(header.nav) ? header.nav : [];
  const trust = Array.isArray(homepage.trustBullets)
    ? (homepage.trustBullets as { text?: string }[]).map((b) => b.text || '').filter(Boolean)
    : [];
  return {
    hero: {
      headline: hero.headline || '',
      subhead: hero.subhead || '',
      ctaLabel: hero.ctaLabel || 'Browse catalog',
      ctaHref: hero.ctaHref || '/search',
    },
    trustBullets: trust,
    showCategoryRow: homepage.showCategories !== false,
    featuredMode: homepage.featuredMode || 'featured',
    showSearch: header.showSearch !== false,
    topMenu: nav.map((n: any, i: number) => ({
      id: `nav-${i}`,
      label: n.label,
      href: n.href,
      visible: true,
    })),
  };
}

@Controller('admin/workspaces/:workspaceId/theme')
@UseGuards(AuthGuard('jwt'))
export class ThemeAdminController {
  constructor(private readonly themes: ThemeEngineService) {}

  @Get()
  state(@Req() req: { user: { id: string } }, @Param('workspaceId') workspaceId: string) {
    return this.themes.editorState(req.user.id, workspaceId);
  }

  @Put('draft')
  saveDraft(
    @Req() req: { user: { id: string } },
    @Param('workspaceId') workspaceId: string,
    @Body() body: { config?: Record<string, unknown>; themeId?: string },
  ) {
    return this.themes.saveDraft(req.user.id, workspaceId, body || {});
  }

  @Post('publish')
  publish(@Req() req: { user: { id: string } }, @Param('workspaceId') workspaceId: string) {
    return this.themes.publish(req.user.id, workspaceId);
  }

  @Post('reset')
  reset(
    @Req() req: { user: { id: string } },
    @Param('workspaceId') workspaceId: string,
    @Body() body: { mode?: 'draft' | 'defaults' },
  ) {
    return this.themes.reset(req.user.id, workspaceId, body?.mode || 'draft');
  }

  @Get('preview')
  preview(
    @Req() req: { user: { id: string } },
    @Param('workspaceId') workspaceId: string,
    @Query('mode') mode?: 'draft' | 'published',
  ) {
    return this.themes.previewCatalog(req.user.id, workspaceId, mode || 'draft');
  }

  @Post('select')
  select(
    @Req() req: { user: { id: string } },
    @Param('workspaceId') workspaceId: string,
    @Body() body: { themeId?: string },
  ) {
    if (!body?.themeId) throw new BadRequestException('themeId required');
    return this.themes.selectTheme(req.user.id, workspaceId, body.themeId);
  }

  @Post('install/zip')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 8 * 1024 * 1024 },
      fileFilter: (_req, file, cb) => {
        const name = (file.originalname || '').toLowerCase();
        if (
          !name.endsWith('.zip') &&
          file.mimetype !== 'application/zip' &&
          file.mimetype !== 'application/x-zip-compressed'
        ) {
          return cb(new BadRequestException('Only .zip files are accepted') as any, false);
        }
        cb(null, true);
      },
    }),
  )
  installZip(
    @Req() req: { user: { id: string } },
    @Param('workspaceId') workspaceId: string,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    return this.themes.installThemeZip(req.user.id, workspaceId, file);
  }
}

@Module({
  imports: [CatalogModule, ExtensionsModule, AuthModule],
  providers: [ThemeEngineService, ThemePackagesService],
  controllers: [ThemeAdminController],
  exports: [ThemeEngineService, ThemePackagesService],
})
export class ThemeModule {}
