import { describe, expect, it } from 'vitest'
import {
  buildAiPrompt,
  decodeBookmarks,
  EMPTY_FILTERS,
  filterBookmarks,
  filtersFromSearch,
  filtersToSearch,
  findInReadmes,
  readmeWords,
  UNLISTED,
  type BookmarkFilters,
} from '~/utils/bookmarks'

const NOW = Date.parse('2026-12-23T12:00:00Z')

const repos = decodeBookmarks({
  generatedAt: '2026-12-23T00:00:00Z',
  lists: [
    { slug: 'mobile', name: 'Mobile' },
    { slug: 'agents', name: 'Agents' },
  ],
  repos: [
    ['a/no-topics', 'Smooth React Native animations', 'TypeScript', [], 50, '2026-12-20', 0, [0], 1],
    ['b/tagged', '', 'Kotlin', ['react-native', 'mcp'], 5000, '2024-01-01', 1, [0, 1], 2],
    ['c/mailer', 'Email algorithm', 'Go', ['smtp'], 900, '2026-08-01', 0, [], 3],
  ],
})

const names = (patch: Partial<BookmarkFilters>) =>
  filterBookmarks(repos, { ...EMPTY_FILTERS, ...patch }, undefined, NOW).results.map((repo) => repo.name)

describe('filterBookmarks', () => {
  it('finds a technology in the topics and, for repos without topics, in the description', () => {
    expect(names({ topics: ['react-native'] })).toEqual(['a/no-topics', 'b/tagged'])
    expect(names({ topics: ['react-native', 'mcp'] })).toEqual(['b/tagged'])
  })

  it('requires every search word and keeps short words from matching inside others', () => {
    expect(names({ query: 'native  ANIM' })).toEqual(['a/no-topics'])
    expect(names({ query: 'mail' })).toEqual(['c/mailer'])
    expect(names({ query: 'ai' })).toEqual([])
    expect(names({ query: 'go' })).toEqual(['c/mailer'])
  })

  it('tells C++ and C# from other words starting with c, and accepts a leading #', () => {
    const cpp = decodeBookmarks({
      generatedAt: '',
      lists: [],
      repos: [
        ['x/engine', 'Fast C++ engine', 'C++', [], 1, '2026-01-01', 0, [], 1],
        ['x/unity', 'Tools for C#.', 'C#', [], 1, '2026-01-01', 0, [], 2],
        ['x/cache', 'Cache for HTML+CSS', 'C', ['mcp'], 1, '2026-01-01', 0, [], 3],
      ],
    })
    const find = (query: string) => filterBookmarks(cpp, { ...EMPTY_FILTERS, query }).results.map((repo) => repo.name)
    expect(find('C++')).toEqual(['x/engine'])
    expect(find('c#')).toEqual(['x/unity'])
    expect(find('#mcp')).toEqual(['x/cache'])
    expect(find('css')).toEqual(['x/cache'])
  })

  it('matches any selected list, including repos in no list', () => {
    expect(names({ lists: ['agents', UNLISTED] })).toEqual(['b/tagged', 'c/mailer'])
  })

  it('combines languages, stars, last push and archived', () => {
    expect(names({ languages: ['Go', 'Kotlin'] })).toEqual(['b/tagged', 'c/mailer'])
    expect(names({ minStars: 900 })).toEqual(['b/tagged', 'c/mailer'])
    expect(names({ days: 30 })).toEqual(['a/no-topics'])
    expect(names({ hideArchived: true })).toEqual(['a/no-topics', 'c/mailer'])
  })

  it('sorts without changing the source order', () => {
    expect(names({ sort: 'stars' })).toEqual(['b/tagged', 'c/mailer', 'a/no-topics'])
    expect(names({ sort: 'updated' })).toEqual(['a/no-topics', 'c/mailer', 'b/tagged'])
    expect(names({})).toEqual(['a/no-topics', 'b/tagged', 'c/mailer'])
  })
})

