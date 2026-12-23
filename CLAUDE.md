# yasinates.com — Claude Code Guide

## Project Overview

Personal portfolio and developer blog for Yasin Ateş. TanStack Start (SSR) host shell with
**component-level micro frontend architecture using tuvix.js** — every UI component is its own
independent micro-app, potentially using a different framework (React, Svelte, Vue).

| Area | Value |
|------|-------|
| Primary language | TypeScript (strict mode) |
| Frontend framework | React 19 + TanStack Router + TanStack Query |
| Build tool | Vinxi (Vite-based) |
| SSR | TanStack Start (full SSR — SEO critical) |
| Styling | CSS Modules (`.module.scss`) + Signal tokens (`src/styles/variables.css`); Tailwind removed |
| Test framework | Vitest |
| Module system | ESM only |
| Deployment | Netlify |
| Micro frontend | tuvix.js — component-level, multi-framework |
| CI performance | lighthouse-guard GitHub Action |

---

## Micro Frontend Architecture

### Core Principle

Every UI section is its own micro-app. Routes are thin shells. Components live inside
`src/micro-apps/{name}/` with their own hooks, utils, and sub-components.

```
Route (thin shell)
  └─ TuvixApp (SSR bridge)
       └─ micro-apps/{name}/App.tsx   ← main component
            └─ components/           ← sub-components, each with .module.scss
```

### Directory Structure

```
src/
├── routes/                          # TanStack Router — thin shells ONLY
│   ├── __root.tsx                   # Root layout — mounts header + footer micro-apps
│   ├── index.tsx                    # Home — mounts 5 micro-app containers
│   ├── hakkimda.tsx
│   ├── projeler.tsx
│   ├── github.tsx
│   ├── youtube.tsx
│   ├── blog.tsx
│   ├── $postId.tsx
│   └── iletisim.tsx
│
├── micro-apps/
│   ├── _shared/
│   │   ├── queryClient.ts           # Singleton TanStack QueryClient
│   │   └── eventBus.ts             # Typed cross-app event bus (NEW)
│   │
│   ├── header/          [React]     # TanStack Router integration
│   ├── footer/          [Svelte]    # Static — Svelte showcase
│   │
│   ├── hero/            [React]     # Home: animated hero section
│   ├── about-preview/   [React]     # Home: short bio + tech stack preview
│   ├── projects-preview/[React]     # Home: featured GitHub/YouTube/other
│   ├── blogs-preview/   [Svelte]    # Home: recent blog posts — Svelte showcase
│   ├── contact-preview/ [Vue]       # Home: CTA card — Vue showcase
│   │
│   ├── about/           [React]     # /hakkimda full page
│   │   └── components/
│   │       ├── ProfileCard.tsx + ProfileCard.module.scss
│   │       ├── TechGrid.tsx   + TechGrid.module.scss
│   │       └── SocialLinks.tsx+ SocialLinks.module.scss
│   │
│   ├── github/          [React]
│   │   └── components/
│   │       └── GithubCard.tsx + GithubCard.module.scss
│   │
│   ├── youtube/         [React]
│   │   └── components/
│   │       └── YoutubeCard.tsx + YoutubeCard.module.scss
│   │
│   ├── projects/        [React]
│   │   └── components/
│   │       ├── GithubProjectCard.tsx + GithubProjectCard.module.scss
│   │       ├── YoutubeVideoCard.tsx  + YoutubeVideoCard.module.scss
│   │       └── OtherProjectCard.tsx  + OtherProjectCard.module.scss
│   │
│   ├── blog-list/       [React]
│   │   └── components/
│   │       ├── BlogCard.tsx   + BlogCard.module.scss
│   │       └── TabFilter.tsx  + TabFilter.module.scss
│   │
│   ├── post-detail/     [React]
│   │   └── components/
│   │       ├── PostContent.tsx    + PostContent.module.scss
│   │       └── RelatedPosts.tsx   + RelatedPosts.module.scss
│   │
│   └── contact/         [Vue]       # /iletisim full page
│       └── components/
│           ├── ContactInfo.vue  + ContactInfo.module.scss
│           └── SocialLinks.vue  + SocialLinks.module.scss
│
├── hooks/                           # TanStack Query hooks (shared, server-agnostic)
├── utils/                           # Pure utility functions
├── constants/                       # Static data
├── styles/                          # Global CSS (variables.css tokens, app.css base + .sg-* primitives)
├── client.tsx                       # Client entry — hydrate + orchestrator init
├── ssr.tsx                          # SSR entry
└── router.tsx                       # Router config
```

