'use client';

import type { FormEvent } from 'react';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  Alert,
  Button,
  Card,
  EmptyState,
  Input,
  PageHeader,
  Select,
  TextArea,
} from '@neostore/ui';
import { SellerShell, useSellerSession } from '../../../../../components/SellerShell';
import { API, api, workspacePath } from '../../../../../lib/api';

const fieldLabel: React.CSSProperties = { display: 'grid', gap: 6, fontSize: 13, fontWeight: 600 };

const STEPS = [
  { id: 'basic', label: 'Basic' },
  { id: 'delivery', label: 'Delivery' },
  { id: 'pricing', label: 'Pricing' },
  { id: 'publish', label: 'Publishing' },
] as const;

type InstantKind = 'voucher' | 'file' | 'api' | 'custom';

export default function NewProductPage() {
  const params = useParams<{ workspaceId: string }>();
  const workspaceId = params.workspaceId;
  const session = useSellerSession(workspaceId);
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [categories, setCategories] = useState<any[]>([]);
  const [blueprints, setBlueprints] = useState<any[]>([]);
  const [pools, setPools] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [instantKind, setInstantKind] = useState<InstantKind>('voucher');
  const [form, setForm] = useState({
    name: '',
    description: '',
    type: 'Digital',
    categoryId: '',
    blueprintId: '',
    deliveryMode: 'manual',
    poolId: '',
    priceUsd: '',
    priceToman: '',
    deliverWithinMinutes: '60',
    processingInstructions: '',
    imageUrl: '',
    featured: false,
    visible: true,
    priceBase: 'USD',
    acceptedAssets: ['USDT_TRC20', 'USDT_BEP20', 'USDC_POLYGON'] as string[],
  });
  const ASSETS = [
    { id: 'USDT_TRC20', label: 'USDT (TRC20)' },
    { id: 'USDT_BEP20', label: 'USDT (BEP20)' },
    { id: 'USDC_POLYGON', label: 'USDC (Polygon)' },
  ];

  useEffect(() => {
    if (!session?.token) return;
    Promise.all([
      api<any[]>(workspacePath(workspaceId, '/categories'), { token: session.token }),
      api<any[]>(workspacePath(workspaceId, '/blueprints'), { token: session.token }),
      api<any[]>(workspacePath(workspaceId, '/inventory/pools'), { token: session.token }).catch(() => []),
    ])
      .then(async ([cats, bps, poolList]) => {
        let nextBps = bps || [];
        if (!nextBps.length) {
          const b = await api<any>(workspacePath(workspaceId, '/blueprints'), {
            method: 'POST',
            token: session.token,
            body: JSON.stringify({ name: 'Manual Delivery', providerType: 'neostore.delivery.manual' }),
          });
          nextBps = [b];
        }
        setCategories(cats || []);
        setBlueprints(nextBps);
        setPools(poolList || []);
        setForm((f) => ({
          ...f,
          categoryId: cats?.[0]?.id || '',
          blueprintId:
            nextBps.find((b: any) => b.providerType === 'neostore.delivery.manual')?.id ||
            nextBps[0]?.id ||
            '',
          poolId: poolList?.[0]?.id || '',
        }));
      })
      .catch((e) => setError(e.message));
  }, [session?.token, workspaceId]);

  const instantAvailable = instantKind === 'voucher';

  async function uploadImage(file: File) {
    if (!session?.token) return;
    setUploading(true);
    setError('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch(`${API}${workspacePath(workspaceId, '/media')}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.token}` },
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message || 'Upload failed');
      setForm((f) => ({ ...f, imageUrl: data.url }));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setUploading(false);
    }
  }

  async function resolveBlueprintId(): Promise<string> {
    if (!session?.token) throw new Error('Not signed in');
    if (form.deliveryMode === 'manual') {
      const manual =
        blueprints.find((b) => b.providerType === 'neostore.delivery.manual') ||
        (await api<any>(workspacePath(workspaceId, '/blueprints'), {
          method: 'POST',
          token: session.token,
          body: JSON.stringify({ name: 'Manual Delivery', providerType: 'neostore.delivery.manual' }),
        }));
      return manual.id;
    }
    if (!instantAvailable) {
      throw new Error(`${instantKind} delivery requires a delivery plugin that is not installed.`);
    }
    if (!form.poolId) throw new Error('Select a voucher pool for instant delivery');
    const existing = blueprints.find((b) => {
      if (b.providerType !== 'neostore.delivery.entitlement_code') return false;
      const cfg = b.providerConfig || {};
      return cfg.poolId === form.poolId;
    });
    if (existing) return existing.id;
    const pool = pools.find((p) => p.id === form.poolId);
    const created = await api<any>(workspacePath(workspaceId, '/blueprints'), {
      method: 'POST',
      token: session.token,
      body: JSON.stringify({
        name: `Pool: ${pool?.name || 'codes'}`,
        providerType: 'neostore.delivery.entitlement_code',
        providerConfig: { poolId: form.poolId },
      }),
    });
    return created.id;
  }

  function validateStep(i: number): string | null {
    if (i === 0) {
      if (!form.name.trim()) return 'Product name is required.';
      if (!form.categoryId) return 'Select a category.';
    }
    if (i === 1) {
      if (form.deliveryMode === 'instant') {
        if (!instantAvailable) return 'Choose Voucher Pool or switch to Manual delivery.';
        if (!form.poolId) return 'Select a voucher pool.';
      }
    }
    if (i === 2) {
      if (form.priceUsd === '' || Number.isNaN(Number(form.priceUsd))) return 'USD price is required.';
    }
    return null;
  }

  function next() {
    const err = validateStep(step);
    if (err) {
      setError(err);
      return;
    }
    setError('');
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  }

  function back() {
    setError('');
    setStep((s) => Math.max(0, s - 1));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!session?.token) return;
    for (let i = 0; i < STEPS.length; i++) {
      const err = validateStep(i);
      if (err) {
        setStep(i);
        setError(err);
        return;
      }
    }
    setSaving(true);
    setError('');
    try {
      const blueprintId = await resolveBlueprintId();
      const typeFields: Record<string, unknown> = {};
      if (form.deliveryMode === 'manual' && form.processingInstructions.trim()) {
        typeFields.processingInstructions = form.processingInstructions.trim();
      }
      if (form.deliveryMode === 'instant') {
        typeFields.instantKind = instantKind;
      }
      await api(workspacePath(workspaceId, '/products'), {
        method: 'POST',
        token: session.token,
        body: JSON.stringify({
          name: form.name,
          description: form.description,
          type: form.type,
          categoryId: form.categoryId,
          blueprintId,
          deliveryMode: form.deliveryMode,
          priceUsd: Number(form.priceUsd || 0),
          priceToman: form.priceToman ? Number(form.priceToman) : null,
          featured: form.featured,
          visible: form.visible,
          imageUrl: form.imageUrl || null,
          deliverWithinMinutes:
            form.deliveryMode === 'manual' ? Number(form.deliverWithinMinutes || 60) : null,
          stockUnlimited: form.deliveryMode !== 'instant',
          priceBase: form.priceBase || 'USD',
          acceptedAssets: form.acceptedAssets,
          typeFields,
        }),
      });
      router.push(`/w/${workspaceId}/products`);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const summary = useMemo(
    () => ({
      name: form.name || 'Untitled',
      type: form.type,
      delivery:
        form.deliveryMode === 'manual'
          ? `Manual · ${form.deliverWithinMinutes}m SLA`
          : `Instant · ${instantKind}`,
      price: `${form.priceUsd || 0} ${form.priceBase}`,
      visibility: form.visible ? 'Visible' : 'Hidden',
    }),
    [form, instantKind],
  );

  return (
    <SellerShell workspaceId={workspaceId}>
      <PageHeader
        eyebrow="Catalog"
        title="New product"
        description="Guided create — fields adapt to product type and delivery mode."
        actions={
          <Link href={`/w/${workspaceId}/products`}>
            <Button variant="secondary" size="sm">
              Cancel
            </Button>
          </Link>
        }
      />
      {!categories.length ? (
        <EmptyState
          icon="grid"
          title="Category required"
          description="Create at least one category before adding products."
          action={
            <Link href={`/w/${workspaceId}/categories`}>
              <Button>Manage categories</Button>
            </Link>
          }
        />
      ) : (
        <div style={{ maxWidth: 720, display: 'grid', gap: 16 }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: `repeat(${STEPS.length}, 1fr)`,
              gap: 8,
            }}
          >
            {STEPS.map((s, i) => {
              const active = i === step;
              const done = i < step;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    if (i < step) setStep(i);
                  }}
                  style={{
                    textAlign: 'left',
                    padding: '12px 14px',
                    borderRadius: 12,
                    border: `1px solid ${active ? 'var(--ns-accent)' : 'var(--ns-border)'}`,
                    background: active ? 'var(--ns-accent-soft)' : 'var(--ns-surface-elevated)',
                    color: active ? 'var(--ns-accent-ink)' : done ? 'var(--ns-ink)' : 'var(--ns-muted)',
                    cursor: i <= step ? 'pointer' : 'default',
                    fontWeight: 700,
                    fontSize: 13,
                  }}
                >
                  <span style={{ display: 'block', fontSize: 11, opacity: 0.75, marginBottom: 4 }}>
                    Step {i + 1}
                  </span>
                  {s.label}
                </button>
              );
            })}
          </div>

          <Card padding={24}>
            <form onSubmit={onSubmit} style={{ display: 'grid', gap: 14 }}>
              {step === 0 ? (
                <>
                  <label style={fieldLabel}>
                    Name
                    <Input
                      required
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder="Product name"
                    />
                  </label>
                  <label style={fieldLabel}>
                    Description
                    <TextArea
                      value={form.description}
                      onChange={(e) => setForm({ ...form, description: e.target.value })}
                      placeholder="What customers receive"
                    />
                  </label>
                  <label style={fieldLabel}>
                    Category
                    <Select
                      required
                      value={form.categoryId}
                      onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </Select>
                  </label>
                  <label style={fieldLabel}>
                    Product type
                    <Select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                      {['Digital', 'Voucher', 'License', 'Subscription', 'Service'].map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </Select>
                  </label>
                  <label style={fieldLabel}>
                    Image
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void uploadImage(f);
                      }}
                    />
                    {uploading ? <span style={{ color: 'var(--ns-muted)' }}>Uploading…</span> : null}
                    {form.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={form.imageUrl}
                        alt=""
                        style={{ width: 120, height: 80, objectFit: 'cover', borderRadius: 10 }}
                      />
                    ) : null}
                  </label>
                </>
              ) : null}

              {step === 1 ? (
                <>
                  <label style={fieldLabel}>
                    Delivery mode
                    <Select
                      value={form.deliveryMode}
                      onChange={(e) => setForm({ ...form, deliveryMode: e.target.value })}
                    >
                      <option value="manual">Manual delivery</option>
                      <option value="instant">Instant delivery</option>
                    </Select>
                  </label>

                  {form.deliveryMode === 'instant' ? (
                    <>
                      <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(2, 1fr)' }}>
                        {(
                          [
                            ['voucher', 'Voucher pool'],
                            ['file', 'File'],
                            ['api', 'API'],
                            ['custom', 'Custom'],
                          ] as const
                        ).map(([id, label]) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setInstantKind(id)}
                            style={{
                              padding: 14,
                              borderRadius: 12,
                              border: `1px solid ${instantKind === id ? 'var(--ns-accent)' : 'var(--ns-border)'}`,
                              background: instantKind === id ? 'var(--ns-accent-soft)' : 'var(--ns-surface)',
                              fontWeight: 600,
                              cursor: 'pointer',
                              textAlign: 'left',
                            }}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                      {instantKind === 'voucher' ? (
                        <label style={fieldLabel}>
                          Voucher pool
                          {pools.length === 0 ? (
                            <Alert tone="warning" title="No pools">
                              <Link href={`/w/${workspaceId}/inventory`}>Create an inventory pool</Link> first.
                            </Alert>
                          ) : (
                            <Select
                              required
                              value={form.poolId}
                              onChange={(e) => setForm({ ...form, poolId: e.target.value })}
                            >
                              {pools.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name} ({p.remaining} left)
                                </option>
                              ))}
                            </Select>
                          )}
                        </label>
                      ) : (
                        <Alert tone="warning" title={`${instantKind} delivery not installed`}>
                          Only Voucher Pool is wired through the entitlement_code delivery plugin. Install a matching
                          delivery extension or switch to Manual.
                        </Alert>
                      )}
                    </>
                  ) : (
                    <>
                      <label style={fieldLabel}>
                        SLA — deliver within (minutes)
                        <Input
                          type="number"
                          min={1}
                          value={form.deliverWithinMinutes}
                          onChange={(e) => setForm({ ...form, deliverWithinMinutes: e.target.value })}
                        />
                      </label>
                      <label style={fieldLabel}>
                        Processing instructions
                        <TextArea
                          value={form.processingInstructions}
                          onChange={(e) => setForm({ ...form, processingInstructions: e.target.value })}
                          placeholder="Internal notes for operators fulfilling this product"
                        />
                      </label>
                    </>
                  )}
                </>
              ) : null}

              {step === 2 ? (
                <>
                  <div style={{ display: 'grid', gap: 12, gridTemplateColumns: '1fr 1fr' }}>
                    <label style={fieldLabel}>
                      Price USD
                      <Input
                        required
                        value={form.priceUsd}
                        onChange={(e) => setForm({ ...form, priceUsd: e.target.value })}
                      />
                    </label>
                    <label style={fieldLabel}>
                      Price IRT
                      <Input
                        value={form.priceToman}
                        onChange={(e) => setForm({ ...form, priceToman: e.target.value })}
                      />
                    </label>
                  </div>
                  <label style={fieldLabel}>
                    Price base
                    <Select
                      value={form.priceBase}
                      onChange={(e) => setForm({ ...form, priceBase: e.target.value })}
                    >
                      <option value="USD">USD</option>
                      <option value="USDT">USDT</option>
                    </Select>
                  </label>
                  <div style={{ display: 'grid', gap: 8 }}>
                    <strong style={{ fontSize: 13 }}>Accepted crypto assets</strong>
                    {ASSETS.map((a) => (
                      <label key={a.id} style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14 }}>
                        <input
                          type="checkbox"
                          checked={form.acceptedAssets.includes(a.id)}
                          onChange={(e) => {
                            const set = new Set(form.acceptedAssets);
                            if (e.target.checked) set.add(a.id);
                            else set.delete(a.id);
                            setForm({ ...form, acceptedAssets: [...set] });
                          }}
                        />
                        {a.label}
                      </label>
                    ))}
                  </div>
                </>
              ) : null}

              {step === 3 ? (
                <>
                  <div
                    style={{
                      display: 'grid',
                      gap: 8,
                      padding: 14,
                      borderRadius: 12,
                      background: 'var(--ns-surface-sunken)',
                      fontSize: 14,
                    }}
                  >
                    <div>
                      <strong>{summary.name}</strong>
                    </div>
                    <div style={{ color: 'var(--ns-muted)' }}>Type · {summary.type}</div>
                    <div style={{ color: 'var(--ns-muted)' }}>Delivery · {summary.delivery}</div>
                    <div style={{ color: 'var(--ns-muted)' }}>Price · {summary.price}</div>
                    <div style={{ color: 'var(--ns-muted)' }}>Store · {summary.visibility}</div>
                  </div>
                  <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14 }}>
                    <input
                      type="checkbox"
                      checked={form.featured}
                      onChange={(e) => setForm({ ...form, featured: e.target.checked })}
                    />
                    Featured on homepage
                  </label>
                  <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14 }}>
                    <input
                      type="checkbox"
                      checked={form.visible}
                      onChange={(e) => setForm({ ...form, visible: e.target.checked })}
                    />
                    Visible in storefront
                  </label>
                </>
              ) : null}

              {error ? <Alert tone="danger">{error}</Alert> : null}

              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, marginTop: 4 }}>
                <Button type="button" variant="secondary" disabled={step === 0} onClick={back}>
                  Back
                </Button>
                {step < STEPS.length - 1 ? (
                  <Button type="button" onClick={next}>
                    Continue
                  </Button>
                ) : (
                  <Button
                    type="submit"
                    disabled={
                      saving ||
                      (form.deliveryMode === 'instant' && (!instantAvailable || !form.poolId))
                    }
                  >
                    {saving ? 'Publishing…' : 'Create product'}
                  </Button>
                )}
              </div>
            </form>
          </Card>
        </div>
      )}
    </SellerShell>
  );
}
