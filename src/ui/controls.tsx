// Small form controls used throughout the panels.
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { UnitSystem } from '../model/types';
import { lengthToInput, parseLength } from '../model/units';

export function Field({ label, children, hint, wide }: { label: string; children: ReactNode; hint?: string; wide?: boolean }) {
  return (
    <label className={`field${wide ? ' wide' : ''}`}>
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

/**
 * Props that make a row or list item behave like a button for keyboard and screen-reader users
 * (Tab to it, Enter or Space to press it). Use only on elements without other controls inside.
 */
export function pressable(onPress: () => void, opts: { current?: boolean; expanded?: boolean } = {}) {
  return {
    role: 'button',
    tabIndex: 0,
    'aria-current': opts.current ? ('true' as const) : undefined,
    'aria-expanded': opts.expanded,
    onClick: onPress,
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onPress();
      }
    },
  };
}

/** Props for an item of a selectable list (`<ul role="listbox">`): Tab to it, Enter or Space picks it. */
export function option(onPick: () => void, selected: boolean) {
  return {
    role: 'option',
    tabIndex: 0,
    'aria-selected': selected,
    onClick: onPick,
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onPick();
      }
    },
  };
}

export function Section({ title, children, actions, defaultOpen = true }: { title: string; children: ReactNode; actions?: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  // accordion pattern: the heading holds the toggle button, so keyboards and screen readers can open it
  return (
    <section className={`section${open ? ' open' : ''}`}>
      <header onClick={() => setOpen(!open)}>
        <h3>
          <button type="button" className="section-toggle" aria-expanded={open} onClick={(e) => { e.stopPropagation(); setOpen(!open); }}>
            <span className="chev" aria-hidden="true">{open ? '▾' : '▸'}</span>{title}
          </button>
        </h3>
        <span className="section-actions" onClick={(e) => e.stopPropagation()}>{actions}</span>
      </header>
      {open && <div className="section-body">{children}</div>}
    </section>
  );
}

/** Text input that commits on blur or Enter. */
export function TextInput({ value, onChange, placeholder, multiline, label }: { value: string; onChange: (v: string) => void; placeholder?: string; multiline?: boolean; label?: string }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  const commit = () => {
    if (v !== value) onChange(v);
  };
  if (multiline) {
    return <textarea value={v} placeholder={placeholder} aria-label={label} onChange={(e) => setV(e.target.value)} onBlur={commit} rows={3} />;
  }
  return (
    <input
      type="text"
      value={v}
      placeholder={placeholder}
      aria-label={label}
      onChange={(e) => setV(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        if (e.key === 'Escape') setV(value);
      }}
    />
  );
}

/** Numeric input with optional min/max, committing on blur/Enter. */
export function NumberInput({ value, onChange, min, max, step, suffix, decimals, label }: {
  value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; suffix?: string; decimals?: number; label?: string;
}) {
  const fmt = (n: number) => (Number.isFinite(n) ? String(decimals !== undefined ? Math.round(n * 10 ** decimals) / 10 ** decimals : n) : '');
  const [v, setV] = useState(fmt(value));
  useEffect(() => setV(fmt(value)), [value]); // eslint-disable-line react-hooks/exhaustive-deps
  const commit = () => {
    const n = parseFloat(v.replace(',', '.'));
    if (!Number.isFinite(n)) {
      setV(fmt(value));
      return;
    }
    const c = Math.max(min ?? -Infinity, Math.min(max ?? Infinity, n));
    if (c !== value) onChange(c);
    setV(fmt(c));
  };
  return (
    <span className="num-input">
      <input
        type="text"
        inputMode="decimal"
        aria-label={label}
        value={v}
        onChange={(e) => setV(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          if (e.key === 'Escape') setV(fmt(value));
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            const n = (parseFloat(v) || 0) + (e.key === 'ArrowUp' ? 1 : -1) * (step ?? 1);
            const c = Math.max(min ?? -Infinity, Math.min(max ?? Infinity, n));
            onChange(c);
          }
        }}
      />
      {suffix && <span className="suffix">{suffix}</span>}
    </span>
  );
}

/** Length input in the project's unit system (stores mm). */
export function LengthInput({ value, onChange, units, min, label }: { value: number; onChange: (mm: number) => void; units: UnitSystem; min?: number; label?: string }) {
  const [v, setV] = useState(lengthToInput(value, units));
  useEffect(() => setV(lengthToInput(value, units)), [value, units]);
  const ref = useRef<HTMLInputElement>(null);
  const commit = () => {
    const mm = parseLength(v, units);
    if (mm === null || !Number.isFinite(mm)) {
      setV(lengthToInput(value, units));
      return;
    }
    const c = Math.max(min ?? -Infinity, mm);
    if (Math.abs(c - value) > 0.01) onChange(Math.round(c * 10) / 10);
    setV(lengthToInput(c, units));
  };
  return (
    <span className="num-input">
      <input
        ref={ref}
        type="text"
        aria-label={label}
        value={v}
        onChange={(e) => setV(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') ref.current?.blur();
          if (e.key === 'Escape') setV(lengthToInput(value, units));
        }}
        title={units === 'metric' ? 'Millimetres (or type 3.2m, 320cm)' : 'Feet and inches, e.g. 10\' 6"'}
      />
      {units === 'metric' && <span className="suffix">mm</span>}
    </span>
  );
}

export function Select<T extends string>({ value, onChange, options, title, label }: {
  value: T; onChange: (v: T) => void; options: { value: T; label: string; group?: string }[]; title?: string; label?: string;
}) {
  const groups = [...new Set(options.map((o) => o.group ?? ''))];
  return (
    <select value={value} onChange={(e) => onChange(e.target.value as T)} title={title} aria-label={label}>
      {groups.length > 1
        ? groups.map((g) => (
            <optgroup key={g} label={g || 'Other'}>
              {options.filter((o) => (o.group ?? '') === g).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </optgroup>
          ))
        : options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

export function Badge({ kind, children }: { kind: 'ok' | 'warn' | 'err' | 'info' | 'muted'; children: ReactNode }) {
  return <span className={`badge badge-${kind}`}>{children}</span>;
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      {children}
    </div>
  );
}