### Route Shell Pattern

```tsx
// routes/iletisim.tsx — thin shell (ONLY this, nothing else)
import { createFileRoute } from '@tanstack/react-router'
import { TuvixApp } from '@tuvix.js/react'
import { ContactApp } from '~/micro-apps/contact/App'

export const Route = createFileRoute('/iletisim')({
  head: () => ({ meta: seo({ title: '...', description: '...' }) }),
  component: () => <TuvixApp name="contact-app" App={ContactApp} />,
})
```

### Event Bus Typed Contract

```typescript
// micro-apps/_shared/eventBus.ts
type EventMap = {
  'hero:cta-clicked':    { target: 'projects' | 'contact' }
  'blog:post-selected':  { postId: string; title: string }
  'blog:filter-changed': { tab: 'all' | 'medium' | 'devto' }
  'nav:route-changed':   { pathname: string }
}
```

### Framework Distribution

| Micro-app | Framework | Reason |
|-----------|-----------|--------|
| `header` | React | TanStack Router hooks required |
| `footer` | Svelte | Static — ideal Svelte demo |
| `hero` | React | Complex CSS animations |
| `about-preview` | React | Tech grid with inline SVGs |
| `projects-preview` | React | TanStack Query (GitHub + YouTube) |
| `blogs-preview` | Svelte | Native fetch — Svelte showcase |
| `contact-preview` | Vue | Simple CTA — Vue showcase |
| `about` | React | Full tech stack, social links |
| `github` | React | TanStack Query |
| `youtube` | React | TanStack Query |
| `projects` | React | 3 data sources |
| `blog-list` | React | Tab state + 2 APIs |
| `post-detail` | React | SyntaxHighlighter |
| `contact` | Vue | Form-like — Vue showcase |

### tuvix.js Packages

```
@tuvix.js/react         — React adapter (SSR-ready)
@tuvix.js/svelte        — Svelte adapter (to be verified/built)
@tuvix.js/vue           — Vue adapter (to be verified/built)
@tuvix.js/core          — Orchestrator
@tuvix.js/event-bus     — Cross-app typed events
```

### Known tuvix.js Gaps (to discover during implementation)

| Gap | Status |
|-----|--------|
| `@tuvix.js/svelte` SSR adapter | Unknown — verify |
| `@tuvix.js/vue` SSR adapter | Unknown — verify |
| Built-in event bus API | Exists (`@tuvix.js/event-bus`) — test |
| Non-React SSR hydration | Unknown — test |

---

## Commands

```bash
# Development
npm run dev          # Start dev server (Vinxi)

# Build & Deploy
npm run build        # Production build
npm start            # Start production server

# Type checking
npx tsc --noEmit     # TypeScript type check

# Tests
npm test             # Run all tests (Vitest)
npm run test:watch   # Watch mode
npm run test:coverage # Coverage report
```

---

## Coding Standards

### Type Safety — STRICT

- `strict: true` in tsconfig — no exceptions
- **`any` type is FORBIDDEN** — use `unknown` with `instanceof` guards
- Catch clauses: always `catch (e: unknown)`, never `catch (e: any)`

```typescript
// ✅ Correct
try {
  const data = await fetchData()
} catch (e: unknown) {
  if (e instanceof Error) console.error(e.message)
}

// ❌ Wrong
catch (e: any) { console.error(e.message) }
```

### Styling

- **Do NOT add new Tailwind classes** — removal in progress
- All components use **CSS Modules** (`.module.scss` co-located)
- No inline styles with magic numbers — use CSS custom properties
- SCSS files live inside the micro-app directory, not in `src/routes/`

### React Patterns

- Functional components only — no class components except ErrorBoundary
- Data fetching: TanStack Query hooks in `src/hooks/` only
- No direct API calls in components
- Route files: `createFileRoute()` + `TuvixApp` only — no component logic

### SSR / SEO — NEVER BREAK

- Every route must have `head()` returning meta tags via `seo()` util
- No browser-only APIs at top level (`window`, `document`, `localStorage`)
- Guard: `if (typeof window !== 'undefined') { ... }`
- Canonical URLs must be preserved on all routes

### SSR Pattern for Non-React Micro-apps

Non-React frameworks (Svelte, Vue, Angular) cannot render during SSR unless explicitly pre-rendered.
**The correct pattern:**

