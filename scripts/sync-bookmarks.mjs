// Reads every GitHub star, star list and README of the site owner and stores them in Netlify Blobs: the repos as one
// gzipped JSON (/api/bookmarks) and the README words as a search index (/api/bookmarks-readme).
// Run daily by .github/workflows/sync-bookmarks.yml.
// Env: GITHUB_TOKEN (any token, only public data is read), NETLIFY_SITE_ID, NETLIFY_AUTH_TOKEN.
import { posix } from 'node:path'
import { gunzipSync, gzipSync } from 'node:zlib'
import { getStore } from '@netlify/blobs'
import { readmeShardOf, readmeWords } from '../src/utils/bookmarks.ts'

const LOGIN = 'yasinatesim'
const DESCRIPTION_LENGTH = 200
const README_FILES = ['README.md', 'readme.md', 'Readme.md', 'README.MD', 'README.rst', 'README.markdown', 'README', '.github/README.md', 'docs/README.md']
const README_BATCH = 20
// The token of a GitHub Action gets 1,000 GraphQL requests per hour and the lists need over 300 of them. What doesn't
// fit is read on the next runs.
const README_LIMIT = process.env.GITHUB_ACTIONS ? 8000 : Infinity
// Leaves the job (20 minutes) time to save what it has when GitHub is slow.
const README_MINUTES = process.env.GITHUB_ACTIONS ? 10 : Infinity
// Words in more than this share of the READMEs ("the", "install") are not worth storing: they match every repo.
const COMMON_WORD_SHARE = 0.3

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

let readmeDeadline = Infinity

// Finds the first existing file of each repo ({ name, files }); `text` is '' when there is none. Repos that could not
// be read are left out and keep their old words, so README trouble never blocks saving the stars and lists.
async function fetchFirstFiles(requests) {
  if (requests.length === 0 || Date.now() > readmeDeadline) return []
  const query = requests.map(({ name, files }, i) => {
    const [owner, repo] = name.split('/')
    const objects = files.map((file, f) => `f${f}: object(expression: ${JSON.stringify(`HEAD:${file}`)}) { ... on Blob { text } }`)
    return `r${i}: repository(owner: ${JSON.stringify(owner)}, name: ${JSON.stringify(repo)}) { ${objects.join(' ')} }`
  })
  let body = null
  try {
    const res = await fetch('https://api.github.com/graphql', {
      method: 'POST',
      body: JSON.stringify({ query: `{ ${query.join(' ')} }` }),
      headers: { Authorization: `Bearer ${GITHUB_TOKEN}` },
      signal: AbortSignal.timeout(30_000),
    })
    body = await res.json()
  } catch {
    // A timeout or a gateway error page: handled below like any other request that was too big.
  }
  const errors = body?.errors ?? []
  if (/rate limit/i.test([body?.message, ...errors.map((e) => e.message)].join(' '))) {
    readmeDeadline = 0
    return []
  }
  // Only errors about a single repo leave the rest of the answer trustworthy.
  if (!body?.data || errors.some((e) => !e.path || e.type === 'RESOURCE_LIMITS_EXCEEDED')) {
    if (requests.length === 1) return []
    await sleep(1000)
    const half = Math.ceil(requests.length / 2)
    return [...(await fetchFirstFiles(requests.slice(0, half))), ...(await fetchFirstFiles(requests.slice(half)))]
  }
  const failed = new Set(errors.filter((e) => e.type !== 'NOT_FOUND').map((e) => e.path[0]))
  return requests.flatMap(({ name, files }, i) => {
    if (failed.has(`r${i}`)) return []
    const index = files.findIndex((_, f) => body.data[`r${i}`]?.[`f${f}`]?.text)
    return [{ name, file: files[index] ?? '', text: index < 0 ? '' : body.data[`r${i}`][`f${index}`].text }]
  })
}

// Returns [name, words] for each README that could be read.
async function fetchReadmeWords(names) {
  const found = await fetchFirstFiles(names.map((name) => ({ name, files: README_FILES })))
  // The text of a symlink is the path it points to (monorepos: "packages/zod/README.md").
  const isLink = ({ text }) => text.length < 200 && /^[\w@./-]*readme[\w./-]*\s*$/i.test(text)
  const targets = found.filter(isLink).map(({ name, file, text }) => ({ name, files: [posix.join(posix.dirname(file), text.trim())] }))
  const linked = await fetchFirstFiles(targets)
  return [...found.filter((item) => !isLink(item)), ...linked].map(({ name, text }) => [name, readmeWords(text).join(' ')])
}

