import { gsap, SplitText } from "../lib/motion";

/**
 * All motion for the Workshops page.
 *
 * One gsap.matchMedia(): with motion allowed every trigger is built in page order;
 * with reduced motion nothing is built and the page simply sits still. Only
 * transform and opacity animate. The damask behind the page never moves, and
 * the title section scrolls as one piece (its words fade as they leave).
 *
 * Elements with a CSS transform of their own (the gilt corners, the cords, the
 * scroll cue) are only faded, never moved, so GSAP doesn't overwrite them.
 */

const MOVE = "(prefers-reduced-motion: no-preference)";
const FINE = "(hover: hover) and (pointer: fine)";

export function setupWorkshopsMotion(root: HTMLElement) {
  const all = <T extends Element = HTMLElement>(
    sel: string,
    scope: ParentNode = root,
  ) => [...scope.querySelectorAll<T>(sel)];
  const one = <T extends Element = HTMLElement>(
    sel: string,
    scope: ParentNode = root,
  ) => scope.querySelector<T>(sel)!;
  let introPlayed = false;

  const mm = gsap.matchMedia();
  mm.add({ move: MOVE, fine: FINE }, (ctx) => {
    const c = ctx.conditions as Record<"move" | "fine", boolean>;
    root.dataset.motion = c.move ? "on" : "still";
    if (!c.move) return;

    const cleanups: (() => void)[] = [];
    hero();
    notice();
    heads();
    exhibits();
    if (c.fine) tilt();
    return () => cleanups.forEach((f) => f());

    /* ───────────── the frame is gilded, the title rises, the portrait is unveiled ───────────── */
    function hero() {
      const sec = one(".whero");
      if (!introPlayed) {
        introPlayed = true;
        const split = SplitText.create(one(".whero__title", sec), {
          type: "words,chars",
          mask: "words",
        });
        gsap
          .timeline({ delay: 0.15 })
          .from(
            all(".gilt__rule--t, .gilt__rule--b", sec),
            { scaleX: 0, duration: 1.4, ease: "expo.inOut" },
            0,
          )
          .from(
            all(".gilt__rule--l, .gilt__rule--r", sec),
            { scaleY: 0, duration: 1.4, ease: "expo.inOut" },
            0.1,
          )
          .from(
            all(".gilt__corner", sec),
            { autoAlpha: 0, duration: 0.9, ease: "power2.out", stagger: 0.08 },
            0.6,
          )
          .from(
            one(".whero__panel", sec),
            { autoAlpha: 0, duration: 1, ease: "power2.out" },
            0,
          )
          .from(
            split.chars,
            {
              yPercent: 110,
              duration: 1.1,
              ease: "expo.out",
              stagger: 0.03,
              onComplete: () => split.revert(),
            },
            0.35,
          )
          .from(
            all(
              ".whero__eyebrow, .whero__script, .whero__lede, .whero__plate, .whero__cta > *",
              sec,
            ),
            {
              y: 24,
              autoAlpha: 0,
              duration: 1,
              ease: "expo.out",
              stagger: 0.08,
            },
            0.7,
          )
          .from(
            one(".whero__oval", sec),
            { scale: 0.86, autoAlpha: 0, duration: 1.6, ease: "expo.out" },
            0.4,
          )
          .from(
            one(".whero__oval img", sec),
            { yPercent: 14, autoAlpha: 0, duration: 1.6, ease: "expo.out" },
            0.75,
          )
          .from(
            one(".whero__caption", sec),
            { y: -16, autoAlpha: 0, duration: 0.9, ease: "back.out(2)" },
            1.3,
          )
          .from(one(".whero__cue", sec), { autoAlpha: 0, duration: 1 }, 1.6);
      }
      // scrolling away: the section scrolls as one piece; the words fade as they leave
      gsap
        .timeline({
          defaults: { ease: "none" },
          scrollTrigger: {
            trigger: sec,
            start: "top top",
            end: "bottom top",
            scrub: true,
          },
        })
        .to(one(".whero__inner", sec), { autoAlpha: 0 }, 0)
        .to(one(".whero__cue", sec), { autoAlpha: 0, duration: 0.2 }, 0);
    }

    /* ───────────── the notice lights word by word; the invitation is laid down and sealed ───────────── */
    function notice() {
      const sec = one(".wnotice");
      gsap.from(one(".wkicker", sec), {
        y: 30,
        autoAlpha: 0,
        duration: 1.1,
        ease: "expo.out",
        scrollTrigger: { trigger: sec, start: "top 80%", once: true },
      });
      gsap.fromTo(
        all(".wnotice__word", sec),
        { opacity: 0.15 },
        {
          opacity: 1,
          ease: "none",
          stagger: 0.1,
          scrollTrigger: {
            trigger: one(".wnotice__lead", sec),
            start: "top 80%",
            end: "bottom 50%",
            scrub: true,
          },
        },
      );
      gsap.from(all(".wnotice__more", sec), {
        y: 30,
        autoAlpha: 0,
        duration: 1.1,
        ease: "expo.out",
        scrollTrigger: {
          trigger: one(".wnotice__more", sec),
          start: "top 88%",
          once: true,
        },
      });
      const card = one(".winvite__card", sec);
      const go = { trigger: card, start: "top 85%", once: true };
      gsap
        .timeline({ scrollTrigger: go })
        .from(
          card,
          { y: 90, rotate: 5, autoAlpha: 0, duration: 1.3, ease: "expo.out" },
          0,
        )
        .from(
          one(".winvite__seal", sec),
          {
            scale: 2.2,
            rotate: -40,
            autoAlpha: 0,
            duration: 0.55,
            ease: "power4.in",
          },
          0.6,
        )
        .from(
          all(
            ".winvite__tag, .winvite__title, .winvite__text, .winvite__card .btn",
            sec,
          ),
          {
            y: 18,
            autoAlpha: 0,
            duration: 0.9,
            ease: "expo.out",
            stagger: 0.07,
          },
          0.45,
        );
    }

    /* section headings rise in, then the index */
    function heads() {
      const h = one(".whead");
      gsap.from(h.children, {
        y: 40,
        autoAlpha: 0,
        duration: 1.1,
        ease: "expo.out",
        stagger: 0.1,
        scrollTrigger: { trigger: h, start: "top 85%", once: true },
      });
      gsap.from(all(".windex li", h), {
        y: 16,
        autoAlpha: 0,
        duration: 0.8,
        ease: "expo.out",
        stagger: 0.08,
        delay: 0.35,
        scrollTrigger: { trigger: h, start: "top 85%", once: true },
      });
    }

    /* ───────────── each exhibit: the poster swings down onto its cords, the card's lines rise ───────────── */
    function exhibits() {
      all(".wex").forEach((ex, i) => {
        const go = { trigger: ex, start: "top 78%", once: true };
        const side = i % 2 ? 1 : -1;
        gsap
          .timeline({ scrollTrigger: go })
          .from(
            one(".wex__rail", ex),
            { scaleX: 0, duration: 1, ease: "expo.inOut" },
            0,
          )
          .from(
            one(".wex__swing", ex),
            {
              y: -60,
              rotate: side * 7,
              autoAlpha: 0,
              duration: 1.8,
              ease: "elastic.out(1, 0.55)",
            },
            0.25,
          )
          .from(
            one(".wex__plaque", ex),
            { y: -14, autoAlpha: 0, duration: 0.8, ease: "back.out(2)" },
            1,
          );
        const body = one(".wex__body", ex);
        gsap
          .timeline({ scrollTrigger: go })
          .from(
            body,
            { y: 60, autoAlpha: 0, duration: 1.2, ease: "expo.out" },
            0.15,
          )
          .from(
            all(".wex__domain, .wex__title, .wex__sub, .wex__facts li", body),
            {
              y: 24,
              autoAlpha: 0,
              duration: 0.9,
              ease: "expo.out",
              stagger: 0.06,
            },
            0.35,
          )
          .from(
            one(".wex__rule", body),
            { scaleX: 0, duration: 1, ease: "expo.inOut" },
            0.6,
          )
          .from(
            all(".wex__desc, .wex__label", body),
            {
              y: 18,
              autoAlpha: 0,
              duration: 0.9,
              ease: "expo.out",
              stagger: 0.06,
            },
            0.7,
          );
        gsap.from(all(".wex__learn li", body), {
          x: -20,
          autoAlpha: 0,
          duration: 0.8,
          ease: "expo.out",
          stagger: 0.07,
          scrollTrigger: {
            trigger: one(".wex__learn", body),
            start: "top 88%",
            once: true,
          },
        });
        gsap.from(all(".wex__people li, .wex__go", body), {
          y: 20,
          autoAlpha: 0,
          duration: 0.8,
          ease: "expo.out",
          stagger: 0.07,
          scrollTrigger: {
            trigger: one(".wex__foot", body),
            start: "top 92%",
            once: true,
          },
        });
      });
    }

    /* ───────────── a framed poster leans toward the cursor ───────────── */
    function tilt() {
      all(".wex__frame").forEach((frame) => {
        const t = one(".wex__tilt", frame);
        gsap.set(t, { transformPerspective: 1200 });
        const rx = gsap.quickTo(t, "rotationX", {
          duration: 0.6,
          ease: "power3.out",
        });
        const ry = gsap.quickTo(t, "rotationY", {
          duration: 0.6,
          ease: "power3.out",
        });
        const lift = gsap.quickTo(t, "y", {
          duration: 0.6,
          ease: "power3.out",
        });
        let box: DOMRect | null = null;
        const enter = () => {
          box = frame.getBoundingClientRect();
          lift(-10);
        };
        const move = (e: PointerEvent) => {
          if (!box) box = frame.getBoundingClientRect();
          const px = (e.clientX - box.left) / box.width - 0.5;
          const py = (e.clientY - box.top) / box.height - 0.5;
          ry(px * 10);
          rx(-py * 8);
        };
        const leave = () => {
          box = null;
          rx(0);
          ry(0);
          lift(0);
        };
        frame.addEventListener("pointerenter", enter);
        frame.addEventListener("pointermove", move);
        frame.addEventListener("pointerleave", leave);
        cleanups.push(() => {
          frame.removeEventListener("pointerenter", enter);
          frame.removeEventListener("pointermove", move);
          frame.removeEventListener("pointerleave", leave);
        });
      });
    }
  });
  return () => mm.revert();
}