```tsx
// Route loader: pre-render on server
loader: async () => ({
  ssrHtml: await renderSvelteToString(FooterSvelte),   // Svelte
  // OR: await renderVueToString(ContactVue),          // Vue
  // OR: await renderAngularToString(Component, {...}) // Angular
})

// Bridge component: static import, accepts ssrHtml prop
import FrameworkComponent from './Component.svelte'    // static import
export default function Bridge({ ssrHtml = '' }) {
  const ref = useRef(null)
  useEffect(() => {
    // mount with hydrate:true so framework reuses SSR HTML
    new FrameworkComponent({ target: ref.current, hydrate: true })
  }, [])
  return <div ref={ref} dangerouslySetInnerHTML={{ __html: ssrHtml }} suppressHydrationWarning />
}
```

Server utilities (import from sub-path, not main):
- Svelte: `renderSvelteToString` from `@tuvix.js/svelte/server`
- Vue: `renderVueToString` from `@tuvix.js/vue/server`
- Angular: `renderAngularToString` from `@tuvix.js/angular/server`

**Build notes:**
- `@tuvix.js/svelte/server` uses `new Function('m','return import(m)')` to load `svelte/server` at runtime — prevents Vite/Rollup CJS static scanner from failing when `svelte/server` (Svelte 5 API) is absent. Svelte 4 falls back to `App.render()`.
- Svelte components must be compiled with `hydratable: true` (set in `app.config.ts` `svelte({ compilerOptions: { hydratable: true } })`) for `hydrate: true` to work at runtime.
- `@angular/animations` must be installed as a peer dep for Angular builds

### Micro-app Rules

- Apps communicate ONLY via `@tuvix.js/event-bus` or `_shared/eventBus.ts` — **no cross-app imports**
- Each micro-app handles its own data fetching via hooks
- Each component in `components/` has its own `.module.scss`
- No `<QueryClientProvider>` inside micro-apps — TanStack Router provides it at root

---

## Critical Rules

1. **SSR must keep working** — SEO-critical; breaking SSR is a critical failure
2. **No `any` types** — TypeScript strict mode is non-negotiable
3. **No new Tailwind** — migrating away from it
4. **Visual parity** — do not change appearance without explicit instruction
5. **No `console.log` in production code** — remove before committing
6. **Lighthouse scores** — must not degrade
7. **No cross-micro-app imports** — only event bus communication
8. **Route files are thin shells** — no component logic in routes
9. **No dynamic `import()` in application code** — use static imports at file top. Dynamic imports inside `useEffect` or component bodies break SSR (render empty HTML server-side). Non-React framework components (Svelte, Vue, Angular) must be SSR-rendered via route loaders + tuvix.js server utilities, not deferred with lazy imports.

---

## Testing Requirements

**Framework:** Vitest
**Test location:** `src/__tests__/`
**Coverage target:** ≥ 70% on `src/hooks/` and `src/utils/`

Priority test targets:
- `src/utils/seo.ts` — pure function
- `src/utils/slugify.ts` — pure function with Turkish characters
- `src/hooks/use*.ts` — query hooks with mocked axios
- `src/micro-apps/_shared/eventBus.ts` — typed bus logic

```bash
npm install --save-dev vitest @vitest/coverage-v8 @testing-library/react @testing-library/jest-dom
```

---

## Development Workflow

### Standard Feature Workflow

1. **Brainstorm** — `/superpowers:brainstorming` before any non-trivial feature
2. **Enhance** — `/prompt-enhancer` → generates BRAID graph for complex tasks
3. **Solve** — `/braid-solver` executes the BRAID graph deterministically
4. **Plan** — `/superpowers:writing-plans` → structured implementation plan
5. **TDD** — `/superpowers:test-driven-development` → write failing test first
6. **Implement** — follow `.claude/references/coding-standards.md`
7. **Review** — `/wtf-code-reviewer` after every implementation (mandatory)
8. **Verify** — `/superpowers:verification-before-completion`
9. **Commit** — descriptive commit message
10. **Delta review** — `/code-review-graph:review-delta` after every commit

### For Micro Frontend Tasks

1. `/microfrontend-migrator` agent for component extraction
2. `/prompt-enhancer` → `/braid-solver` for complex migrations
3. Always verify SSR after migration
4. Test event bus communication between apps

### For Parallel Work

