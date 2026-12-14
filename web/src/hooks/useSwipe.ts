import { useCallback, useRef, type PointerEvent as RPointerEvent, type RefObject } from "react";
import { flushSync } from "react-dom";

export interface SwipeOptions {
  onNext?: () => void;          // swipe right→left (card slides out to the left)
  onPrev?: () => void;          // swipe left→right (previous card comes back)
  onOpen?: () => void;          // swipe up
  canNext: boolean;
  canPrev: boolean;
  reducedMotion: boolean;
  commitRatio?: number;         // share of width that commits (SPEC: 30%)
  flickVelocity?: number;       // px/ms that commits regardless of distance
  prevDragFactor?: number;
  /** false: swipe-up opens straight away (the caller animates, e.g. a view transition). */
  openAnimation?: boolean;      // how far the card follows a "previous" drag (1 = with the finger)
  /** Take over next/prev transitions (e.g. a two-layer card stack). Gets where the card was released. */
  onCommit?: (dir: "next" | "prev", release: Release) => void;
  /** Which way a sideways drag is heading (null when it ends without a move), so the caller can show
   *  the story that would come next underneath the card. */
  onDrag?: (dir: "next" | "prev" | null) => void;
}

export interface Release { from: string; dx: number; velocity: number }

type Axis = "x" | "y" | null;
const EASE_OUT = "cubic-bezier(.2,.8,.2,1)";

/**
 * Pointer Events gesture engine (one code path for touch and mouse). The card follows the finger
 * via transform only; on release it commits or springs back. Returns handlers to spread on the card.
 */
