import { getStore, type Store } from '@netlify/blobs'

// Netlify functions get Blobs access automatically; local dev needs both variables in `.env`.
export function openStore(name: string): Store {
  const siteID = process.env.NETLIFY_SITE_ID
  const token = process.env.NETLIFY_AUTH_TOKEN
  return siteID && token ? getStore({ name, siteID, token }) : getStore(name)
}