1. `/superpowers:dispatching-parallel-agents` — spawn independent subagents
2. Each agent works on one micro-app in isolation
3. Merge when all pass `/wtf-code-reviewer`

---

## Skill Integration Map

| Situation | Invoke |
|-----------|--------|
| Before any non-trivial feature | `/superpowers:brainstorming` |
| Complex multi-step tasks | `/prompt-enhancer` → `/braid-solver` |
| Planning implementation | `/superpowers:writing-plans` |
| Starting implementation | `/superpowers:test-driven-development` |
| Debugging a failure | `/superpowers:systematic-debugging` |
| Parallel independent tasks | `/superpowers:dispatching-parallel-agents` |
| Before claiming done | `/superpowers:verification-before-completion` |
| After any implementation | `/wtf-code-reviewer` (mandatory) |
| After each commit | `/code-review-graph:review-delta` |
| Before merge | `/code-review-graph:review-pr` |
| Migrating component to micro app | `/microfrontend-migrator` |
| TypeScript review | `/everything-claude-code:python-review` (adapt) |
| Security-sensitive code | `/everything-claude-code:security-review` |
| Looking up library docs | `/everything-claude-code:docs` |
| Frontend patterns | `/everything-claude-code:frontend-patterns` |
| API design | `/everything-claude-code:api-design` |
| E2E testing | `/everything-claude-code:e2e-testing` |

---

## Data Flow

```
User Request (SSR)
  → Vinxi/TanStack Start server
  → TanStack Router (route match)
  → Route shell (createFileRoute)
  → TuvixApp (SSR bridge)
  → micro-apps/{name}/App.tsx
  → components/ (sub-components)
  → src/hooks/ (TanStack Query)
  → External APIs (GitHub / Dev.to / Medium / YouTube)
  → HTML rendered → sent to client → hydrated

Cross-app communication:
  micro-app A → eventBus.emit('event:name', payload)
  micro-app B → eventBus.on('event:name', handler)
```

---

## Known Behaviors

