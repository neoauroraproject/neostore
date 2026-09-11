'use client';

import type { FormEvent } from 'react';
import { useEffect, useState } from 'react';
import { Alert, Badge, Button, Card, Input, PageHeader, Skeleton } from '@neostore/ui';
import { api } from '../../../lib/api';
import { loadSession } from '../../../lib/session';

const label: React.CSSProperties = { display: 'grid', gap: 6, fontSize: 13, fontWeight: 600 };

type PaymentsConfig = {
  webhookUrl?: string;
  modes?: {
    neoPaymentsEnabled?: boolean;
    allowSellerOwnedGateways?: boolean;
    allowSellerCryptoWallet?: boolean;
  };
  fees?: { globalPercent?: number };
  providers?: {
    platform_crypto?: {
      enabled?: boolean;
      testMode?: boolean;
      apiKey?: string;
      ipnSecret?: string;
      hasApiKey?: boolean;
      hasIpnSecret?: boolean;
      minAmount?: number;
      feePercent?: number;
      lastWebhookAt?: string;
      lastWebhookOk?: boolean;
      lastWebhookReason?: string;
    };
  };
};

export default function PlatformPaymentsPage() {
  const [token, setToken] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [ok, setOk] = useState('');
  const [error, setError] = useState('');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [modes, setModes] = useState({
    neoPaymentsEnabled: false,
    allowSellerOwnedGateways: true,
    allowSellerCryptoWallet: true,
  });
  const [globalPercent, setGlobalPercent] = useState('10');
  const [crypto, setCrypto] = useState({
    enabled: false,
    testMode: true,
    apiKey: '',
    ipnSecret: '',
    hasApiKey: false,
    minAmount: '0',
    feePercent: '',
    lastWebhookAt: '',
    lastWebhookOk: undefined as boolean | undefined,
    lastWebhookReason: '',
  });

  async function load(t: string) {
    const d = await api<PaymentsConfig>('/admin/platform/payments', { token: t });
    setWebhookUrl(d.webhookUrl || '');
    setModes({
      neoPaymentsEnabled: Boolean(d.modes?.neoPaymentsEnabled),
      allowSellerOwnedGateways: d.modes?.allowSellerOwnedGateways !== false,
      allowSellerCryptoWallet: d.modes?.allowSellerCryptoWallet !== false,
    });
    setGlobalPercent(String(((d.fees?.globalPercent ?? 0.1) * 100).toFixed(2).replace(/\.00$/, '')));
    const p = d.providers?.platform_crypto || {};
    setCrypto({
      enabled: Boolean(p.enabled),
      testMode: p.testMode !== false,
      apiKey: '',
      ipnSecret: '',
      hasApiKey: Boolean(p.hasApiKey),
      minAmount: String(p.minAmount ?? 0),
      feePercent: p.feePercent == null ? '' : String((p.feePercent * 100).toFixed(2).replace(/\.00$/, '')),
      lastWebhookAt: p.lastWebhookAt || '',
      lastWebhookOk: p.lastWebhookOk,
      lastWebhookReason: p.lastWebhookReason || '',
    });
  }

  useEffect(() => {
    const s = loadSession();
    if (!s?.token) return;
    setToken(s.token);
    load(s.token)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    setSaving(true);
    setError('');
    setOk('');
    try {
      const global = Number(globalPercent) / 100;
      const cryptoFee = crypto.feePercent === '' ? undefined : Number(crypto.feePercent) / 100;
      await api('/admin/platform/payments', {
        method: 'PATCH',
        token,
        body: JSON.stringify({
          modes,
          fees: { globalPercent: global },
          providers: {
            platform_crypto: {
              enabled: crypto.enabled,
              testMode: crypto.testMode,
              minAmount: Number(crypto.minAmount || 0),
              feePercent: cryptoFee ?? null,
              apiKey: crypto.apiKey || undefined,
              ipnSecret: crypto.ipnSecret || undefined,
            },
          },
        }),
      });
      setOk('Payments settings saved.');
      setCrypto((c) => ({ ...c, apiKey: '', ipnSecret: '' }));
      await load(token);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function testKey() {
    if (!token) return;
    setTesting(true);
    setError('');
    setOk('');
    try {
      if (crypto.apiKey) {
        await api('/admin/platform/payments', {
          method: 'PATCH',
          token,
          body: JSON.stringify({
            providers: { platform_crypto: { apiKey: crypto.apiKey, ipnSecret: crypto.ipnSecret || undefined } },
          }),
        });
      }
      const r = await api<{ ok: boolean; message: string }>('/admin/platform/payments/providers/platform_crypto/test', {
        method: 'POST',
        token,
      });
      if (r.ok) setOk(r.message);
      else setError(r.message);
      await load(token);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setTesting(false);
    }
  }

  async function copyWebhook() {
    if (!webhookUrl) return;
    try {
      await navigator.clipboard.writeText(webhookUrl);
      setOk('Webhook URL copied.');
    } catch {
      setError('Could not copy URL');
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Money"
        title="Payments"
        description="Configure Neo Store crypto checkout once. Sellers opt in — they never see these keys."
      />
      {loading ? <Skeleton height={220} radius={16} /> : null}
      {!loading ? (
        <form onSubmit={save} style={{ display: 'grid', gap: 16, maxWidth: 720 }}>
          <Card padding={24} style={{ display: 'grid', gap: 12 }}>
            <strong>Seller payment modes</strong>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14 }}>
              <input
                type="checkbox"
                checked={modes.neoPaymentsEnabled}
                onChange={(e) => setModes({ ...modes, neoPaymentsEnabled: e.target.checked })}
              />
              Offer Neo Store Crypto on eligible stores
            </label>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14 }}>
              <input
                type="checkbox"
                checked={modes.allowSellerOwnedGateways}
                onChange={(e) => setModes({ ...modes, allowSellerOwnedGateways: e.target.checked })}
              />
              Allow sellers to connect their own gateways (Cryptomus / NOWPayments)
            </label>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14 }}>
              <input
                type="checkbox"
                checked={modes.allowSellerCryptoWallet}
                onChange={(e) => setModes({ ...modes, allowSellerCryptoWallet: e.target.checked })}
              />
              Allow sellers to show their own crypto wallet at checkout
            </label>
          </Card>

          <Card padding={24} style={{ display: 'grid', gap: 12 }}>
            <strong>Platform fee</strong>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--ns-muted)' }}>
              Taken from each sale before the seller wallet is credited. A store-specific override on Sellers still wins.
            </p>
            <label style={label}>
              Default fee (%)
              <Input value={globalPercent} onChange={(e) => setGlobalPercent(e.target.value)} />
            </label>
            <label style={label}>
              Crypto checkout fee (%) — optional override
              <Input
                value={crypto.feePercent}
                onChange={(e) => setCrypto({ ...crypto, feePercent: e.target.value })}
                placeholder="Same as default"
              />
            </label>
          </Card>

          <Card padding={24} style={{ display: 'grid', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
              <strong>Crypto checkout (NOWPayments)</strong>
              <Badge tone={crypto.enabled && modes.neoPaymentsEnabled ? 'success' : 'warning'}>
                {crypto.enabled && modes.neoPaymentsEnabled ? 'Live' : 'Off'}
              </Badge>
            </div>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--ns-muted)' }}>
              Funds land on the platform NOWPayments account. After the network confirms, the order is approved
              automatically and the seller is credited minus the platform fee.
            </p>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14 }}>
              <input
                type="checkbox"
                checked={crypto.enabled}
                onChange={(e) => setCrypto({ ...crypto, enabled: e.target.checked })}
              />
              Enable NOWPayments adapter
            </label>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14 }}>
              <input
                type="checkbox"
                checked={crypto.testMode}
                onChange={(e) => setCrypto({ ...crypto, testMode: e.target.checked })}
              />
              Sandbox / test mode
            </label>
            <label style={label}>
              API key {crypto.hasApiKey ? <span style={{ fontWeight: 400, color: 'var(--ns-muted)' }}>(saved)</span> : null}
              <Input
                type="password"
                value={crypto.apiKey}
                onChange={(e) => setCrypto({ ...crypto, apiKey: e.target.value })}
                placeholder={crypto.hasApiKey ? 'Leave blank to keep' : 'NOWPayments API key'}
                autoComplete="off"
              />
            </label>
            <label style={label}>
              IPN secret
              <Input
                type="password"
                value={crypto.ipnSecret}
                onChange={(e) => setCrypto({ ...crypto, ipnSecret: e.target.value })}
                placeholder="NOWPayments IPN secret"
                autoComplete="off"
              />
            </label>
            <label style={label}>
              Minimum order amount
              <Input value={crypto.minAmount} onChange={(e) => setCrypto({ ...crypto, minAmount: e.target.value })} />
            </label>
            <label style={label}>
              IPN webhook URL
              <div style={{ display: 'flex', gap: 8 }}>
                <Input value={webhookUrl} readOnly />
                <Button type="button" variant="secondary" onClick={copyWebhook}>
                  Copy
                </Button>
              </div>
            </label>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Button type="button" variant="secondary" disabled={testing} onClick={testKey}>
                {testing ? 'Testing…' : 'Test connection'}
              </Button>
            </div>
            {crypto.lastWebhookAt ? (
              <p style={{ margin: 0, fontSize: 13, color: 'var(--ns-muted)' }}>
                Last webhook: {new Date(crypto.lastWebhookAt).toLocaleString()}{' '}
                {crypto.lastWebhookOk === false ? `(failed: ${crypto.lastWebhookReason})` : '(ok)'}
              </p>
            ) : (
              <p style={{ margin: 0, fontSize: 13, color: 'var(--ns-muted)' }}>No webhooks received yet.</p>
            )}
          </Card>

          {ok ? <Alert tone="success">{ok}</Alert> : null}
          {error ? <Alert tone="danger">{error}</Alert> : null}
          <Button type="submit" disabled={saving}>
            {saving ? 'Saving…' : 'Save payments'}
          </Button>
        </form>
      ) : null}
    </>
  );
}
