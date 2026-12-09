import type { APIRoute } from 'astro'
import { getCollection } from 'astro:content'
import { GROUPS, byOrder, costsPath } from '../lib/costs'
import { projectPath, projects } from '../lib/projects'

/** Every public page, for search engines. The 404 page is left out. */
export async function sitePaths(): Promise<string[]> {
  const all = await getCollection('costs')
  const posts = (Object.keys(GROUPS) as (keyof typeof GROUPS)[]).flatMap((g) =>
    all.filter((p) => p.data.group === g).toSorted(byOrder),
  )
  return [
    '/',
    '/our-work/',
    ...projects.map(projectPath),
    '/costs/',
    ...posts.map((p) => costsPath(p.data.slug)),
    '/price-calculator/',
    '/for-trades/',
    '/privacy/',
  ]
}

export const GET: APIRoute = async ({ site }) => {
  const base = site ?? new URL('https://q3interiors.ie')
  const urls = (await sitePaths())
    .map((p) => `  <url><loc>${new URL(p, base).toString()}</loc></url>`)
    .join('\n')
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } })
}
