import { QueryClientProvider } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { sharedQueryClient } from '~/micro-apps/_shared/queryClient'
import { SortSelect, type SelectOption } from '~/micro-apps/_shared/select/SortSelect'
import { useBookmarks, useReadmeHits, type BookmarksData } from '~/hooks/useBookmarks'
import {
  buildAiPrompt,
  countValues,
  EMPTY_FILTERS,
  filterBookmarks,
  filtersFromSearch,
  filtersToSearch,
  UNLISTED,
  type Bookmark,
  type BookmarkFilters,
  type BookmarkSort,
} from '~/utils/bookmarks'
import { CheckIcon, CopyIcon, SearchIcon, StarIcon } from '~/assets/icons/react'
import { FacetSelect } from './components/FacetSelect'
import styles from './bookmarks.module.scss'

const PAGE_SIZE = 60

const DEFAULT_INSTRUCTION = 'Aşağıdaki GitHub depolarını incele ve projeme uygun olanları nedenleriyle öner.'

const SORT_OPTIONS: SelectOption<BookmarkSort>[] = [
  { value: 'new', label: 'Son yıldızlanan' },
  { value: 'stars', label: 'En çok yıldız' },
  { value: 'updated', label: 'Son güncellenen' },
  { value: 'name', label: 'A–Z' },
]
const STAR_OPTIONS: SelectOption<string>[] = [
  { value: '0', label: 'Hepsi' },
  { value: '100', label: '100+' },
  { value: '1000', label: '1.000+' },
  { value: '10000', label: '10.000+' },
]
const DAY_OPTIONS: SelectOption<string>[] = [
  { value: '0', label: 'Hepsi' },
  { value: '30', label: 'Son 1 ay' },
  { value: '180', label: 'Son 6 ay' },
  { value: '365', label: 'Son 1 yıl' },
]

const number = new Intl.NumberFormat('tr-TR')
const date = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Istanbul' })

function BookmarkCard({
  repo,
  viaReadme,
  selected,
  onToggle,
}: {
  repo: Bookmark
  viaReadme: boolean
  selected: boolean
  onToggle: (name: string) => void
}) {
  return (
    <article className={styles.card} data-selected={selected || undefined}>
      <label className={styles['card__pick']}>
        <input type="checkbox" checked={selected} onChange={() => onToggle(repo.name)} />
        <span className="sr-only">{repo.name} deposunu seç</span>
      </label>
      <div className={styles['card__body']}>
        <h2 className={styles['card__name']}>
          <a href={`https://github.com/${repo.name}`} target="_blank" rel="noopener noreferrer">
            {repo.name}
          </a>
        </h2>
        <p className={styles['card__desc']}>{repo.description || 'Açıklama eklenmemiş.'}</p>
        {repo.topics.length > 0 && (
          <ul className="tags">
            {repo.topics.slice(0, 5).map((topic) => (
              <li key={topic} className="chip">
                {topic}
              </li>
            ))}
          </ul>
        )}
        <p className={styles['card__meta']}>
          {repo.language && <span>{repo.language}</span>}
          <span>
            <StarIcon /> {number.format(repo.stars)}
          </span>
          {repo.pushedAt && <span>{date.format(new Date(repo.pushedAt))}</span>}
          {repo.archived && <span className="chip">Arşiv</span>}
          {viaReadme && <span className="chip">README'de geçiyor</span>}
        </p>
      </div>
    </article>
  )
}

function CopyButton({ label, text, disabled, primary }: { label: string; text: () => string; disabled?: boolean; primary?: boolean }) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle')
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text())
      setStatus('copied')
    } catch (e: unknown) {
      setStatus('failed')
    }
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setStatus('idle'), 2200)
  }

  return (
    <button type="button" className={`btn btn--sm ${primary ? 'btn--primary' : 'btn--ghost'}`} disabled={disabled} onClick={copy}>
      {status === 'copied' ? <CheckIcon /> : <CopyIcon />}
      <span aria-live="polite">{status === 'copied' ? 'Kopyalandı' : status === 'failed' ? 'Kopyalanamadı' : label}</span>
    </button>
  )
}

