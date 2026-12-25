/**
 * The last edition's aftermovie, shown on the landing page under "About the fest" (HomeInfo: Aftermovie).
 * From the team, 2026-12-25. The title is YouTube's own (oEmbed).
 */
export const aftermovie = {
  youtubeId: '7ElaIGVvlAM',
  edition: '2026',
  title: 'Elan & nVision 2026 Official Aftermovie',
  tagline: 'The Last Ronin',
  eyebrow: 'Last year, on film',
  heading: 'The Aftermovie',
  note: 'Three days, one campus, fifty thousand people. Dim the house lights and relive the 2026 edition before the curtain rises again.',
}

/** the cover YouTube serves for it (webp): the large one on wide screens, the 640 px one on phones */
export const aftermovieCover = (id: string) => ({
  large: `https://i.ytimg.com/vi_webp/${id}/maxresdefault.webp`,
  small: `https://i.ytimg.com/vi_webp/${id}/sddefault.webp`,
})

/** the player, without YouTube's tracking cookies until someone presses play inside it */
export const aftermovieEmbed = (id: string) => `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&modestbranding=1&playsinline=1`
