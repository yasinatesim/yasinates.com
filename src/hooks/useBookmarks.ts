import { useQuery } from '@tanstack/react-query'
import { decodeBookmarks, type Bookmark, type BookmarksFile } from '~/utils/bookmarks'

export type BookmarksData = { generatedAt: string; lists: BookmarksFile['lists']; repos: Bookmark[] }

async function fetchBookmarks(): Promise<BookmarksData> {
  const res = await fetch('/api/bookmarks')
  if (!res.ok || !res.body) throw new Error(`Bookmarks request failed: ${res.status}`)
  const json = res.body.pipeThrough(new DecompressionStream('gzip'))
  const file = (await new Response(json).json()) as BookmarksFile
  return { generatedAt: file.generatedAt, lists: file.lists, repos: decodeBookmarks(file) }
}

export function useBookmarks() {
  return useQuery({ queryKey: ['bookmarks'], queryFn: fetchBookmarks, staleTime: Infinity })
}