function Bookmarks({ data }: { data: BookmarksData }) {
  const { repos } = data
  // Mounted only once the data is there, so never during SSR.
  const [filters, setFilters] = useState<BookmarkFilters>(() => filtersFromSearch(window.location.search))
  const [visible, setVisible] = useState(PAGE_SIZE)
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const [instruction, setInstruction] = useState(DEFAULT_INSTRUCTION)

  const update = (patch: Partial<BookmarkFilters>) => {
    setFilters((current) => ({ ...current, ...patch }))
    setVisible(PAGE_SIZE)
  }

  const listOptions = useMemo(() => {
    const names = new Map(data.lists.map((list) => [list.slug, list.name]))
    return countValues(repos, (repo) => repo.lists).map((o) => ({ ...o, label: o.value === UNLISTED ? 'Listesiz' : (names.get(o.value) ?? o.value) }))
  }, [data, repos])
  const languageOptions = useMemo(() => countValues(repos, (repo) => (repo.language ? [repo.language] : [])), [repos])
  const topicOptions = useMemo(() => countValues(repos, (repo) => repo.topics), [repos])

  const deferredFilters = useDeferredValue(filters)
  const readme = useReadmeHits(deferredFilters.searchReadmes ? deferredFilters.query : '')
  const { results, direct } = useMemo(() => filterBookmarks(repos, deferredFilters, readme.hits), [repos, deferredFilters, readme.hits])
  const prompt = useMemo(
    () => (selected.size === 0 ? '' : buildAiPrompt(instruction, repos.filter((repo) => selected.has(repo.name)))),
    [instruction, repos, selected],
  )

  const toggle = (name: string) =>
    setSelected((current) => {
      const next = new Set(current)
      if (!next.delete(name)) next.add(name)
      return next
    })

  const active: Array<{ key: string; label: string; remove: Partial<BookmarkFilters> }> = [
    ...filters.lists.map((value) => ({
      key: `l:${value}`,
      label: listOptions.find((o) => o.value === value)?.label ?? value,
      remove: { lists: filters.lists.filter((v) => v !== value) },
    })),
    ...filters.languages.map((value) => ({ key: `d:${value}`, label: value, remove: { languages: filters.languages.filter((v) => v !== value) } })),
    ...filters.topics.map((value) => ({ key: `t:${value}`, label: `#${value}`, remove: { topics: filters.topics.filter((v) => v !== value) } })),
  ]
  const search = filtersToSearch(filters)

  return (
    <>
      <div className={`${styles.toolbar} glass`}>
        <label className={styles.search}>
          <span className="sr-only">Yer imlerinde ara</span>
          <SearchIcon />
          <input
            type="search"
            placeholder="Depo, açıklama, teknoloji veya README ara…"
            autoComplete="off"
            value={filters.query}
            onChange={(e) => update({ query: e.target.value })}
          />
        </label>
        <FacetSelect label="Liste" options={listOptions} selected={filters.lists} onChange={(lists) => update({ lists })} />
        <FacetSelect label="Dil" options={languageOptions} selected={filters.languages} onChange={(languages) => update({ languages })} />
        <FacetSelect label="Teknoloji" options={topicOptions} selected={filters.topics} showCount={false} onChange={(topics) => update({ topics })} />
        <SortSelect label="Yıldız" value={String(filters.minStars)} options={STAR_OPTIONS} onChange={(value) => update({ minStars: Number(value) })} />
        <SortSelect label="Güncelleme" value={String(filters.days)} options={DAY_OPTIONS} onChange={(value) => update({ days: Number(value) })} />
        <SortSelect label="Sırala" value={filters.sort} options={SORT_OPTIONS} onChange={(sort) => update({ sort })} />
        <label className={styles.check}>
          <input type="checkbox" checked={filters.hideArchived} onChange={(e) => update({ hideArchived: e.target.checked })} />
          Arşivlenenleri gizle
        </label>
        <label className={styles.check}>
          <input type="checkbox" checked={filters.searchReadmes} onChange={(e) => update({ searchReadmes: e.target.checked })} />
          README'lerde de ara
        </label>
      </div>

      {active.length > 0 && (
        <ul className={`tags ${styles.active}`} aria-label="Seçili filtreler">
          {active.map(({ key, label, remove }) => (
            <li key={key}>
              <button type="button" className={`chip ${styles['active__chip']}`} onClick={() => update(remove)}>
                {label} <span aria-hidden="true">×</span>
                <span className="sr-only"> filtresini kaldır</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className={styles['results-bar']}>
        <p className="micro" aria-live="polite">
          {number.format(results.length)} / {number.format(repos.length)} depo
          {results.length > direct && ` · ${number.format(results.length - direct)} tanesi README'den`}
          {readme.isLoading && " · README'ler aranıyor…"}
          {readme.isError && " · README'lerde aranamadı"} · veri: {date.format(new Date(data.generatedAt))}
        </p>
        <div className={styles['results-bar__actions']}>
          {search && (
            <button type="button" className="btn btn--sm btn--ghost" onClick={() => update(EMPTY_FILTERS)}>
              Filtreleri temizle
            </button>
          )}
          {search && <CopyButton label="Filtre linkini kopyala" text={() => `${window.location.origin}/yer-imleri?${search}`} />}
          <button
            type="button"
            className="btn btn--sm btn--ghost"
            disabled={results.length === 0}
            onClick={() => setSelected(new Set([...selected, ...results.map((repo) => repo.name)]))}
          >
            Sonuçların hepsini seç
          </button>
        </div>
      </div>

      <div className={styles.grid}>
        {results.slice(0, visible).map((repo, i) => (
          <BookmarkCard key={repo.name} repo={repo} viaReadme={i >= direct} selected={selected.has(repo.name)} onToggle={toggle} />
        ))}
      </div>
      {results.length === 0 && <p className={styles.note}>Bu filtreyle eşleşen depo yok.</p>}
      {results.length > visible && (
        <button type="button" className={`btn btn--ghost ${styles.more}`} onClick={() => setVisible(visible + PAGE_SIZE)}>
          Daha fazla göster
        </button>
      )}

      {selected.size > 0 && (
        <section className={`${styles.tray} glass`} aria-label="Seçili depolar">
          <label className={styles['tray__instruction']}>
            <span className="micro">AI için talimat</span>
            <textarea rows={2} value={instruction} onChange={(e) => setInstruction(e.target.value)} />
          </label>
          <div className={styles['tray__actions']}>
            <p className="micro" aria-live="polite">
              {number.format(selected.size)} depo · {number.format(prompt.length)} karakter
            </p>
            <button type="button" className="btn btn--sm btn--ghost" onClick={() => setSelected(new Set())}>
              Temizle
            </button>
            <CopyButton primary label="AI için kopyala" text={() => prompt} />
          </div>
        </section>
      )}
    </>
  )
}

function BookmarksPage() {
  const { data, isError } = useBookmarks()
  return (
    <main id="main" className="page-top">
      <div className="wrap">
        <header className={styles['page-head']} data-reveal>
          <nav className={`${styles.crumbs} micro`} aria-label="Sayfa konumu" data-rv>
            <Link to="/">Anasayfa</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">Yer İmleri</span>
          </nav>
          <h1 data-rv>Yer İmleri</h1>
          <p className={styles['page-head__sub']} data-rv>
            GitHub'da yıldızladığım depolar. Listeye, dile, teknolojiye veya açıklamaya göre filtrele, seçtiklerini yapay zekâ aracına kopyala.
          </p>
        </header>
        {data ? (
          <Bookmarks data={data} />
        ) : (
          <p className={styles.note} role="status">
            {isError ? 'Yer imleri yüklenemedi. Sayfayı yenileyip tekrar dene.' : 'Yer imleri yükleniyor…'}
          </p>
        )}
      </div>
    </main>
  )
}

export default function BookmarksApp() {
  return (
    <QueryClientProvider client={sharedQueryClient}>
      <BookmarksPage />
    </QueryClientProvider>
  )
}
