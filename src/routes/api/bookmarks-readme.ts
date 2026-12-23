import { gzipSync } from 'node:zlib'
import { createAPIFileRoute } from '@tanstack/react-start/api'
import { openStore } from '~/utils/blobStore'

const PACK_TTL_MS = 10 * 60 * 1000

// Written by scripts/sync-bookmarks.mjs: 4 bytes with the length of the directory, the directory as JSON
// ({ shard: [offset, length] }), then the gzipped shards one after another.
type Pack = { shards: Buffer; directory: Record<string, [offset: number, length: number]> }

let cachedPack: { at: number; pack: Promise<Pack | null> } | null = null

async function readPack(): Promise<Pack | null> {
  const file = await openStore('bookmarks').get('readme-index.bin', { type: 'arrayBuffer' })
  if (!file) return null
  const bytes = Buffer.from(file)
  const start = 4 + bytes.readUInt32LE(0)
  return { directory: JSON.parse(bytes.toString('utf8', 4, start)) as Pack['directory'], shards: bytes.subarray(start) }
}

function loadPack(): Promise<Pack | null> {
  if (cachedPack && Date.now() - cachedPack.at < PACK_TTL_MS) return cachedPack.pack
  const pack = readPack()
  cachedPack = { at: Date.now(), pack }
  pack.catch(() => {
    cachedPack = null
  })
  return pack
}

export const APIRoute = createAPIFileRoute('/api/bookmarks-readme')({
  GET: async ({ request }) => {
    const pack = await loadPack()
    if (!pack) return new Response('Not synced yet', { status: 503 })
    const shard = new URL(request.url).searchParams.get('shard') ?? ''
    const position = Object.hasOwn(pack.directory, shard) ? pack.directory[shard] : undefined
    // A copy: a slice of the pooled buffer would send the whole pack's memory along.
    const body = position ? new Uint8Array(pack.shards.subarray(position[0], position[0] + position[1])) : new Uint8Array(gzipSync('{}'))
    return new Response(body, {
      headers: {
        'Content-Type': 'application/gzip',
        'Cache-Control': 'public, max-age=3600',
        'Netlify-CDN-Cache-Control': 'public, durable, s-maxage=3600, stale-while-revalidate=86400',
      },
    })
  },
})
