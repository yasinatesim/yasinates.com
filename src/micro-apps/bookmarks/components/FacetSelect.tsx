import { useEffect, useId, useRef, useState } from 'react'
import { ChevronDownIcon, SearchIcon } from '~/assets/icons/react'
import type { FacetOption } from '~/utils/bookmarks'
import styles from './FacetSelect.module.scss'

const MAX_VISIBLE = 60

export function FacetSelect({
  label,
  options,
  selected,
  showCount = true,
  onChange,
}: {
  label: string
  options: FacetOption[]
  selected: string[]
  showCount?: boolean
  onChange: (values: string[]) => void
}) {
  const id = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      if (e.target instanceof Node && !rootRef.current?.contains(e.target)) setOpen(false)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      buttonRef.current?.focus()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const needle = query.trim().toLowerCase()
  const matches = open ? options.filter((o) => !needle || o.label.toLowerCase().includes(needle)) : []
  // An exact match goes first: "react" would otherwise sit below the more common "react-native".
  const exact = matches.findIndex((o) => o.label.toLowerCase() === needle)
  if (exact > 0) matches.unshift(...matches.splice(exact, 1))

  return (
    <div className={styles.facet} ref={rootRef} data-open={open || undefined}>
      <button
        ref={buttonRef}
        type="button"
        className={styles['facet__btn']}
        aria-expanded={open}
        aria-controls={`${id}-panel`}
        onClick={() => setOpen(!open)}
      >
        {label}
        {selected.length > 0 && <span className={styles['facet__count']}>{selected.length}</span>}
        <ChevronDownIcon className={`i ${styles['facet__chev']}`} />
      </button>
      {open && (
        <div id={`${id}-panel`} className={`${styles['facet__panel']} glass`} role="group" aria-label={label}>
          <label className={styles['facet__search']}>
            <span className="sr-only">{label} içinde ara</span>
            <SearchIcon />
            <input type="search" autoFocus autoComplete="off" placeholder="Ara…" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <ul className={styles['facet__list']} data-lenis-prevent>
            {matches.slice(0, MAX_VISIBLE).map((o) => (
              <li key={o.value}>
                <label className={styles['facet__opt']}>
                  <input
                    type="checkbox"
                    checked={selected.includes(o.value)}
                    onChange={(e) => onChange(e.target.checked ? [...selected, o.value] : selected.filter((v) => v !== o.value))}
                  />
                  <span>{o.label}</span>
                  {showCount && <span className="mono">{o.count.toLocaleString('tr-TR')}</span>}
                </label>
              </li>
            ))}
          </ul>
          {matches.length === 0 && <p className={styles['facet__note']}>Sonuç yok.</p>}
          {matches.length > MAX_VISIBLE && (
            <p className={styles['facet__note']}>{(matches.length - MAX_VISIBLE).toLocaleString('tr-TR')} seçenek daha var, aramayla bul.</p>
          )}
        </div>
      )}
    </div>
  )
}
