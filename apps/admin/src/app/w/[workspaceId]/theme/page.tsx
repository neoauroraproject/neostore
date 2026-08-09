'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import type { ThemeSettingField, ThemeViewport } from '@neostore/theme';
import { configToCssVars } from '@neostore/theme';
import { Alert, Button, Badge } from '@neostore/ui';
import { useSellerSession } from '../../../../components/SellerShell';
import { api, workspacePath } from '../../../../lib/api';
import { ThemeSchemaForm } from '../../../../components/theme/ThemeSchemaForm';
import { ThemeLivePreview } from '../../../../components/theme/ThemeLivePreview';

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
  availableThemes?: { id: string; name: string; version: string }[];
};

export default function ThemeEditorPage() {
  const params = useParams<{ workspaceId: string }>();
  const workspaceId = params.workspaceId;
  const session = useSellerSession(workspaceId);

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
      if (editor.groups?.[0] && !group) setGroup(editor.groups[0].id);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [session?.token, workspaceId, previewMode, group]);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.token, workspaceId, previewMode]);

  const liveCss = useMemo(() => configToCssVars(config), [config]);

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
      setOk('Draft saved.');
      const prev = await api(workspacePath(workspaceId, '/theme/preview?mode=draft'), { token: session.token });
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
      // Save draft first so publish picks latest local edits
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
      setOk('Theme published to the live storefront.');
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
      setOk(mode === 'defaults' ? 'Reset to theme defaults.' : 'Draft reset to published.');
      const prev = await api(workspacePath(workspaceId, '/theme/preview?mode=draft'), { token: session.token });
      setPreview(prev);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  if (!session?.token) {
    return <div style={{ padding: 40 }}>Sign in required.</div>;
  }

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
        }}
      >
        <Link href={`/w/${workspaceId}`} style={{ fontWeight: 700, color: 'var(--ns-muted)', fontSize: 13 }}>
          ← Console
        </Link>
        <strong style={{ fontFamily: 'var(--ns-font-display)' }}>Theme</strong>
        {state?.themeId ? <Badge>{state.themeId.replace('neostore.theme.', '')}</Badge> : null}
        {state?.dirty ? <Badge tone="warning">Unpublished draft</Badge> : <Badge tone="success">In sync</Badge>}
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
        <Alert tone="success" title="Saved" style={{ margin: 12 }}>
          {ok}
        </Alert>
      ) : null}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(240px, 300px) minmax(0, 1fr) minmax(240px, 300px)',
          minHeight: 0,
        }}
        className="ns-theme-editor-grid"
      >
        {/* LEFT — settings groups */}
        <aside
          style={{
            borderRight: '1px solid var(--ns-border)',
            overflow: 'auto',
            padding: 14,
            background: 'var(--ns-surface-elevated)',
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--ns-muted)', marginBottom: 10 }}>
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
              onChange={setConfig}
              filterGroup={context ? null : group}
              filterContext={null}
            />
          ) : (
            <p style={{ color: 'var(--ns-muted)', fontSize: 13 }}>Loading schema…</p>
          )}
        </aside>

        {/* CENTER — live preview */}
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
            <Button size="sm" variant={route === 'product' ? 'primary' : 'secondary'} onClick={() => setRoute('product')}>
              Product
            </Button>
            <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--ns-muted)' }}>
              Live store data · {Object.keys(liveCss).length} CSS vars
            </span>
          </div>
          <ThemeLivePreview
            catalog={preview}
            config={previewMode === 'published' ? state?.published || config : config}
            viewport={viewport}
            route={route}
            activeContext={context}
            onSelectContext={(ctx) => {
              setContext(ctx);
              setGroup(null);
            }}
          />
        </main>

        {/* RIGHT — contextual */}
        <aside
          style={{
            borderLeft: '1px solid var(--ns-border)',
            overflow: 'auto',
            padding: 14,
            background: 'var(--ns-surface-elevated)',
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--ns-muted)', marginBottom: 10 }}>
            {context ? `Context · ${context}` : 'Contextual settings'}
          </div>
          {context && state ? (
            <ThemeSchemaForm
              schema={state.schema}
              config={config}
              onChange={setConfig}
              filterContext={context}
            />
          ) : (
            <p style={{ margin: 0, color: 'var(--ns-muted)', fontSize: 13, lineHeight: 1.5 }}>
              Click a region in the preview (header, hero, categories, products, footer) to edit related settings here.
              Theme source code cannot be edited — configuration is schema-driven and data-only.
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
