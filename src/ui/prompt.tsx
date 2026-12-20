// Promise-based prompt and confirm dialogs (window.prompt is not available in Electron).
import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';

interface PromptState {
  open: boolean;
  title: string;
  message: string;
  value: string;
  input: boolean;
  okLabel: string;
  resolve: ((v: string | null) => void) | null;
}

const usePrompt = create<PromptState>(() => ({
  open: false, title: '', message: '', value: '', input: true, okLabel: 'OK', resolve: null,
}));

export function askText(title: string, message = '', initial = ''): Promise<string | null> {
  return new Promise((resolve) => usePrompt.setState({ open: true, title, message, value: initial, input: true, okLabel: 'OK', resolve }));
}

export function confirmDialog(title: string, message: string, okLabel = 'OK'): Promise<boolean> {
  return new Promise((resolve) =>
    usePrompt.setState({ open: true, title, message, value: '', input: false, okLabel, resolve: (v) => resolve(v !== null) }),
  );
}

export function PromptHost() {
  const s = usePrompt();
  const [v, setV] = useState('');
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (s.open) {
      setV(s.value);
      setTimeout(() => ref.current?.focus(), 30);
    }
  }, [s.open, s.value]);
  if (!s.open) return null;
  const close = (result: string | null) => {
    s.resolve?.(result);
    usePrompt.setState({ open: false, resolve: null });
  };
  return (
    <div className="modal-backdrop" onMouseDown={() => close(null)}>
      <div className="modal small" onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label={s.title}>
        <h2>{s.title}</h2>
        {s.message && <p>{s.message}</p>}
        {s.input && (
          <input ref={ref} type="text" value={v} onChange={(e) => setV(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') close(v); if (e.key === 'Escape') close(null); }} />
        )}
        <div className="modal-actions">
          <button className="btn" onClick={() => close(null)}>Cancel</button>
          <button className="btn primary" onClick={() => close(s.input ? v : '')}>{s.okLabel}</button>
        </div>
      </div>
    </div>
  );
}
