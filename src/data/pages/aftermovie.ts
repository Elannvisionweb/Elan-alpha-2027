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

export const YT_ORIGIN = 'https://www.youtube-nocookie.com'
/**
 * The player, without YouTube's tracking cookies. With `autoplay` off it loads paused and takes commands by
 * postMessage (enablejsapi): the countdown loads it behind the leader and tells it to play at the reveal.
 */
export const aftermovieEmbed = (id: string, autoplay: boolean) =>
  `${YT_ORIGIN}/embed/${id}?autoplay=${autoplay ? 1 : 0}&enablejsapi=1&origin=${encodeURIComponent(location.origin)}&rel=0&modestbranding=1&playsinline=1`
