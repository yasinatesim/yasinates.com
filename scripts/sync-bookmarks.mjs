// Reads every GitHub star and star list of the site owner and stores them as one gzipped JSON in Netlify Blobs,
// where /api/bookmarks serves them from. Run daily by .github/workflows/sync-bookmarks.yml.
// Env: GITHUB_TOKEN (any token, only public data is read), NETLIFY_SITE_ID, NETLIFY_AUTH_TOKEN.
import { gzipSync } from 'node:zlib'
import { getStore } from '@netlify/blobs'

const LOGIN = 'yasinatesim'
const DESCRIPTION_LENGTH = 200

const { GITHUB_TOKEN, NETLIFY_SITE_ID, NETLIFY_AUTH_TOKEN } = process.env
if (!GITHUB_TOKEN || !NETLIFY_SITE_ID || !NETLIFY_AUTH_TOKEN) {
  throw new Error('GITHUB_TOKEN, NETLIFY_SITE_ID and NETLIFY_AUTH_TOKEN are required')
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function github(path, init) {
  let failure
  for (let attempt = 0; attempt < 6; attempt++) {
    if (attempt > 0) await sleep(2000 * 2 ** attempt)
    try {
      const res = await fetch(`https://api.github.com/${path}`, {
        ...init,
        headers: { Authorization: `Bearer ${GITHUB_TOKEN}`, Accept: 'application/vnd.github.star+json' },
        signal: AbortSignal.timeout(30_000),
      })
      const body = await res.json()
      if (res.ok && !body.errors) return body
      failure = `${res.status} ${JSON.stringify(body.errors ?? body.message)}`
    } catch (e) {
      failure = String(e)
    }
  }
  throw new Error(`GitHub request failed: ${path} ${failure}`)
}

const graphql = async (query, variables) =>
  (await github('graphql', { method: 'POST', body: JSON.stringify({ query, variables }) })).data

async function mapLimit(items, limit, fn) {
  const results = new Array(items.length)
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const index = next++
      results[index] = await fn(items[index])
    }
  }
  await Promise.all(Array.from({ length: limit }, worker))
  return results
}

async function fetchListRepos({ id }) {
  const names = []
  let cursor = null
  do {
    const { node } = await graphql(
      `query ($id: ID!, $cursor: String) {
        node(id: $id) { ... on UserList { items(first: 100, after: $cursor) {
          pageInfo { hasNextPage endCursor } nodes { ... on Repository { nameWithOwner } }
        } } }
      }`,
      { id, cursor },
    )
    for (const item of node.items.nodes) if (item?.nameWithOwner) names.push(item.nameWithOwner)
    cursor = node.items.pageInfo.hasNextPage ? node.items.pageInfo.endCursor : null
  } while (cursor)
  return names
}

const { user } = await graphql(
  `query ($login: String!) {
    user(login: $login) { starredRepositories { totalCount } lists(first: 100) { nodes { id name slug isPrivate } } }
  }`,
  { login: LOGIN },
)
const total = user.starredRepositories.totalCount
const lists = user.lists.nodes.filter((list) => !list.isPrivate)

const pages = Array.from({ length: Math.ceil(total / 100) }, (_, i) => i + 1)
const starred = await mapLimit(pages, 8, (page) => github(`users/${LOGIN}/starred?per_page=100&page=${page}`))
const members = await mapLimit(lists, 6, fetchListRepos)

const listsByRepo = new Map()
members.forEach((names, index) => {
  for (const name of names) listsByRepo.set(name, [...(listsByRepo.get(name) ?? []), index])
})

// Keyed by name: a star added while the pages load shifts them, so the same repo can show up twice.
const repos = new Map()
for (const { repo } of starred.flat()) {
  if (repo.private) continue
  repos.set(repo.full_name, [
    repo.full_name,
    (repo.description ?? '').replace(/\s+/g, ' ').trim().slice(0, DESCRIPTION_LENGTH),
    repo.language,
    repo.topics ?? [],
    repo.stargazers_count,
    (repo.pushed_at ?? '').slice(0, 10),
    repo.archived ? 1 : 0,
    listsByRepo.get(repo.full_name) ?? [],
  ])
}

// Never replace good data with a partial read.
if (repos.size < total * 0.98 || lists.length === 0) {
  throw new Error(`Incomplete read: ${repos.size} of ${total} stars, ${lists.length} lists`)
}

const file = gzipSync(
  JSON.stringify({
    generatedAt: new Date().toISOString(),
    lists: lists.map(({ slug, name }) => ({ slug, name })),
    repos: [...repos.values()],
  }),
  { level: 9 },
)
await getStore({ name: 'bookmarks', siteID: NETLIFY_SITE_ID, token: NETLIFY_AUTH_TOKEN }).set(
  'data.json.gz',
  new Blob([file]),
)
console.log(`${repos.size} repos, ${lists.length} lists, ${(file.length / 1e6).toFixed(2)} MB gzipped`)
