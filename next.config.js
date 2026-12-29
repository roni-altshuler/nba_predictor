const fs = require('node:fs')
const path = require('node:path')
const { seriesSlug } = require('./src/lib/seriesSlug')

// Next 15 logs a NoFallbackError for each rejected dynamicParams=false URL.
// Build a single route rule for the three indexed families, grouped by year
// to stay below the custom route limit. No middleware or per-request I/O.
function unknownArchivePath() {
  const read = file => JSON.parse(fs.readFileSync(path.join(__dirname, 'backend/data/history', file), 'utf8'))
  const archive = read('seasons.json').seasons.map(({ season }) => {
    if (!Number.isInteger(season)) throw new Error('Invalid archive season')
    const slugs = read(`season_${season}.json`).series.map(s => seriesSlug(s.series_id))
    const playoff = slugs.length ? `|series/(?:${slugs.join('|')})` : ''
    return `${season}(?:/(?:games${playoff}))?`
  })
  return `/seasons/:invalid((?!(?:${archive.join('|')})/?$)[^/]+(?:/games|/series/[^/]+)?)`
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  async headers() {
    return [{
      source: unknownArchivePath(),
      headers: [{ key: 'Cache-Control', value: 'private, no-store' }],
    }]
  },
  async rewrites() {
    return {
      beforeFiles: [
        // Use the App Router's 404 for both HTML and RSC prefetch requests.
        { source: unknownArchivePath(), destination: '/_not-found' },
        // Custom routes are case-insensitive. Use the canonical cache key for
        // a mixed-case V in an otherwise valid numeric series slug.
        {
          source: '/seasons/:season(\\d{4})/series/:a(\\d+)v:b(\\d+)',
          destination: '/seasons/:season/series/:a(\\d+)v:b',
        },
      ],
    }
  },
  // A single page exceeding this aborts the WHOLE build, and this site
  // prerenders 500 of them — 23 of which render ~1,300 games each out of a
  // 700KB JSON file. The default 60s is comfortable on an idle machine and
  // is not comfortable on a loaded one: under CPU contention the build failed
  // repeatedly, and the page it finally died on was Next's own built-in /500,
  // which contains none of this project's code. Three minutes is still a
  // hard ceiling on a genuine hang, and it is no longer a ceiling on a busy
  // runner having an ordinary bad day.
  staticPageGenerationTimeout: 180,
  // Pinned because a sibling lockfile one directory up makes Next infer the
  // wrong workspace root and warn on every build.
  outputFileTracingRoot: path.join(__dirname),
  images: {
    remotePatterns: [{ protocol: 'https', hostname: 'a.espncdn.com' }],
  },
}

module.exports = nextConfig
