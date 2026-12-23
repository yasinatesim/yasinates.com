import { createAPIFileRoute } from '@tanstack/react-start/api'
import { openStore } from '~/utils/blobStore'

export const APIRoute = createAPIFileRoute('/api/bookmarks')({
  GET: async () => {
    const file = await openStore('bookmarks').get('data.json.gz', { type: 'arrayBuffer' })
    if (!file) return new Response('Not synced yet', { status: 503 })
    // Sent as a gzip file (the page unpacks it): the raw JSON is over 4 MB, close to Netlify's 6 MB response limit.
    return new Response(file, {
      headers: {
        'Content-Type': 'application/gzip',
        'Cache-Control': 'public, max-age=3600',
        'Netlify-CDN-Cache-Control': 'public, durable, s-maxage=3600, stale-while-revalidate=86400',
      },
    })
  },
})
