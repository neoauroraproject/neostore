'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import type { ThemeSettingField, ThemeViewport } from '@neostore/theme';
import { configToCssVars } from '@neostore/theme';
import { Alert, Button, Badge, Card } from '@neostore/ui';
import { useSellerSession } from '../../../../components/SellerShell';
import { API, api, workspacePath } from '../../../../lib/api';
import { ThemeSchemaForm } from '../../../../components/theme/ThemeSchemaForm';
import { ThemeLivePreview } from '../../../../components/theme/ThemeLivePreview';

type ThemeItem = {
  id: string;
  name: string;
  version: string;
  description?: string;
  source?: string;
};

type EditorState = {
  themeId: string;
  schema: ThemeSettingField[];
  groups: { id: string; label: string; description?: string }[];
  draft: Record<string, unknown>;
  published: Record<string, unknown>;
  defaults: Record<string, unknown>;
  dirty?: boolean;
  publishedAt?: string | null;
  cssVars?: Record<string, string>;
  availableThemes?: ThemeItem[];
};

export default function ThemeEditorPage() {
  const params = useParams<{ workspaceId: string }>();
  const workspaceId = params.workspaceId;
  const session = useSellerSession(workspaceId);
  const themeZipRef = useRef<HTMLInputElement>(null);

  const [state, setState] = useState<EditorState | null>(null);
  const [config, setConfig] = useState<Record<string, unknown>>({});
  const [preview, setPreview] = useState<any>(null);
  const [group, setGroup] = useState<string | null>('brand');
  const [context, setContext] = useState<string | null>(null);
  const [viewport, setViewport] = useState<ThemeViewport>('desktop');
  const [route, setRoute] = useState<'home' | 'product'>('home');
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [previewMode, setPreviewMode] = useState<'draft' | 'published'>('draft');
  const [showLibrary, setShowLibrary] = useState(false);

  const load = useCallback(async () => {
    if (!session?.token) return;
    setLoading(true);
    setError('');
    try {
      const [editor, prev] = await Promise.all([
        api<EditorState>(workspacePath(workspaceId, '/theme'), { token: session.token }),
        api(workspacePath(workspaceId, `/theme/preview?mode=${previewMode}`), { token: session.token }),
      ]);
      setState(editor);
      setConfig(editor.draft || {});
      setPreview(prev);
      if (editor.groups?.[0]) setGroup((g) => g || editor.groups[0].id);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [session?.token, workspaceId, previewMode]);

  useEffect(() => {
    void load();
  }, [load]);

  const liveCss = useMemo(() => configToCssVars(config), [config]);
  const liveConfig = previewMode === 'published' ? state?.published || config : config;

  function onConfigChange(next: Record<string, unknown>) {
    setConfig(next);
    if (previewMode === 'published') setPreviewMode('draft');
    setOk('');
  }

  async function saveDraft() {
    if (!session?.token) return;
    setBusy(true);
    setError('');
    setOk('');
    try {
      const next = await api<EditorState>(workspacePath(workspaceId, '/theme/draft'), {
        method: 'PUT',
        token: session.token,
        body: JSON.stringify({ config, themeId: state?.themeId }),
      });
      setState(next);
      setConfig(next.draft);
      setOk('Draft saved. Preview already shows your live edits.');
      const prev = await api(workspacePath(workspaceId, '/theme/preview?mode=draft'), {
        token: session.token,
      });
      setPreview(prev);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function publish() {
    if (!session?.token) return;
    setBusy(true);
    setError('');
    setOk('');
    try {
      await api(workspacePath(workspaceId, '/theme/draft'), {
        method: 'PUT',
        token: session.token,
        body: JSON.stringify({ config, themeId: state?.themeId }),
      });
      const next = await api<EditorState>(workspacePath(workspaceId, '/theme/publish'), {
        method: 'POST',
        token: session.token,
        body: '{}',
      });
      setState(next);
      setConfig(next.draft);
      setOk('Published — customers see this look on the live storefront.');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function reset(mode: 'draft' | 'defaults') {
    if (!session?.token) return;
    setBusy(true);
    setError('');
    setOk('');
    try {
      const next = await api<EditorState>(workspacePath(workspaceId, '/theme/reset'), {
        method: 'POST',
        token: session.token,
        body: JSON.stringify({ mode }),
      });
      setState(next);
      setConfig(next.draft);
      setPreviewMode('draft');
      setOk(mode === 'defaults' ? 'Reset to theme defaults.' : 'Draft reset to published.');
      const prev = await api(workspacePath(workspaceId, '/theme/preview?mode=draft'), {
        token: session.token,
      });
      setPreview(prev);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function selectTheme(themeId: string) {
    if (!session?.token || themeId === state?.themeId) return;
    if (!confirm('Switch theme? Your current draft will be replaced with this theme’s defaults.')) return;
    setBusy(true);
    setError('');
    setOk('');
    try {
      const next = await api<EditorState>(workspacePath(workspaceId, '/theme/select'), {
        method: 'POST',
        token: session.token,
        body: JSON.stringify({ themeId }),
      });
      setState(next);
      setConfig(next.draft);
      setPreviewMode('draft');
      setGroup(next.groups?.[0]?.id || 'brand');
      setContext(null);
      setOk(`Selected ${next.themeId.replace(/^.*\./, '')}.`);
      const prev = await api(workspacePath(workspaceId, '/theme/preview?mode=draft'), {
        token: session.token,
      });
      setPreview(prev);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function uploadThemeZip(file: File) {
    if (!session?.token) return;
    setBusy(true);
    setError('');
    setOk('');
    try {
      const body = new FormData();
      body.append('file', file);
      const res = await fetch(`${API}/admin/workspaces/${workspaceId}/theme/install/zip`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.token}` },
        body,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          typeof data?.message === 'string' ? data.message : `Upload failed (${res.status})`,
        );
      }
      setOk(`Theme “${data.theme?.name || 'package'}” installed. Select it below.`);
      setShowLibrary(true);
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
      if (themeZipRef.current) themeZipRef.current.value = '';
    }
  }

  if (!session?.token) {
    return <div style={{ padding: 40 }}>Sign in required.</div>;
  }

  const themes = state?.availableThemes || [];

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'grid',
        gridTemplateRows: '56px 1fr',
        background: 'var(--ns-bg)',
      }}
    >
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          padding: '0 16px',
          borderBottom: '1px solid var(--ns-border)',
          background: 'var(--ns-surface-elevated)',
          flexWrap: 'wrap',
        }}
      >
        <Link href={`/w/${workspaceId}`} style={{ fontWeight: 700, color: 'var(--ns-muted)', fontSize: 13 }}>
          ← Console
        </Link>
        <strong style={{ fontFamily: 'var(--ns-font-display)' }}>Theme</strong>
        {state?.themeId ? <Badge>{state.themeId.replace('neostore.theme.', '')}</Badge> : null}
        {state?.dirty ? <Badge tone="warning">Unpublished draft</Badge> : <Badge tone="success">In sync</Badge>}
        <Button size="sm" variant="secondary" disabled={busy} onClick={() => setShowLibrary((v) => !v)}>
          {showLibrary ? 'Hide themes' : 'Themes & upload'}
        </Button>
        <Link
          href={`/w/${workspaceId}/homepage`}
          style={{ fontSize: 13, fontWeight: 600, color: 'var(--ns-muted)' }}
        >
          Homepage content
        </Link>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => reset('draft')}>
            Reset draft
          </Button>
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => reset('defaults')}>
            Reset defaults
          </Button>
          <Button size="sm" variant="secondary" disabled={busy} onClick={saveDraft}>
            Save draft
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={busy}
            onClick={() => setPreviewMode((m) => (m === 'draft' ? 'published' : 'draft'))}
          >
            Preview: {previewMode}
          </Button>
          <Button size="sm" disabled={busy} onClick={publish}>
            Publish
          </Button>
        </div>
      </header>

      {error ? (
        <Alert tone="danger" title="Error" style={{ margin: 12 }}>
          {error}
        </Alert>
      ) : null}
      {ok ? (
        <Alert tone="success" title="OK" style={{ margin: 12 }}>
          {ok}
        </Alert>
      ) : null}

      {showLibrary ? (
        <div style={{ padding: 12, borderBottom: '1px solid var(--ns-border)', background: 'var(--ns-surface)' }}>
          <Card padding={16}>
            <div style={{ display: 'grid', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                <div>
                  <strong>Theme library</strong>
                  <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--ns-muted)' }}>
                    Pick a theme or upload a ZIP with <code>neostore.theme.json</code>. Edits apply live in the
                    preview; Publish pushes to the storefront.
                  </p>
                </div>
                <div>
                  <input
                    ref={themeZipRef}
                    type="file"
                    accept=".zip,application/zip"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void uploadThemeZip(f);
                    }}
                  />
                  <Button size="sm" disabled={busy} onClick={() => themeZipRef.current?.click()}>
                    Upload theme ZIP
                  </Button>
                </div>
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
                  gap: 10,
                }}
              >
                {themes.map((t) => {
                  const active = t.id === state?.themeId;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      disabled={busy}
                      onClick={() => void selectTheme(t.id)}
                      style={{
                        textAlign: 'left',
                        padding: 12,
                        borderRadius: 12,
                        border: `1px solid ${active ? 'var(--ns-accent)' : 'var(--ns-border)'}`,
                        background: active ? 'var(--ns-accent-soft)' : 'var(--ns-surface-elevated)',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: 13 }}>{t.name}</strong>
                        {active ? <Badge tone="success">Active</Badge> : null}
                        {t.source === 'official' ? <Badge>Official</Badge> : <Badge>Installed</Badge>}
                      </div>
                      <div style={{ marginTop: 4, fontSize: 12, color: 'var(--ns-muted)' }}>
                        v{t.version}
                        {t.description ? ` · ${t.description}` : ''}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </Card>
        </div>
      ) : null}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(240px, 300px) minmax(0, 1fr) minmax(240px, 300px)',
          minHeight: 0,
        }}
        className="ns-theme-editor-grid"
      >
        <aside
          style={{
            borderRight: '1px solid var(--ns-border)',
            overflow: 'auto',
            padding: 14,
            background: 'var(--ns-surface-elevated)',
          }}
        >
          <div
            style={{
              fontSize: 12,
              fontWeight: 700,
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
              color: 'var(--ns-muted)',
              marginBottom: 10,
            }}
          >
            Theme settings
          </div>
          <div style={{ display: 'grid', gap: 4, marginBottom: 16 }}>
            {(state?.groups || []).map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => {
                  setGroup(g.id);
                  setContext(null);
                }}
                style={{
                  textAlign: 'left',
                  padding: '10px 12px',
                  borderRadius: 10,
                  border: `1px solid ${group === g.id && !context ? 'var(--ns-accent)' : 'transparent'}`,
                  background: group === g.id && !context ? 'var(--ns-accent-soft)' : 'transparent',
                  cursor: 'pointer',
                  fontWeight: 600,
                  fontSize: 13,
                }}
              >
                {g.label}
              </button>
            ))}
          </div>
          {!loading && state ? (
            <ThemeSchemaForm
              schema={state.schema}
              config={config}
              onChange={onConfigChange}
              filterGroup={context ? null : group}
              filterContext={null}
              workspaceId={workspaceId}
              token={session.token}
            />
          ) : (
            <p style={{ color: 'var(--ns-muted)', fontSize: 13 }}>Loading schema…</p>
          )}
        </aside>

        <main style={{ overflow: 'auto', padding: 16, background: 'var(--ns-surface-sunken)' }}>
          <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap', alignItems: 'center' }}>
            {(['desktop', 'tablet', 'mobile'] as ThemeViewport[]).map((v) => (
              <Button key={v} size="sm" variant={viewport === v ? 'primary' : 'secondary'} onClick={() => setViewport(v)}>
                {v}
              </Button>
            ))}
            <span style={{ width: 1, height: 20, background: 'var(--ns-border)' }} />
            <Button size="sm" variant={route === 'home' ? 'primary' : 'secondary'} onClick={() => setRoute('home')}>
              Home
            </Button>
            <Button
              size="sm"
              variant={route === 'product' ? 'primary' : 'secondary'}
              onClick={() => setRoute('product')}
            >
              Product
            </Button>
            <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--ns-muted)' }}>
              {previewMode === 'draft' ? 'Live draft preview' : 'Published snapshot'} · {Object.keys(liveCss).length}{' '}
              CSS vars
            </span>
          </div>
          {previewMode === 'published' ? (
            <Alert tone="warning" title="Viewing published" style={{ marginBottom: 12 }}>
              Edits won’t show until you switch back to Preview: draft (happens automatically when you change a
              setting).
            </Alert>
          ) : null}
          <ThemeLivePreview
            catalog={preview}
            config={liveConfig}
            themeId={state?.themeId}
            viewport={viewport}
            route={route}
            activeContext={context}
            onSelectContext={(ctx) => {
              setContext(ctx);
              setGroup(null);
            }}
          />
        </main>

        <aside
          style={{
            borderLeft: '1px solid var(--ns-border)',
            overflow: 'auto',
            padding: 14,
            background: 'var(--ns-surface-elevated)',
          }}
        >
          <div
            style={{
              fontSize: 12,
              fontWeight: 700,
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
              color: 'var(--ns-muted)',
              marginBottom: 10,
            }}
          >
            {context ? `Context · ${context}` : 'Contextual settings'}
          </div>
          {context && state ? (
            <ThemeSchemaForm
              schema={state.schema}
              config={config}
              onChange={onConfigChange}
              filterContext={context}
              workspaceId={workspaceId}
              token={session.token}
            />
          ) : (
            <p style={{ margin: 0, color: 'var(--ns-muted)', fontSize: 13, lineHeight: 1.5 }}>
              Click a region in the preview (header, hero, categories, products, footer) to edit related settings
              here. Colors, logo, and copy update the preview immediately.
            </p>
          )}
        </aside>
      </div>

      <style>{`
        @media (max-width: 1100px) {
          .ns-theme-editor-grid {
            grid-template-columns: 1fr !important;
          }
          .ns-theme-editor-grid > aside:last-child {
            border-left: 0 !important;
            border-top: 1px solid var(--ns-border);
          }
        }
      `}</style>
    </div>
  );
}
