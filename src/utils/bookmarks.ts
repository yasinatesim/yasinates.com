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
]

export type BookmarksFile = {
  generatedAt: string
  lists: Array<{ slug: string; name: string }>
  repos: BookmarkTuple[] // most recently starred first
}

export type Bookmark = {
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
  sort: 'new',
}

// Space-padded words, so ` go ` finds the word and not "algorithm"; "react-native" and "React Native" become equal.
// `+` and `#` only stay at the end of a word ("c++", "c#"), not in "#mcp" or "HTML+CSS".
const normalize = (value: string): string =>
  ` ${value.toLowerCase().replace(/(?<![\p{L}\p{N}+#])[+#]+|[+#]+(?=\p{L})|[^\p{L}\p{N}+#]+/gu, ' ').trim()} `

export function decodeBookmarks(file: BookmarksFile): Bookmark[] {
  return file.repos.map(([name, description, language, topics, stars, pushedAt, archived, lists]) => ({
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

export function filterBookmarks(repos: Bookmark[], filters: BookmarkFilters, now = Date.now()): Bookmark[] {
  // Short terms only match at the start of a word: "ai" should not find "email".
  const terms = normalize(filters.query)
    .split(' ')
    .filter(Boolean)
    .map((term) => (term.length < 4 ? ` ${term}` : term))
  // Almost half of the repos have no topics, so a topic also matches the same words in the name and description.
  const topics = filters.topics.map(normalize)
  const pushedAfter = filters.days > 0 ? new Date(now - filters.days * 86_400_000).toISOString().slice(0, 10) : ''

  const result = repos.filter(
    (repo) =>
      repo.stars >= filters.minStars &&
      repo.pushedAt >= pushedAfter &&
      !(filters.hideArchived && repo.archived) &&
      (filters.lists.length === 0 || repo.lists.some((slug) => filters.lists.includes(slug))) &&
      (filters.languages.length === 0 || (repo.language !== null && filters.languages.includes(repo.language))) &&
      topics.every((topic) => repo.text.includes(topic)) &&
      terms.every((term) => repo.text.includes(term)),
  )

  if (filters.sort === 'stars') result.sort((a, b) => b.stars - a.stars)
  if (filters.sort === 'updated') result.sort((a, b) => (a.pushedAt < b.pushedAt ? 1 : a.pushedAt > b.pushedAt ? -1 : 0))
  if (filters.sort === 'name') result.sort((a, b) => a.name.localeCompare(b.name, 'en'))
  return result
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
    sort: SORTS.find((sort) => sort === params.get('sirala')) ?? 'new',
  }
}
