import React, { useEffect, useRef } from 'react';
import { ChevronDown, ChevronUp, Search, X } from 'lucide-react';
import { FindState } from '@shared/types';

interface FindBarProps {
  findState: FindState;
  isLight: boolean;
  isNinja: boolean;
  onQueryChange: (text: string) => void;
  onNext: () => void;
  onPrev: () => void;
  onClose: () => void;
}

export const FindBar: React.FC<FindBarProps> = ({
  findState,
  isLight,
  isNinja,
  onQueryChange,
  onNext,
  onPrev,
  onClose,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  return (
    <div
      className={`h-[44px] w-full flex items-center justify-end px-4 gap-2 border-b backdrop-blur-xl z-30 ${
        isNinja
          ? 'bg-[#120b20]/95 border-purple-500/25 text-slate-100'
          : isLight
            ? 'bg-white/95 border-slate-200 text-slate-800'
            : 'bg-[#0e1525]/95 border-slate-700/60 text-slate-100'
      }`}
    >
      <div
        className={`flex items-center gap-2 px-3 h-[30px] rounded-lg border w-[300px] ${
          isLight
            ? 'bg-slate-100 border-slate-200'
            : 'bg-white/5 border-white/10'
        }`}
      >
        <Search className="w-3.5 h-3.5 opacity-60 shrink-0" />
        <input
          ref={inputRef}
          type="text"
          value={findState.query}
          onChange={(e) => onQueryChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              if (e.shiftKey) onPrev();
              else onNext();
            } else if (e.key === 'Escape') {
              onClose();
            }
          }}
          placeholder="在網頁中尋找..."
          className="flex-1 bg-transparent outline-none text-xs"
        />
        <span className="text-[11px] opacity-60 tabular-nums">
          {findState.query ? `${findState.activeMatchOrdinal}/${findState.matches}` : ''}
        </span>
      </div>

      <button
        onClick={onPrev}
        className="p-1.5 rounded-lg hover:bg-white/10 transition"
        title="上一個 (Shift+Enter)"
      >
        <ChevronUp className="w-4 h-4" />
      </button>
      <button
        onClick={onNext}
        className="p-1.5 rounded-lg hover:bg-white/10 transition"
        title="下一個 (Enter)"
      >
        <ChevronDown className="w-4 h-4" />
      </button>
      <button
        onClick={onClose}
        className="p-1.5 rounded-lg hover:bg-rose-500/20 hover:text-rose-400 transition"
        title="關閉 (Esc)"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};
