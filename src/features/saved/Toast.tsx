import type { ReactNode, Ref } from 'react'

/**
 * What just happened, with the one thing to do about it ("Undo", "Try again"). It stays until the next tap on it or
 * leaving the screen. The live region is there before the words, so screen readers say them.
 */
export function Toast({ text, act, onAct, actRef, className = '' }: { text: ReactNode; act?: string; onAct?: () => void; actRef?: Ref<HTMLButtonElement>; className?: string }) {
  return (
    <div role="status" className="empty:hidden">
      {text && (
        <div className={`flex flex-wrap items-center justify-end gap-x-3 rounded-2xl border border-line bg-raised py-1 pr-2 pl-4 ${className}`}>
          <p className="min-w-40 flex-1 py-2 text-sm">{text}</p>
          {act && (
            <button type="button" ref={actRef} onClick={onAct} className="min-h-12 px-2 text-sm font-semibold text-link">
              {act}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
