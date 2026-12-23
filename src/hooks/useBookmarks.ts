import { useQueries, useQuery, type UseQueryResult } from '@tanstack/react-query'
import { useCallback, useMemo } from 'react'
import {
  decodeBookmarks,
  findInReadmes,
  readmeShardOf,
  searchTerms,
  type Bookmark,
  type BookmarksFile,
  type ReadmeHits,
  type ReadmeShard,
} from '~/utils/bookmarks'

export type BookmarksData = { generatedAt: string; lists: BookmarksFile['lists']; repos: Bookmark[] }

async function fetchGzipJson(url: string): Promise<unknown> {
  const res = await fetch(url)
  if (!res.ok || !res.body) throw new Error(`Bookmarks request failed: ${res.status}`)
  return new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).json()
}

async function fetchBookmarks(): Promise<BookmarksData> {
  const file = (await fetchGzipJson('/api/bookmarks')) as BookmarksFile
  return { generatedAt: file.generatedAt, lists: file.lists, repos: decodeBookmarks(file) }
}

export function useBookmarks() {
  return useQuery({ queryKey: ['bookmarks'], queryFn: fetchBookmarks, staleTime: Infinity })
}

// For each word of the query, the ids of the repos whose README has it.
export function useReadmeHits(query: string): { hits: ReadonlyMap<string, ReadmeHits>; isLoading: boolean; isError: boolean } {
  // The index has no single letters.
  const terms = useMemo(() => searchTerms(query).filter((term) => term.length > 1), [query])
  const shards = useMemo(() => [...new Set(terms.map(readmeShardOf))], [terms])
  // Stable, so the hits are only worked out again when the words or the downloads change.
  const combine = useCallback(
    (queries: UseQueryResult<ReadmeShard>[]) => {
      const hits = new Map<string, ReadmeHits>()
      for (const term of terms) {
        const shard = queries[shards.indexOf(readmeShardOf(term))]?.data
        if (shard) hits.set(term, findInReadmes(shard, term))
      }
      return { hits, isLoading: queries.some((q) => q.isLoading), isError: queries.some((q) => q.isError) }
    },
    [terms, shards],
  )
  return useQueries({
    queries: shards.map((shard) => ({
      queryKey: ['bookmarks-readme', shard],
      queryFn: async () => (await fetchGzipJson(`/api/bookmarks-readme?shard=${encodeURIComponent(shard)}`)) as ReadmeShard,
      staleTime: Infinity,
    })),
    combine,
  })
}
