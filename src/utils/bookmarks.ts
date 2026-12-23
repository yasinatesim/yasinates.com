// Written by scripts/sync-bookmarks.mjs. Tuples instead of objects: 22k repos would otherwise repeat every key.
type BookmarkTuple = [
  name: string,
  description: string,
  language: string | null,
  topics: string[],
  stars: number,
  pushedAt: string, // YYYY-MM-DD
  archived: 0 | 1,
  lists: number[], // indexes into `lists`
  id: number, // position in the README index; never reused, so data and index may be cached separately
]

export type BookmarksFile = {
  generatedAt: string
  lists: Array<{ slug: string; name: string }>
  repos: BookmarkTuple[] // most recently starred first
}

export type Bookmark = {
  id: number
  name: string
  description: string
  language: string | null
  topics: string[]
  stars: number
  pushedAt: string
  archived: boolean
  lists: string[] // slugs
  text: string // normalized name, description, language and topics
}

export const UNLISTED = 'listesiz'

export type BookmarkSort = 'new' | 'stars' | 'updated' | 'name'

export type BookmarkFilters = {
  query: string
  lists: string[]
  languages: string[]
  topics: string[]
  minStars: number
  days: number // pushed within the last N days, 0 = any time
  hideArchived: boolean
  searchReadmes: boolean
  sort: BookmarkSort
}

export const EMPTY_FILTERS: BookmarkFilters = {
  query: '',
  lists: [],
  languages: [],
  topics: [],
  minStars: 0,
  days: 0,
  hideArchived: false,
  searchReadmes: true,
  sort: 'new',
}

// Space-padded words, so ` go ` finds the word and not "algorithm"; "react-native" and "React Native" become equal.
// `+` and `#` only stay at the end of a word ("c++", "c#"), not in "#mcp" or "HTML+CSS".
const normalize = (value: string): string =>
  ` ${value.toLowerCase().replace(/(?<![\p{L}\p{N}+#])[+#]+|[+#]+(?=\p{L})|[^\p{L}\p{N}+#]+/gu, ' ').trim()} `

export function decodeBookmarks(file: BookmarksFile): Bookmark[] {
  return file.repos.map(([name, description, language, topics, stars, pushedAt, archived, lists, id]) => ({
    id,
    name,
    description,
    language,
    topics,
    stars,
    pushedAt,
    archived: archived === 1,
    lists: lists.length > 0 ? lists.map((index) => file.lists[index].slug) : [UNLISTED],
    text: normalize([name, description, language ?? '', ...topics].join(' ')),
  }))
}

export function searchTerms(query: string): string[] {
  return [...new Set(normalize(query).split(' ').filter(Boolean))]
}

// README words are split into files by their first three letters, so a search only downloads the words it needs.
// In a file, each word lists the ids of the repos using it (as differences), or 0 when it is in too many to be useful.
export type ReadmeShard = Record<string, number[] | 0>

export function readmeShardOf(word: string): string {
  return word.slice(0, 3)
}

