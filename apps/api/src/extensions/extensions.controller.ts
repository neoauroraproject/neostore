import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  BadRequestException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { ExtensionHost } from './extension-host';
import { PluginManagerService } from './plugin-manager.service';
import type { ExtensionType } from './types';
import { WorkspaceGuardService } from '../catalog/catalog.module';
import { PlatformService } from '../platform/platform.module';
import { CORE_VERSION, EXTENSION_TYPES, PERMISSIONS } from '@neostore/sdk';

@Controller('admin/extensions')
@UseGuards(AuthGuard('jwt'))
export class ExtensionsController {
  constructor(
    private readonly host: ExtensionHost,
    private readonly plugins: PluginManagerService,
    private readonly platform: PlatformService,
  ) {}

  @Get()
  async list(@Req() req: { user: { id: string } }, @Query('type') type?: ExtensionType) {
    await this.platform.requireSuper(req.user.id);
    const installed = await this.plugins.listInstalled();
    return {
      coreVersion: CORE_VERSION,
      runtime: this.host.list(type),
      installed,
      available: this.plugins.listAvailable(),
      types: EXTENSION_TYPES,
      permissions: PERMISSIONS,
    };
  }

  @Get('manager')
  async manager(@Req() req: { user: { id: string } }, @Query('tab') tab?: string) {
    await this.platform.requireSuper(req.user.id);
    return this.plugins.manager(tab || 'installed');
  }

  @Get('registry')
  async registry(@Req() req: { user: { id: string } }) {
    await this.platform.requireSuper(req.user.id);
    return { packages: this.plugins.loadRegistryCatalog(), coreVersion: CORE_VERSION };
  }

  @Post('install/preview')
  async preview(@Req() req: { user: { id: string } }, @Body() body: { manifest: unknown }) {
    await this.platform.requireSuper(req.user.id);
    return this.plugins.previewInstall(body.manifest);
  }

  @Post('install/package')
  async installPackage(
    @Req() req: { user: { id: string } },
    @Body()
    body: {
      manifest: unknown;
      files?: Record<string, string>;
      checksumSha256: string;
      signature?: string;
      channel?: 'official' | 'community';
      source?: string;
    },
  ) {
    await this.platform.requireSuper(req.user.id);
    return this.plugins.installPackage(body, req.user.id);
  }

  @Post('install/registry')
  async installRegistry(
    @Req() req: { user: { id: string } },
    @Body() body: { packageId: string; version?: string },
  ) {
    await this.platform.requireSuper(req.user.id);
    return this.plugins.installFromRegistry(body.packageId, body.version, req.user.id);
  }

  @Post('install/zip')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 8 * 1024 * 1024 },
      fileFilter: (_req, file, cb) => {
        const name = (file.originalname || '').toLowerCase();
        if (!name.endsWith('.zip') && file.mimetype !== 'application/zip' && file.mimetype !== 'application/x-zip-compressed') {
          return cb(new BadRequestException('Only .zip files are accepted') as any, false);
        }
        cb(null, true);
      },
    }),
  )
  async installZip(
    @Req() req: { user: { id: string } },
    @UploadedFile() file?: Express.Multer.File,
  ) {
    await this.platform.requireSuper(req.user.id);
    if (!file?.buffer?.length) throw new BadRequestException('Upload a .zip plugin package');
    return this.plugins.installFromZip(file.buffer, req.user.id);
  }

  @Get(':id')
  async getOne(@Req() req: { user: { id: string } }, @Param('id') id: string) {
    await this.platform.requireSuper(req.user.id);
    const installed = (await this.plugins.listInstalled()).find(
      (e: { extensionId: string }) => e.extensionId === id,
    );
    const runtime = this.host.list().find((e) => e.id === id);
    if (!installed && !runtime) {
      throw new BadRequestException('Extension not found');
    }
    return {
      coreVersion: CORE_VERSION,
      installed: installed || null,
      runtime: runtime || null,
      permissions: PERMISSIONS,
    };
  }

  @Post('install/manifest')
  async installManifest(
    @Req() req: { user: { id: string } },
    @Body() body: { manifest: unknown; sourceRepo?: string },
  ) {
    await this.platform.requireSuper(req.user.id);
    return this.plugins.installFromManifest(body, req.user.id);
  }

  @Post('install/git')
  async installGit(@Req() req: { user: { id: string } }, @Body() body: { repository: string }) {
    await this.platform.requireSuper(req.user.id);
    return this.plugins.installFromGit(body.repository, req.user.id);
  }

  @Post(':id/enable')
  async enable(@Req() req: { user: { id: string } }, @Param('id') id: string) {
    await this.platform.requireSuper(req.user.id);
    return this.plugins.setGlobalEnabled(id, true, req.user.id);
  }

  @Post(':id/disable')
  async disable(@Req() req: { user: { id: string } }, @Param('id') id: string) {
    await this.platform.requireSuper(req.user.id);
    return this.plugins.setGlobalEnabled(id, false, req.user.id);
  }

  @Delete(':id')
  async uninstall(
    @Req() req: { user: { id: string } },
    @Param('id') id: string,
    @Query('purge') purge?: string,
  ) {
    await this.platform.requireSuper(req.user.id);
    return this.plugins.uninstall(id, { purgeData: purge === '1' || purge === 'true' }, req.user.id);
  }
}

@Controller('admin/workspaces/:workspaceId/extensions')
@UseGuards(AuthGuard('jwt'))
export class WorkspaceExtensionsController {
  constructor(
    private readonly plugins: PluginManagerService,
    private readonly host: ExtensionHost,
    private readonly access: WorkspaceGuardService,
  ) {}

  @Get()
  async list(@Req() req: { user: { id: string } }, @Param('workspaceId') workspaceId: string) {
    await this.access.requireMember(req.user.id, workspaceId);
    const runtime = this.host.list();
    const withState = await Promise.all(
      runtime.map(async (e) => {
        const settings = await this.plugins.getWorkspaceSettings(workspaceId, e.id);
        return {
          ...e,
          workspaceEnabled: this.host.isEnabled(e.id, workspaceId),
          settings,
          menus: (e.contributes?.menus || []).map((m) => ({
            ...m,
            href: m.href.replace(':workspaceId', workspaceId).replace(':id', workspaceId),
          })),
        };
      }),
    );
    return {
      extensions: withState,
      menus: {
        seller: await this.plugins.menusForWorkspace(workspaceId, 'admin.seller'),
      },
    };
  }

  @Post(':extensionId/enable')
  async enable(
    @Req() req: { user: { id: string } },
    @Param('workspaceId') workspaceId: string,
    @Param('extensionId') extensionId: string,
  ) {
    await this.access.requireMember(req.user.id, workspaceId);
    return this.plugins.setWorkspaceEnabled(workspaceId, extensionId, true, req.user.id);
  }

  @Post(':extensionId/disable')
  async disable(
    @Req() req: { user: { id: string } },
    @Param('workspaceId') workspaceId: string,
    @Param('extensionId') extensionId: string,
  ) {
    await this.access.requireMember(req.user.id, workspaceId);
    return this.plugins.setWorkspaceEnabled(workspaceId, extensionId, false, req.user.id);
  }

  @Patch(':extensionId/settings')
  async settings(
    @Req() req: { user: { id: string } },
    @Param('workspaceId') workspaceId: string,
    @Param('extensionId') extensionId: string,
    @Body() body: Record<string, unknown>,
  ) {
    await this.access.requireMember(req.user.id, workspaceId);
    return this.plugins.updateWorkspaceSettings(workspaceId, extensionId, body, req.user.id);
  }
}
