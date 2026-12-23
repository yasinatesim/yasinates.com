import { createFileRoute } from '@tanstack/react-router'
import { TuvixReactApp } from '@tuvix.js/react'
import { seo } from '~/utils/seo'
import BookmarksApp from '~/micro-apps/bookmarks/App'

const TITLE = 'Yer İmleri'
const DESCRIPTION =
  "GitHub'da yıldızladığım ve listelere ayırdığım depolar: listeye, dile, teknolojiye ve açıklamaya göre filtrele, seçtiklerini yapay zekâ aracına kopyala."

export const Route = createFileRoute('/yer-imleri')({
  component: () => <TuvixReactApp name="bookmarks-app" App={BookmarksApp} />,
  head: () => ({
    meta: [
      ...seo({
        title: `${TITLE} | Yasin Ateş`,
        url: 'https://yasinates.com/yer-imleri',
        description: DESCRIPTION,
        image: 'https://yasinates.com/og-image.jpg',
        keywords: 'yer imleri, github stars, açık kaynak, yapay zeka, agent, yasin ateş, developer',
      }),
    ],
    links: [{ rel: 'canonical', href: 'https://yasinates.com/yer-imleri' }],
    scripts: [
      {
        type: 'application/ld+json',
        children: JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: TITLE,
          url: 'https://yasinates.com/yer-imleri',
          description: DESCRIPTION,
        }),
      },
    ],
  }),
})