// The distinct words of a README. Links, HTML tags and inline images are dropped; so are numbers and scripts without
// spaces between words (Chinese, Japanese), which can't be split this way.
export function readmeWords(markdown: string): string[] {
  const text = markdown
    .slice(0, 200_000)
    .replace(/<!--[\s\S]*?-->|data:[^\s)"']+|https?:\/\/[^\s)>"']+|<[^>]{0,2000}>|[+#]{3,}/g, ' ')
  return searchTerms(text).filter(
    (word) => word.length > 1 && word.length <= 24 && /^[\p{Script=Latin}\p{N}+#]+$/u.test(word) && /\p{L}/u.test(word),
  )
}

export type ReadmeHits = ReadonlySet<number> | 'all'

// Short terms need the exact word or its plural ("prd", "prds"), longer ones also match the start of a word. 'all' is
// for a word nearly every README has; common words that only start with the term are left out.
export function findInReadmes(shard: ReadmeShard, term: string): ReadmeHits {
  const hits = new Set<number>()
  for (const [word, ids] of Object.entries(shard)) {
    if (term.length < 4 ? word !== term && word !== `${term}s` : !word.startsWith(term)) continue
    if (ids === 0) {
      if (word === term) return 'all'
      continue
    }
    let id = 0
    for (const step of ids) hits.add((id += step))
  }
  return hits
}

// Repos matching the query by name, description, language or topic come first; the ones after `direct` only match with
// the help of their README. A word nearly every README has ("code") can't bring in a repo by itself.
export function filterBookmarks(
  repos: Bookmark[],
  filters: BookmarkFilters,
  readmeHits: ReadonlyMap<string, ReadmeHits> = new Map(),
  now = Date.now(),
): { results: Bookmark[]; direct: number } {
  // Short terms only match at the start of a word: "ai" should not find "email".
  const terms = searchTerms(filters.query).map((term) => ({
    text: term.length < 4 ? ` ${term}` : term,
    readme: readmeHits.get(term),
  }))
  // Almost half of the repos have no topics, so a topic also matches the same words in the name and description.
  const topics = filters.topics.map(normalize)
  const pushedAfter = filters.days > 0 ? new Date(now - filters.days * 86_400_000).toISOString().slice(0, 10) : ''

  type Term = (typeof terms)[number]
  const uses = (repo: Bookmark, { text, readme }: Term): boolean =>
    repo.text.includes(text) || (readme !== undefined && readme !== 'all' && readme.has(repo.id))

  const direct: Bookmark[] = []
  const viaReadme: Bookmark[] = []
  for (const repo of repos) {
    if (
      repo.stars >= filters.minStars &&
      repo.pushedAt >= pushedAfter &&
      !(filters.hideArchived && repo.archived) &&
      (filters.lists.length === 0 || repo.lists.some((slug) => filters.lists.includes(slug))) &&
      (filters.languages.length === 0 || (repo.language !== null && filters.languages.includes(repo.language))) &&
      topics.every((topic) => repo.text.includes(topic))
    ) {
      if (terms.every((term) => repo.text.includes(term.text))) direct.push(repo)
      else if (terms.every((term) => term.readme === 'all' || uses(repo, term)) && terms.some((term) => uses(repo, term))) viaReadme.push(repo)
    }
  }

  for (const group of [direct, viaReadme]) {
    if (filters.sort === 'stars') group.sort((a, b) => b.stars - a.stars)
    if (filters.sort === 'updated') group.sort((a, b) => (a.pushedAt < b.pushedAt ? 1 : a.pushedAt > b.pushedAt ? -1 : 0))
    if (filters.sort === 'name') group.sort((a, b) => a.name.localeCompare(b.name, 'en'))
  }
  return { results: [...direct, ...viaReadme], direct: direct.length }
}

export type FacetOption = { value: string; label: string; count: number }

export function countValues(repos: Bookmark[], valuesOf: (repo: Bookmark) => string[]): FacetOption[] {
  const counts = new Map<string, number>()
  for (const repo of repos) for (const value of valuesOf(repo)) counts.set(value, (counts.get(value) ?? 0) + 1)
  return [...counts].map(([value, count]) => ({ value, label: value, count })).sort((a, b) => b.count - a.count)
}

export function buildAiPrompt(instruction: string, repos: Bookmark[]): string {
  const lines = repos.map((repo) =>
    [repo.name, repo.description, repo.language, repo.topics.slice(0, 8).join(', '), `https://github.com/${repo.name}`]
      .filter(Boolean)
      .join(' — '),
  )
  return [instruction.trim(), lines.map((line) => `- ${line}`).join('\n')].filter(Boolean).join('\n\n')
}

const SORTS: readonly BookmarkSort[] = ['new', 'stars', 'updated', 'name']

export function filtersToSearch(filters: BookmarkFilters): string {
  const params = new URLSearchParams()
  if (filters.query.trim()) params.set('q', filters.query.trim())
  if (filters.lists.length > 0) params.set('liste', filters.lists.join(','))
  if (filters.languages.length > 0) params.set('dil', filters.languages.join(','))
  if (filters.topics.length > 0) params.set('topic', filters.topics.join(','))
  if (filters.minStars > 0) params.set('yildiz', String(filters.minStars))
  if (filters.days > 0) params.set('gun', String(filters.days))
  if (filters.hideArchived) params.set('arsivsiz', '1')
  if (!filters.searchReadmes) params.set('readme', '0')
  if (filters.sort !== 'new') params.set('sirala', filters.sort)
  return params.toString()
}

export function filtersFromSearch(search: string): BookmarkFilters {
  const params = new URLSearchParams(search)
  const values = (key: string): string[] => (params.get(key) ?? '').split(',').filter(Boolean)
  const positive = (key: string): number => Math.max(0, Number(params.get(key)) || 0)
  return {
    query: params.get('q') ?? '',
    lists: values('liste'),
    languages: values('dil'),
    topics: values('topic'),
    minStars: positive('yildiz'),
    days: Math.min(positive('gun'), 36_500),
    hideArchived: params.get('arsivsiz') === '1',
    searchReadmes: params.get('readme') !== '0',
    sort: SORTS.find((sort) => sort === params.get('sirala')) ?? 'new',
  }
}
