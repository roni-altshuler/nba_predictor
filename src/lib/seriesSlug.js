/**
 * The URL-safe half of a series id.
 *
 * Series ids are `2026:1v18` — season, colon, the two franchise ids. **The
 * colon cannot go in a path segment.** Next prerendered
 * `/seasons/2026/series/2026:1v18` quite happily and then 404'd every one of
 * them at runtime, encoded or not; a colon is reserved in a URL path and the
 * router will not match it. The season is already in the path, so the
 * segment is just the tail: `/seasons/2026/series/1v18`.
 * @param {string} seriesId
 */
function seriesSlug(seriesId) {
  const tail = seriesId.split(':').pop() || seriesId
  return tail.replace(/[^A-Za-z0-9_-]/g, '-')
}

module.exports = { seriesSlug }
