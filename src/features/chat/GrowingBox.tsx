import { useLayoutEffect, useRef, type Ref, type TextareaHTMLAttributes } from 'react'

/** A box to write in that grows with the words, up to about five lines. */
export function GrowingBox({ className = '', ref, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & { ref?: Ref<HTMLTextAreaElement> }) {
  const box = useRef<HTMLTextAreaElement | null>(null)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight + 2}px`
  }, [rest.value])
  return (
    <textarea
      rows={1}
      {...rest}
      ref={(el) => {
        box.current = el
        if (typeof ref === 'function') ref(el)
        else if (ref) ref.current = el
      }}
      className={`max-h-36 min-h-12 min-w-0 flex-1 resize-none rounded-3xl border bg-bg px-4 py-[11px] text-base leading-snug text-ink placeholder:text-muted focus:border-brand focus:outline-none ${className}`}
    />
  )
}
