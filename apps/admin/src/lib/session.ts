export type ActiveContext =
  | { kind: 'platform' }
  | { kind: 'seller'; workspaceId: string; workspaceName?: string; workspaceSlug?: string }
  | { kind: 'customer' };

export type AuthWorkspace = {
  id: string;
  name?: string;
  slug?: string;
  role?: string;
  membershipRole?: string;
};

export type AuthSession = {
  token: string;
  refreshToken?: string;
  sessionId?: string;
  role?: string;
  email?: string;
  name?: string;
  emailVerified?: boolean;
  status?: string;
  workspaces: AuthWorkspace[];
  application?: {
    id: string;
    status: string;
    storeName?: string;
    reviewNote?: string | null;
  } | null;
};

const TOKEN_KEY = 'ns_admin_token';
const CONTEXT_KEY = 'ns_active_context';

export function saveSession(session: AuthSession) {
  localStorage.setItem(TOKEN_KEY, JSON.stringify(session));
}

export function loadSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(TOKEN_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AuthSession;
  } catch {
    return null;
  }
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(CONTEXT_KEY);
}

export function saveContext(ctx: ActiveContext) {
  localStorage.setItem(CONTEXT_KEY, JSON.stringify(ctx));
}

export function loadContext(session: AuthSession | null): ActiveContext {
  try {
    const raw = localStorage.getItem(CONTEXT_KEY);
    if (raw) return JSON.parse(raw) as ActiveContext;
  } catch {
    /* ignore */
  }
  if (session?.role === 'super_admin') return { kind: 'platform' };
  if (session?.workspaces?.[0]) {
    const w = session.workspaces[0];
    return { kind: 'seller', workspaceId: w.id, workspaceName: w.name, workspaceSlug: w.slug };
  }
  return { kind: 'customer' };
}

export function contextLabel(ctx: ActiveContext): string {
  if (ctx.kind === 'platform') return 'Super Admin';
  if (ctx.kind === 'seller') return ctx.workspaceName || ctx.workspaceSlug || 'Seller';
  return 'Customer';
}

export function sessionFromAuthResponse(data: any): AuthSession {
  const workspaces = (data.workspaces || (data.workspace ? [data.workspace] : [])).map((w: any) => ({
    id: w.id,
    name: w.name,
    slug: w.slug || w.store?.slug,
    membershipRole: w.membershipRole,
  }));
  return {
    token: data.accessToken || data.token,
    refreshToken: data.refreshToken,
    sessionId: data.sessionId,
    role: data.user?.role,
    email: data.user?.email,
    name: data.user?.name,
    emailVerified: data.user?.emailVerified,
    status: data.user?.status,
    workspaces,
    application: data.application || null,
  };
}
