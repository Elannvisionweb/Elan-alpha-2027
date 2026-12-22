/**
 * Keeps the <head> in step with the page on every route change, for crawlers that render JavaScript and for
 * links shared from an inner page: title, meta description, canonical URL and the Open Graph / Twitter text.
 * index.html carries the home page's values for everything that reads the HTML without running it.
 */
export const SITE_URL = 'https://elannvision.org'

function setMeta(attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`)
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attr, key)
    document.head.appendChild(el)
  }
  el.content = content
}

function setLink(rel: string, href: string) {
  let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`)
  if (!el) {
    el = document.createElement('link')
    el.rel = rel
    document.head.appendChild(el)
  }
  el.href = href
}

/** `path` null: a page that does not exist (no canonical, kept out of the index) */
export function setPageHead({ title, description, path }: { title: string; description: string; path: string | null }) {
  document.title = title
  setMeta('name', 'description', description)
  setMeta('property', 'og:title', title)
  setMeta('property', 'og:description', description)
  setMeta('name', 'twitter:title', title)
  setMeta('name', 'twitter:description', description)
  const robots = document.head.querySelector('meta[name="robots"]')
  if (path === null) {
    document.head.querySelector('link[rel="canonical"]')?.remove()
    setMeta('name', 'robots', 'noindex')
    return
  }
  robots?.remove()
  const url = SITE_URL + path
  setLink('canonical', url)
  setMeta('property', 'og:url', url)
}
