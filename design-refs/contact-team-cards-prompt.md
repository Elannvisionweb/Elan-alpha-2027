# Prompt: Contact page — team cards, round 2

**Goal.** The Contact page's team section ("The Company") must feel like the best part of the site: every domain and every head, as large, premium playing cards that animate beautifully. Round 1 shipped a deal-from-deck. It works, but the cards are still modest and the motion plays once and is forgotten.

**Scope.** `src/components/page/TeamRoster.tsx`, `PlayingCard.tsx`, `content.css` (pcard rules), `src/pages/contact.css`. Same data (`domains` in `data/pages/about.ts`), same domain menu, same tokens. No new dependencies; GSAP + ScrollTrigger only.

## 1. Size
- Cards are the hero: width `clamp(240px, 26vw, 340px)`; two to three per row on desktop, one big card per row on phones (max 300px).
- Each domain table gets room to breathe and a spotlight cone falling on the cards.

## 2. Look (premium, still the dark circus)
- Face: ticket-paper stock, double foil frame, a **guilloche/engraved pattern** behind the name, a large gilt medallion with initials, suit pips, flourish rule, role in small caps italic.
- **Holographic foil**: a conic-gradient sheen that follows the pointer (not just a white glare), plus a soft edge glow in the domain's suit colour.
- Back: lacquered red, brass frame, monogram; a gentle shimmer sweeping across.
- Depth: layered shadows, a contact shadow on the felt that tightens as the card lifts.

## 3. Animation (try several, keep the best)
Build and compare at least three deal styles, then ship ONE and delete the rest:
1. **Scrubbed deal** — the deal is tied to scroll (`scrub`), reversible: scroll down, cards leave the deck, fan out and flip; scroll up, they gather back.
2. **Triggered deal + idle life** — one-shot deal, then each card floats (±4px, staggered) and the deck breathes.
3. **Spotlight reveal** — table is dark, spotlight sweeps across, each card flips as the light reaches it.
Judge on: does it read at a glance, is it smooth at 60fps, does it feel like the ringmaster is dealing, does it still look good when settled.

## 4. Behaviour
- Domain menu keeps working (re-deal on change). Hover: card lifts, straightens, tilts toward the pointer. Keyboard focus shows the same lift.
- `prefers-reduced-motion`: no deal, cards just shown face-up, no tilt.
- Touch: no tilt; tap lifts.
- Cards remain real text for screen readers (name, role); decorative parts `aria-hidden`.

## 5. Done means
- `tsc -b` clean, console clean, checked in the browser at ~800px and ~1400px widths.
- Report which animation won and why, what was removed, and what was not verified.
