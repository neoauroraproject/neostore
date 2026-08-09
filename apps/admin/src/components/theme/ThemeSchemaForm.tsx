'use client';

import { getByPath, setByPath, isFieldVisible, type ThemeSettingField } from '@neostore/theme';
import { Button, Input, TextArea } from '@neostore/ui';

function fieldInput(
  field: ThemeSettingField,
  value: unknown,
  onChange: (v: unknown) => void,
  disabled?: boolean,
) {
  const common = { disabled } as const;
  switch (field.type) {
    case 'boolean':
      return (
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 500 }}>
          <input
            type="checkbox"
            checked={Boolean(value)}
            onChange={(e) => onChange(e.target.checked)}
            {...common}
          />
          {field.label}
        </label>
      );
    case 'color':
      return (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <input
            type="color"
            value={typeof value === 'string' && value ? value : '#000000'}
            onChange={(e) => onChange(e.target.value)}
            style={{ width: 40, height: 36, border: 0, background: 'transparent', padding: 0 }}
            {...common}
          />
          <Input value={String(value || '')} onChange={(e) => onChange(e.target.value)} disabled={disabled} />
        </div>
      );
    case 'number':
      return (
        <Input
          type="number"
          value={value === undefined || value === null ? '' : String(value)}
          onChange={(e) => onChange(e.target.value === '' ? undefined : Number(e.target.value))}
          disabled={disabled}
        />
      );
    case 'select':
      return (
        <select
          value={String(value ?? '')}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          style={{
            height: 44,
            borderRadius: 12,
            border: '1px solid var(--ns-border)',
            padding: '0 12px',
            background: 'var(--ns-surface-elevated)',
          }}
        >
          {(field.options || []).map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      );
    case 'textarea':
    case 'richtext':
      return (
        <TextArea
          value={String(value ?? '')}
          onChange={(e) => onChange(e.target.value)}
          rows={field.type === 'richtext' ? 5 : 3}
          disabled={disabled}
        />
      );
    case 'repeater': {
      const items = Array.isArray(value) ? (value as Record<string, unknown>[]) : [];
      const itemFields = field.itemFields || [];
      return (
        <div style={{ display: 'grid', gap: 10 }}>
          {items.map((item, idx) => (
            <div
              key={idx}
              style={{
                border: '1px solid var(--ns-border)',
                borderRadius: 12,
                padding: 12,
                display: 'grid',
                gap: 8,
                background: 'var(--ns-surface-sunken)',
              }}
            >
              {itemFields.map((sub) => (
                <label key={sub.key} style={{ display: 'grid', gap: 4, fontSize: 12, fontWeight: 600 }}>
                  {sub.label}
                  <Input
                    value={String(item[sub.key] ?? '')}
                    onChange={(e) => {
                      const next = items.map((it, i) =>
                        i === idx ? { ...it, [sub.key]: e.target.value } : it,
                      );
                      onChange(next);
                    }}
                    disabled={disabled}
                  />
                </label>
              ))}
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={disabled}
                onClick={() => onChange(items.filter((_, i) => i !== idx))}
              >
                Remove
              </Button>
            </div>
          ))}
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={disabled}
            onClick={() => {
              const blank: Record<string, unknown> = {};
              for (const sub of itemFields) blank[sub.key] = sub.default ?? '';
              onChange([...items, blank]);
            }}
          >
            Add item
          </Button>
        </div>
      );
    }
    case 'image':
    case 'url':
    case 'text':
    default:
      return (
        <Input
          value={String(value ?? '')}
          onChange={(e) => onChange(e.target.value)}
          placeholder={field.type === 'image' || field.type === 'url' ? 'https://…' : undefined}
          disabled={disabled}
        />
      );
  }
}

export function ThemeSchemaForm({
  schema,
  config,
  onChange,
  filterContext,
  filterGroup,
}: {
  schema: ThemeSettingField[];
  config: Record<string, unknown>;
  onChange: (next: Record<string, unknown>) => void;
  filterContext?: string | null;
  filterGroup?: string | null;
}) {
  const fields = schema.filter((f) => {
    if (!isFieldVisible(f, config)) return false;
    if (filterContext && f.context && f.context !== filterContext && f.context !== 'global') return false;
    if (filterGroup && f.group !== filterGroup) return false;
    return true;
  });

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      {fields.map((field) => {
        const hideLabel = field.type === 'boolean';
        return (
          <div key={field.key} style={{ display: 'grid', gap: 6 }}>
            {!hideLabel ? (
              <div>
                <div style={{ fontSize: 13, fontWeight: 700 }}>{field.label}</div>
                {field.description ? (
                  <div style={{ fontSize: 12, color: 'var(--ns-muted)', marginTop: 2 }}>{field.description}</div>
                ) : null}
              </div>
            ) : null}
            {fieldInput(field, getByPath(config, field.key), (v) => onChange(setByPath(config, field.key, v)))}
          </div>
        );
      })}
      {!fields.length ? (
        <p style={{ color: 'var(--ns-muted)', fontSize: 13, margin: 0 }}>No settings in this panel.</p>
      ) : null}
    </div>
  );
}
