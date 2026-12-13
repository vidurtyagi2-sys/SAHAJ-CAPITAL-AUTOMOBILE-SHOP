import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Save, Loader2, CheckCircle2 } from 'lucide-react';

export type SaveVisualState = 'idle' | 'saving' | 'saved';

/**
 * Lightweight hook providing a brief `Saving...` loading state followed by
 * a clear `Saved successfully!` confirmation without closing the current view.
 */
export function useSaveFeedback(resetAfterMs = 2600) {
  const [state, setState] = useState<SaveVisualState>('idle');
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const reset = useCallback(() => {
    clearTimers();
    setState('idle');
  }, [clearTimers]);

  const runSave = useCallback(
    (action: () => boolean | void | Promise<boolean | void>) => {
      clearTimers();
      setState('saving');

      const t1 = window.setTimeout(async () => {
        try {
          const result = await Promise.resolve(action());
          if (result === false) {
            setState('idle');
            return;
          }
          setState('saved');
          const t2 = window.setTimeout(() => {
            setState('idle');
          }, resetAfterMs);
          timersRef.current.push(t2);
        } catch {
          setState('idle');
        }
      }, 220);

      timersRef.current.push(t1);
    },
    [clearTimers, resetAfterMs]
  );

  return {
    state,
    isSaving: state === 'saving',
    isSaved: state === 'saved',
    runSave,
    reset,
  };
}

interface AdminSaveButtonProps {
  state: SaveVisualState;
  onClick?: () => void;
  type?: 'button' | 'submit';
  label?: string;
  savingLabel?: string;
  savedLabel?: string;
  dirty?: boolean;
  disabled?: boolean;
  compact?: boolean;
  className?: string;
}

export const AdminSaveButton: React.FC<AdminSaveButtonProps> = ({
  state,
  onClick,
  type = 'button',
  label = 'Save Changes',
  savingLabel = 'Saving...',
  savedLabel = 'Saved successfully!',
  dirty = false,
  disabled = false,
  compact = false,
  className = '',
}) => {
  const isSaving = state === 'saving';
  const isSaved = state === 'saved';

  const sizeClass = compact
    ? 'px-2.5 py-1.5 text-[11px] rounded-lg gap-1'
    : 'px-4 py-2 text-xs rounded-lg gap-1.5';

  const toneClass = isSaved
    ? 'bg-emerald-600 text-white border border-emerald-400 shadow-sm shadow-emerald-600/25'
    : dirty
      ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 border border-amber-300 shadow-md shadow-amber-500/25'
      : 'bg-emerald-600 hover:bg-emerald-500 text-white border border-emerald-500/80 shadow-sm';

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || isSaving}
      className={`inline-flex items-center justify-center font-extrabold transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${sizeClass} ${toneClass} ${className}`}
    >
      {isSaving ? (
        <>
          <Loader2 className={compact ? 'w-3 h-3 animate-spin' : 'w-3.5 h-3.5 animate-spin'} />
          <span>{savingLabel}</span>
        </>
      ) : isSaved ? (
        <>
          <CheckCircle2 className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
          <span>{savedLabel}</span>
        </>
      ) : (
        <>
          <Save className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
          <span>{label}</span>
        </>
      )}
    </button>
  );
};