describe('README search', () => {
  const search = (query: string, hits: Array<[string, number[] | 'all']>, patch: Partial<BookmarkFilters> = {}) => {
    const { results, direct } = filterBookmarks(
      repos,
      { ...EMPTY_FILTERS, query, ...patch },
      new Map(hits.map(([term, ids]) => [term, ids === 'all' ? ids : new Set(ids)])),
      NOW,
    )
    return { direct: results.slice(0, direct).map((repo) => repo.name), readme: results.slice(direct).map((repo) => repo.name) }
  }

  it('lists README matches after the direct ones, whatever the sort order', () => {
    expect(search('email', [['email', [1, 2, 3]]], { sort: 'stars' })).toEqual({ direct: ['c/mailer'], readme: ['b/tagged', 'a/no-topics'] })
  })

  it('lets one word match the description and another the README, but needs all of them', () => {
    expect(search('native prd', [['native', []], ['prd', [2, 3]]])).toEqual({ direct: [], readme: ['b/tagged'] })
    expect(search('native the', [['the', 'all']])).toEqual({ direct: [], readme: ['a/no-topics', 'b/tagged'] })
  })

  it('does not return every repo for a word all READMEs have', () => {
    expect(search('code', [['code', 'all']])).toEqual({ direct: [], readme: [] })
    expect(search('code prd', [['code', 'all'], ['prd', [2]]])).toEqual({ direct: [], readme: ['b/tagged'] })
  })

  it('keeps the other filters for README matches', () => {
    expect(search('prd', [['prd', [1, 2, 3]]], { languages: ['Go'] })).toEqual({ direct: [], readme: ['c/mailer'] })
  })

  it('reads exact short words with their plural and the start of longer ones from a shard', () => {
    const shard = { prd: [2, 5], prds: [3], prdx: [9], common: 0 as const, commute: [4] }
    expect(findInReadmes(shard, 'prd')).toEqual(new Set([2, 7, 3]))
    expect(findInReadmes(shard, 'prdx')).toEqual(new Set([9]))
    expect(findInReadmes(shard, 'common')).toBe('all')
    expect(findInReadmes(shard, 'comm')).toEqual(new Set([4]))
    expect(findInReadmes(shard, 'prx')).toEqual(new Set())
  })

  it('extracts the words of a README without links, tags, numbers and unsplittable scripts', () => {
    expect(
      readmeWords(
        '# Writing a PRD? → /write-prd\n<img src="https://x.dev/hidden.png" alt="hidden">\n[C++ docs](https://example.com/path) 2024 产品需求文档 PRD görev',
      ),
    ).toEqual(['writing', 'prd', 'write', 'c++', 'docs', 'görev'])
  })
})

describe('filter links', () => {
  it('restores every filter from the link', () => {
    const filters: BookmarkFilters = {
      query: 'c++ & react',
      lists: ['mobile', UNLISTED],
      languages: ['C++', 'Jupyter Notebook'],
      topics: ['react-native'],
      minStars: 1000,
      days: 30,
      hideArchived: true,
      searchReadmes: false,
      sort: 'stars',
    }
    expect(filtersFromSearch(`?${filtersToSearch(filters)}`)).toEqual(filters)
    expect(filtersToSearch(EMPTY_FILTERS)).toBe('')
  })

  it('ignores broken values', () => {
    expect(filtersFromSearch('?yildiz=abc&gun=-5&sirala=x&liste=,')).toEqual(EMPTY_FILTERS)
    expect(() => names(filtersFromSearch('?gun=1e99'))).not.toThrow()
  })
})

describe('buildAiPrompt', () => {
  it('writes one line per repo and leaves out missing fields', () => {
    expect(buildAiPrompt('İncele. ', repos.slice(0, 2))).toBe(
      'İncele.\n\n' +
        '- a/no-topics — Smooth React Native animations — TypeScript — https://github.com/a/no-topics\n' +
        '- b/tagged — Kotlin — react-native, mcp — https://github.com/b/tagged',
    )
  })
})
