/**
 * Primary navigation — section anchors in page order.
 * The landing page currently mounts Hero → Story → Watcher → Company → Dark Room → Note → Finale. The Events, Schedule,
 * Headliners, Gallery and Sponsors sections are built (src/components) but not
 * mounted; add them back in App.tsx and list their anchors here to enable them.
 */
export const NAV_LINKS = [
  { href: '#story', label: 'The Story' },
  { href: '#company', label: 'The Cast' },
  { href: '#darkroom', label: 'Dark Room' },
  { href: '#note', label: 'Ringmaster’s Note' },
  { href: '#finale', label: 'The Final Act' },
]