export function useSwipe(ref: RefObject<HTMLElement | null>, o: SwipeOptions) {
  const st = useRef({ id: -1, x0: 0, y0: 0, t0: 0, dx: 0, dy: 0, axis: null as Axis, moved: false, lastX: 0, lastT: 0, vx: 0, dir: null as "next" | "prev" | null });
  const opts = useRef(o);
  opts.current = o;

  const set = (tf: string, op = "") => {
    const el = ref.current;
    if (!el) return;
    el.style.transform = tf;
    el.style.opacity = op;
  };

  const animate = (frames: Keyframe[], duration: number) => {
    const el = ref.current;
    if (!el) return Promise.resolve();
    const a = el.animate(frames, { duration, easing: EASE_OUT, fill: "forwards" });
    return a.finished.then(() => {
      a.cancel();
    });
  };

  const report = (dir: "next" | "prev" | null) => {
    if (st.current.dir === dir) return;
    st.current.dir = dir;
    opts.current.onDrag?.(dir);
  };

  const springBack = () => {
    report(null);
    const el = ref.current;
    if (!el) return;
    const from = el.style.transform || "none";
    set("", "");
    void animate([{ transform: from }, { transform: "none" }], 220);
  };

  /** Slide the card out (or fade with reduced motion), then run the callback. */
  const commit = (dir: "next" | "prev" | "open", release?: Partial<Release>) => {
    const el = ref.current;
    const { reducedMotion, onNext, onPrev, onOpen, onCommit } = opts.current;
    const cb = dir === "next" ? onNext : dir === "prev" ? onPrev : onOpen;
    if (onCommit && dir !== "open") {
      return onCommit(dir, { from: el?.style.transform || "none", dx: 0, velocity: 0, ...release });
    }
    if (!el) return cb?.();
    if (dir === "open" && opts.current.openAnimation === false) return cb?.();
    el.getAnimations().forEach((a) => a.finish());
    if (dir === "prev") {
      set("", "");
      return cb?.();
    }
    const from = el.style.transform || "none";
    const w = el.offsetWidth;
    const to = reducedMotion ? from
      : dir === "next" ? `translateX(${-w * 1.2}px) rotate(-8deg)`
      : "translateY(-24px)";
    const frames: Keyframe[] = reducedMotion
      ? [{ opacity: 1 }, { opacity: 0 }]
      : [{ transform: from, opacity: 1 }, { opacity: 1, offset: 0.7 }, { transform: to, opacity: dir === "open" ? 0.4 : 0 }];
    const out = el.animate(frames, { duration: reducedMotion ? 140 : 260, easing: EASE_OUT, fill: "forwards" });
    void out.finished.then(() => {
      set("", "");
      if (dir === "open") return cb?.();      // navigates away; keep the end frame until unmount
      flushSync(() => cb?.());                 // render the new content before the old frame is dropped
      out.cancel();
      el.animate(reducedMotion ? [{ opacity: 0 }, { opacity: 1 }]
        : [{ transform: "translateY(10px) scale(0.98)", opacity: 0.5 }, { transform: "none", opacity: 1 }],
        { duration: reducedMotion ? 140 : 240, easing: EASE_OUT });
    }, () => {});
  };

  const onPointerDown = useCallback((e: RPointerEvent) => {
    if (e.button !== 0 || st.current.id !== -1) return;
    const target = e.target as HTMLElement;
    if (target.closest("input, select, textarea")) return;
    st.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: e.timeStamp, dx: 0, dy: 0, axis: null, moved: false, lastX: e.clientX, lastT: e.timeStamp, vx: 0, dir: null };
  }, []);

  const onPointerMove = useCallback((e: RPointerEvent) => {
    const s = st.current;
    if (e.pointerId !== s.id) return;
    s.dx = e.clientX - s.x0;
    s.dy = e.clientY - s.y0;
    if (!s.axis && Math.hypot(s.dx, s.dy) > 8) {
      s.axis = Math.abs(s.dx) >= Math.abs(s.dy) ? "x" : "y";
      s.moved = true;
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    }
    const dt = e.timeStamp - s.lastT;
    if (dt > 0) s.vx = (e.clientX - s.lastX) / dt;
    s.lastX = e.clientX;
    s.lastT = e.timeStamp;
    if (s.axis === "x") report(s.dx < 0 ? (opts.current.canNext ? "next" : null) : s.dx > 0 ? (opts.current.canPrev ? "prev" : null) : null);
    if (opts.current.reducedMotion) return;
    if (s.axis === "x") {
      const { canNext, canPrev } = opts.current;
      // Resist at the ends of the stack.
      const blocked = (s.dx < 0 && !canNext) || (s.dx > 0 && !canPrev);
      const dx = blocked ? s.dx * 0.25 : s.dx > 0 ? s.dx * (opts.current.prevDragFactor ?? 1) : s.dx;
      set(`translateX(${dx}px) rotate(${dx * 0.02}deg)`);
    } else if (s.axis === "y" && s.dy < 0 && opts.current.onOpen) {
      set(`translateY(${s.dy * 0.4}px)`);
    }
  }, []);

  const end = useCallback((e: RPointerEvent) => {
    const s = st.current;
    if (e.pointerId !== s.id) return;
    s.id = -1;
    const el = ref.current;
    if (!s.moved || !el) return;
    const { canNext, canPrev, onOpen, commitRatio = 0.3, flickVelocity = 0.5 } = opts.current;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    if (s.axis === "x") {
      const far = Math.abs(s.dx) > w * commitRatio;
      const flick = Math.abs(s.vx) > flickVelocity && Math.sign(s.vx) === Math.sign(s.dx);
      const release = { dx: s.dx, velocity: flick ? s.vx : 0 };
      if ((far || flick) && s.dx < 0 && canNext) return commit("next", release);
      if ((far || flick) && s.dx > 0 && canPrev) return commit("prev", release);
    } else if (s.axis === "y" && onOpen && s.dy < -Math.min(120, h * 0.2)) {
      return commit("open");
    }
    springBack();
  }, [ref]);

  /** Swallow the click that ends a drag, so links on the card don't fire. */
  const onClickCapture = useCallback((e: React.MouseEvent) => {
    if (st.current.moved) {
      e.preventDefault();
      e.stopPropagation();
      st.current.moved = false;
    }
  }, []);

  return {
    handlers: { onPointerDown, onPointerMove, onPointerUp: end, onPointerCancel: end, onClickCapture },
    commit,
  };
}
