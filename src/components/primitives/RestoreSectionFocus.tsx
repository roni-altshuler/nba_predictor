'use client'

import { useEffect } from 'react'

type SectionId = 'home-games' | 'home-teams' | 'home-players' | 'team-players'

/** Back can restore a fragment's scroll position after removing the focused link.
 * Run when the destination mounts, including after a delayed route response.
 */
export function RestoreSectionFocus({ id }: { id: SectionId }) {
  useEffect(() => {
    if (window.location.hash !== '#' + id || document.activeElement !== document.body) return
    document.getElementById(id)?.focus({ preventScroll: true })
  }, [id])
  return null
}