- **`any[]` in useGithubRepos.ts** — `allRepos: any[]` should be typed
- **`console.log` in useGithubRepos.ts** — remove before production
- **Tailwind** — removed; `app.css` holds the base styles + the prototype's shared classes
- **Angular contact app runs zoneless** — never import `zone.js`: in the SSR process it replaces the global `Promise`, which breaks every server-side `fetch` and crashes the Vinxi dev worker
- **GitHub API on the server** — `fetchAllGithubRepos` keeps a 30-min in-memory server cache (stale copy served on errors) and sends `GITHUB_TOKEN` from the server env if set. Without a token the limit is 60 requests/hour per IP; when it is exhausted locally, GitHub sections render empty in dev. Set `GITHUB_TOKEN` in `.env` (gitignored) or Netlify env.
- **Medium archive** — Medium's RSS (`https://medium.com/feed/@yasinatesim`, fetched directly and parsed by `parseMediumFeed`; rss2json now answers with a Cloudflare challenge) only returns the 10 newest posts, and every other medium.com endpoint (profile, post pages, `?format=json`, GraphQL) is behind Cloudflare (403 for scripts). `src/utils/mediumArchive.ts` (server-only) remembers every post the feed returns in the Netlify Blobs store `medium-archive` (`index` = list metadata + `contentHash`, `content/<hash>` = bodies) and merges the live feed over it; archive-only fields like `publication` survive. Writes happen only when a post is new or edited, so edits show up while a post is still among the newest 10; after that its last version stays. The feed has no reading time: `readingMinutes` is computed from the post body (`countReadingMinutes`, 200 words/min) and stored in the index; Dev.to's own `reading_time_minutes` is used as-is. Route loaders read the list through the `getMediumPosts` server function (also on client-side navigations); `loadPostDetail` reads archived bodies. Netlify functions get Blobs access automatically; local dev needs `NETLIFY_SITE_ID` + `NETLIFY_AUTH_TOKEN` in `.env`, otherwise only the live feed renders.
- **Yer imleri (`/yer-imleri`)** — filters the owner's GitHub stars and star lists and copies the picked repos as an AI prompt. `scripts/sync-bookmarks.mjs` reads all stars + lists and writes one gzipped JSON to the Netlify Blobs store `bookmarks` (key `data.json.gz`); it refuses to overwrite good data with a partial read. It also indexes the words of every README: `readme-index.bin` holds one small gzipped file per first three letters (served by `/api/bookmarks-readme?shard=`, so a search downloads only its own words), and `readme-state.json.gz` keeps the words per repo so a run only rereads READMEs of repos pushed since the last read (at most 8,000 per Action run, GraphQL limit). Repo ids in that state are never reused. README-only matches are listed after the direct ones; words in over 30% of the READMEs never bring in a repo by themselves; Chinese/Japanese README text is not indexed. It runs daily in `.github/workflows/sync-bookmarks.yml` (Node 22.18+, because the script imports `src/utils/bookmarks.ts`; built-in `github.token`, repo secrets `NETLIFY_SITE_ID` + `NETLIFY_AUTH_TOKEN`; GitHub disables the schedule after 60 days without repo activity), or by hand with `GITHUB_TOKEN=$(gh auth token) npm run sync:bookmarks`. It is not a Netlify scheduled function (30 s limit) and the data is not committed (every commit is a paid deploy). `/api/bookmarks` serves the file still gzipped and `useBookmarks` unpacks it in the browser; all filtering is client-side in `src/utils/bookmarks.ts`. ~45% of the repos have no topics, so the "Teknoloji" filter also matches the name and description. The page is ad-free like `/github`.
- **Live content** — Medium, Dev.to, YouTube and GitHub are fetched live when a page is rendered; new posts/videos appear without a deploy. `src/ssr.tsx` marks successful (200) page renders with `Netlify-CDN-Cache-Control: public, durable, s-maxage=300, stale-while-revalidate=86400`, so Netlify's CDN serves cached HTML and new content shows up within ~5 minutes. The GitHub profile README (`yasinatesim/yasinatesim`) has its own "Update Blog Articles" workflow; GitHub auto-disables scheduled workflows after 60 days without repo activity.
- **SSR payload size** — loader data is serialized into the HTML for hydration, so list data stays slim: `fetchAllGithubRepos` keeps only the fields the UI reads, and Medium list items go through `toMediumListItem` (description trimmed to leading heading + first image + first paragraph, cover rewritten by `mediumImageUrl` to an 800px WebP from Medium's CDN; the article page asks for 1400px). Post bodies are only loaded by `loadPostDetail`. `@angular/compiler` is imported only by the contact micro-app (first import in `contact/App.tsx`, so it evaluates before `@angular/common`), not by `client.tsx`, so other pages don't download the JIT compiler.
- **Sitemap** — `/sitemap.xml` is generated per request in `src/ssr.tsx` (`buildSitemap` in `src/utils/sitemap.ts`): static pages + every Medium (archive included) and Dev.to post. There is no `public/sitemap.xml`; API routes only live under `/api`, which `robots.txt` disallows. Unknown `/$postId` paths return 404 + `noindex`; a bare Medium hash or an old slug with a known hash 301s to the current slug. When a blog source is unreachable the post route errors and `src/ssr.tsx` turns any render with an errored match into a 500 (the router itself leaves loader errors at 200), so error pages are neither indexed nor CDN-cached.
- **Medium/Dev.to canonicals** — every Medium story and Dev.to article points its canonical link at its `yasinates.com/<postId>` copy (set in each platform's story settings / `canonical_url` front matter), so the site is the original for Google and AdSense. New posts need the same setting. The article page (`post-detail`) shows no source badge and no "Medium'da oku"/"Dev.to'da oku" link, so it doesn't look like a mirror; blog list and home cards keep their source labels.
- **tuvix.js local copy** — source at `./tuvix.js/`; use npm package in app
- **Turkish route names** — `projeler`, `hakkimda`, `iletisim` are intentional
- **BlogApp.tsx** — standalone SPA version; listens to `tuvix:pathchange` event
- **src/components/Home/** — legacy, to be deleted after micro-app migration

---

## Design System: "Signal"

The site applies the "Signal" prototype **1:1** (dark-first, WebGL field background, bento home, sticky stacking project cards, pinned horizontal video track, ⌘K palette, light + dark mode). The standalone prototype was deleted after the port; the code below is the source of truth. Never redesign sections; changes must keep this look.
- **Tokens:** `src/styles/variables.css`. Dark is the default, light lives under `[data-theme='light']`. Use only these tokens.
- **Global classes:** `src/styles/app.css` holds the prototype's shared classes verbatim (`.wrap .section .page-top .micro .mono .btn(--primary,--ghost,--sm) .chip .tags .status-dot .live-badge .socials .sec-head .sec-cta .glass .spot .media .art .toast`…). Use them as plain class names from any framework; page-specific CSS lives in co-located `.module.scss` with the prototype's class names.
- **Theme / first paint:** inline head script in `__root.tsx` sets `data-theme` (localStorage `theme`, else `prefers-color-scheme`) and `motion-ready`. SSR `<head>` carries every route stylesheet in dev and prod (`vite-plugins/routeCss.ts`), so there is no unstyled first paint.
- **Motion runtime:** `src/micro-apps/header/runtime/`, mounted once by the header. Micro-apps only add markup attributes: `data-reveal` on a container with `data-rv` children (or `data-rv-self`), `data-spot` (render `<span class="spot" aria-hidden="true">` as first child), `data-tilt` (+`data-glare`), `data-magnetic` (+`data-magnetic-label`), `data-parallax`, `data-tilt-in`, `data-pan` (+`data-pan-track`), `data-stack`/`data-stack-card`, `data-copy-email`, `data-to-top`, `data-field-dim`. Reveals use the Web Animations API from a pre-hydration script: no class/attribute is added, above-the-fold content is never hidden.
- **Scroll effects on mobile:** the hero fold, the sticky project stack and the pinned video track run at every width; only `prefers-reduced-motion` turns them off. Below 861px the runtime adds `is-stacked` to `[data-stack]` and gives each card an inline `top`. A card taller than the viewport sticks by its bottom edge, so its CTAs stay readable. A pan isn't pinned when its content doesn't fit its `100svh` sticky block. On mobile the hero isn't pinned; it folds back as it leaves the top edge.
- **Rules from the user:**
  - No giant type (headings ≤ 3.5rem).
  - Project, blog and video cards are equal size; no oversized "featured" card (the home stack keeps its scroll effect with equal cards; the /youtube featured video block is part of the design).
  - Blog cover images are always visible inside the item, not only on hover.
  - The last item of the home video track must be fully visible.
  - No horizontal overflow at 360–1600px.
  - No contact form.
  - No coordinates or clock widgets.
  - Native `<select>` elements are replaced by the custom Signal dropdown.
- **SSR content must not depend on external APIs:** static texts render without data; data-driven parts get their own Suspense/error boundary, so a GitHub 403 never blanks a page.
- **AdSense** (the owner wants every ad format, as many as possible; never archive or replace his `yasinates-*` units, reuse and extend them): manual in-page units + auto-ads overlay formats (AdSense → Reklamlar → Siteye göre → yasinates.com): bottom anchor (mobile and desktop, dynamic), side rails (left + right), vignette (every 1 min) and intent-driven links/anchors/chips. Auto **in-page** formats (banner, multiplex) stay **off** (owner's choice after measuring prod on 2026-11-18): with them on, Google spent the page's ad budget on its own placements and left the manual units unfilled (home 0/6, a post 0/28), so slots collapsed ("ads appear then disappear"), and its auto-placed ads flickered in and out of the footer. Gizlilik ve mesajlaşma runs an **Offerwall** (rewarded ad, no close option; excluded on `/github`, `/youtube` and the two legal pages) and an **ad block recovery** message (its `fundingchoicesmessages` tag + `googlefcPresent` iframe load in `startAds`). `/github` and `/youtube` are excluded pages everywhere, `/yer-imleri` only in code. Manual units (all `yasinates-*`, slot IDs and the in-feed layout key in `src/micro-apps/_shared/ads/config.ts`): inline, square, feed, in-feed, sidebar, rail (left), side-rail (right), in-article, multiplex. `startAds()` (`_shared/ads/runtime.ts`, started by `__root.tsx` after hydration) loads the scripts and requests an ad (`push({ element })`) for each `ins.adsbygoogle` once the framework that owns it has mounted it and called `markAdReady` (filling earlier would put Google's iframe into markup React may still hydrate, e.g. inside the home `<Suspense>`) **and** it comes within three screens of the viewport (IntersectionObserver), so most answers arrive before the reader gets there and unreached slots don't spend the page's ad budget. **Ad slots never change height in front of the reader** (AdSense's own rule, support.google.com/adsense/answer/10762946): each slot's `.ad-slot__box` reserves the ad's height (`--ad-h`) with a `::before` spacer, because Google rewrites the inline styles of the `ins`'s ancestors (`height: 0`, `height: auto !important`, on phones `min-height: 0 !important`); an unfilled slot collapses (`data-ad-collapsed`) only while it is still below the viewport, otherwise (and for every slot once the ad script is blocked) runtime.ts fills the box with a link card to one of the site's pages (`HOUSE_PROMOS` in config.ts, `.ad-slot__house`; not an ad, so no label), as AdSense's help suggests for unfilled units. Fixed rails are just hidden when unfilled. It also measures Google's bottom anchor into `--anchor-h`, which the rails and the toast use to stay above it. **Once the ad script runs, moving to another page is a full page load** (a root effect subscribes to the router's `onBeforeLoad` (real navigations only, not hover preloads; `onBeforeNavigate` is skipped after a client-side redirect) and reloads once the target path differs; root `beforeLoad` holds the client-side render meanwhile; same-page hash/search changes stay client-side): AdSense counts one page view per document, so ad requests after client-side navigations shared the first page's quota and came back unfilled, which made rails and in-page slots vanish after the first page; a fresh document also drops the overlay ads before the ad-free pages and lets vignettes show between pages. Testing tip: AdSense throttles ads for an IP that reloads the site a lot (all slots `unfilled` for that visitor for up to a day), so judge fill from another network, not from a heavily reloaded dev browser. `<AdSlot kind>` (React `AdSlot.tsx`, Vue `AdSlot.vue`) marks itself; markup from `adSlotHtml()` in an HTML string needs its owner to mark it (post-detail in `onMounted`, the Angular contact page after bootstrap). Placements: home between sections and after Contact (never between Hero and About: `.hero + .section`); about/projects below the page head, between sections and at the end; blog list one under the filter bar, then `withFeedAds` (blog-list/posts.ts): a full-width display row after every 3 grid cells and an ad card (in-feed and square in turn) as the middle cell of every second row, never with fewer than 2 posts after it (`grid-auto-flow: dense` closes the holes collapsed ad cells leave; on one column only every second display row shows, to stay under 30% mobile ad density), + multiplex; post detail one in-article unit under the cover, in-article ads in the text (`insertArticleAds`: ≥3 top-level paragraphs and ≥1500 chars after the previous ad, the top one included; never in the last 2 paragraphs), multiplex, and a 300×600 sidebar unit (sticky only when the viewport is ≥880px tall, so it clears the bottom anchor); legal pages above and below the text (fluid units: the column is 760px); contact page one unit under the cards. Routes with `staticData: { adRails: true }` (every ad page except home, whose video track runs edge to edge) get fixed 160×600 rails 24px outside `.wrap` (clear of the 1360px header bar) from 1780px wide and 760px tall, raised above the anchor when needed. Display units have fixed pixel sizes per breakpoint (300×250 / 728×250 from 840px / 970×250 from 1100px; 250 wide under 360px; the square cell is 250×250 where the grid cell is narrow), because a served creative never resizes and a box tracking its container would let it stick out after a resize; in-article and multiplex run edge to edge under 760px, the in-feed card under 640px, because Google widens fluid ads to the viewport there. The frame and "Reklam" label only show once `data-ad-status="filled"`. Never put `data-reveal`/motion on ad slots (AdSense forbids animated ads). A visit that lands on `/github`, `/youtube` or `/yer-imleri` (`AD_FREE_PATHS` in `__root.tsx`) never loads the ad script and those pages render no slots: they only list GitHub/YouTube content, and AdSense's "replicated content" policy forbids ads there. On localhost every slot is unfilled (domain not approved): in dev, slots below the viewport collapse and the ones on screen show the link card.

## Micro Frontend Migration Status

| Area | Status |
|------|--------|
| Route thin shells | IN PROGRESS |
| home micro-apps (hero, about-preview, etc.) | TODO |
| about micro-app with sub-components | TODO |
| github / youtube micro-apps | TODO |
| projects micro-app | TODO |
| blog-list / post-detail micro-apps | TODO |
| contact micro-app (Vue) | TODO |
| footer micro-app (Svelte) | TODO |
| blogs-preview (Svelte) | TODO |
| contact-preview (Vue) | TODO |
| Event bus typed contract | TODO |
| @tuvix.js/svelte adapter | VERIFY |
| @tuvix.js/vue adapter | VERIFY |
| Tailwind removal | DONE |
| CSS Modules adoption | IN PROGRESS |
| Lighthouse CI guard | TODO |
| Vitest setup | TODO |


DO NOT include git add, commit, or push commands. Only provide the commit message. The commit message must not include any "Co-author" information.