// See ReadmeShard in src/utils/bookmarks.ts for the shards and src/routes/api/bookmarks-readme.ts for the file.
function buildReadmeIndex(readmes) {
  const idsByWord = new Map()
  for (const { id, words } of readmes.toSorted((a, b) => a.id - b.id)) {
    if (!words) continue
    for (const word of words.split(' ')) {
      const ids = idsByWord.get(word)
      if (ids) ids.push(id)
      else idsByWord.set(word, [id])
    }
  }
  const shards = new Map()
  for (const [word, ids] of idsByWord) {
    const value = ids.length > readmes.length * COMMON_WORD_SHARE ? 0 : ids.map((id, i) => id - (ids[i - 1] ?? 0))
    const shard = readmeShardOf(word)
    if (!shards.has(shard)) shards.set(shard, [])
    shards.get(shard).push([word, value])
  }
  const directory = []
  const chunks = []
  let offset = 0
  for (const [shard, words] of shards) {
    const chunk = gzipSync(JSON.stringify(Object.fromEntries(words)), { level: 9 })
    directory.push([shard, [offset, chunk.length]])
    chunks.push(chunk)
    offset += chunk.length
  }
  const head = Buffer.from(JSON.stringify(Object.fromEntries(directory)))
  const size = Buffer.alloc(4)
  size.writeUInt32LE(head.length)
  return Buffer.concat([size, head, ...chunks])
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

const store = getStore({ name: 'bookmarks', siteID: NETLIFY_SITE_ID, token: NETLIFY_AUTH_TOKEN })

// README words from the previous runs: { nextId, repos: { name: { id, readAt, words } } }
const saved = await store.get('readme-state.json.gz', { type: 'arrayBuffer' })
const state = saved ? JSON.parse(gunzipSync(Buffer.from(saved)).toString()) : { nextId: 1, repos: {} }
const known = new Map(Object.entries(state.repos))
let { nextId } = state
const readmes = new Map([...repos.keys()].map((name) => [name, known.get(name) ?? { id: nextId++, readAt: '', words: '' }]))

// Dates have no time, so a repo pushed on the day it was read is read once more on the next day.
const today = new Date().toISOString().slice(0, 10)
const outdated = [...readmes.keys()]
  .filter((name) => readmes.get(name).readAt <= repos.get(name)[5])
  .sort((a, b) => readmes.get(a).readAt.localeCompare(readmes.get(b).readAt))
  .slice(0, README_LIMIT)
const batches = Array.from({ length: Math.ceil(outdated.length / README_BATCH) }, (_, i) =>
  outdated.slice(i * README_BATCH, (i + 1) * README_BATCH),
)
readmeDeadline = Date.now() + README_MINUTES * 60_000
const read = (await mapLimit(batches, 6, fetchReadmeWords)).flat()
for (const [name, words] of read) Object.assign(readmes.get(name), { readAt: today, words })
for (const [name, repo] of repos) repo.push(readmes.get(name).id)

const file = gzipSync(
  JSON.stringify({
    generatedAt: new Date().toISOString(),
    lists: lists.map(({ slug, name }) => ({ slug, name })),
    repos: [...repos.values()],
  }),
  { level: 9 },
)
const index = buildReadmeIndex([...readmes.values()])

// The state goes first: it owns the ids, so a run that stops halfway can't hand out the same id twice.
await store.set('readme-state.json.gz', new Blob([gzipSync(JSON.stringify({ nextId, repos: Object.fromEntries(readmes) }))]))
await store.set('readme-index.bin', new Blob([index]))
await store.set('data.json.gz', new Blob([file]))
console.log(`${repos.size} repos, ${lists.length} lists, ${(file.length / 1e6).toFixed(2)} MB gzipped`)
console.log(`${read.length} of ${outdated.length} changed READMEs read, ${(index.length / 1e6).toFixed(2)} MB index`)
