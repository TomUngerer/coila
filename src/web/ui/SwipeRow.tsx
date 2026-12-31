import { useEffect, useRef, useState, type FocusEvent, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import Icon from "./Icon";
import { haptic } from "./haptics";
import { reducedMotion } from "./motionPrefs";

/** `label` is what it shows, `name` what it says to a screen reader. `run` may answer false: it didn't go through. `asks`: it asks first, so the row stays. */
export type SwipeAction = { label: string; name: string; icon: string; run: () => unknown; asks?: boolean };

/** The first stop: the lid stays that far open, to tap what's under it. */
const OPEN = 88;
/** The second stop, as a part of the row's width: from there, letting go does it. */
const FAR = 0.38;
/** Closes the row that's open, when another one is touched. */
let closeOpen: (() => void) | null = null;

/**
 * A row that slides off like a lid, with an action under each end: swipe it to the right to edit (or whatever `edit` does), to the left to remove. Two stops: a short swipe leaves
 * the action open, to tap; a longer one buzzes, and does it when you let go (pull back to change your mind). Without `edit` it only goes to the left.
 * A row can hold others (a visit and its drinks): each takes the touches that start on it. `as`: a div outside a list.
 */
export default function SwipeRow({ children, edit, remove, as: Tag = "li" }: { children: ReactNode; edit?: SwipeAction; remove: SwipeAction; as?: "li" | "div" }) {
  const row = useRef<HTMLElement>(null);
  const mine = (e: { target: EventTarget }) => (e.target as HTMLElement).closest(".swipe-row") === row.current;
  const [x, setX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [armed, setArmed] = useState(false);
  const g = useRef<{ id: number; x: number; y: number; from: number; on: boolean; dx: number; armed: boolean } | null>(null);
  const dead = useRef(false);
  const close = useRef(() => { setX(0); setArmed(false); }).current;
  useEffect(() => () => { if (closeOpen === close) closeOpen = null; }, [close]);

  const open = (to: number) => { setX(to); setArmed(false); closeOpen = to ? close : null; };
  const doEdit = () => { open(0); edit?.run(); };
  /** The row leaves to the left; back it comes if that didn't work. */
  const doRemove = async () => {
    if (remove.asks) { open(0); remove.run(); return; }
    setX(-(row.current?.offsetWidth ?? 400) - 8);
    if (!reducedMotion()) await new Promise((r) => setTimeout(r, 180));
    if ((await remove.run()) === false) open(0);
  };

  const onPointerDown = (e: PointerEvent) => {
    // On a row inside this one: its touch. If this one was open, it just closed, and that's all the tap does.
    if (!mine(e)) { if (x) { dead.current = true; setTimeout(() => (dead.current = false), 600); } return; }
    if (closeOpen && closeOpen !== close) { closeOpen(); closeOpen = null; }
    if (e.button !== 0 || (e.target as HTMLElement).closest(".swipe-action")) return;
    g.current = { id: e.pointerId, x: e.clientX, y: e.clientY, from: x, on: false, dx: x, armed: false };
  };
  const onPointerMove = (e: PointerEvent) => {
    const s = g.current;
    if (!s || s.id !== e.pointerId) return;
    const mx = e.clientX - s.x, my = e.clientY - s.y;
    if (!s.on) {
      if (Math.abs(my) > 8 && Math.abs(my) > Math.abs(mx)) { g.current = null; return; } // the page scrolls
      if (Math.abs(mx) < 8) return;
      s.on = true;
      setDragging(true);
      row.current?.setPointerCapture(e.pointerId);
    }
    s.dx = edit ? s.from + mx : Math.min(0, s.from + mx); // no action on that side: the lid stays put
    const far = Math.abs(s.dx) > (row.current?.offsetWidth ?? 350) * FAR;
    if (far !== s.armed) { s.armed = far; setArmed(far); haptic(far ? "thud" : "tick"); }
    setX(s.dx);
  };
  const end = (e: PointerEvent, cancelled = false) => {
    const s = g.current;
    g.current = null;
    if (!s?.on || s.id !== e.pointerId) return;
    dead.current = true; // the finger lifting isn't a tap on the row
    setTimeout(() => (dead.current = false), 0);
    setDragging(false);
    if (cancelled) return open(0);
    if (s.armed) return s.dx > 0 ? doEdit() : void doRemove();
    // Past half of the first stop it opens; from open, the same distance back closes it.
    const side = Math.sign(s.dx);
    open(Math.abs(s.dx) > OPEN / 2 && (!s.from || side === Math.sign(s.from)) ? side * OPEN : 0);
  };
  const onClickCapture = (e: MouseEvent) => {
    if (dead.current) { e.preventDefault(); e.stopPropagation(); return; }
    // Open: a tap on the row closes it, instead of following its link.
    if (x && !(e.target as HTMLElement).closest(".swipe-action")) { e.preventDefault(); e.stopPropagation(); open(0); }
  };
  // Tabbing to an action uncovers it.
  const onFocus = (e: FocusEvent) => { const el = e.target as HTMLElement; if (mine(e) && el.matches(".swipe-action:focus-visible")) open(el.matches(".swipe-action--edit") ? OPEN : -OPEN); };
  const onBlur = (e: FocusEvent) => { if (mine(e) && (e.target as HTMLElement).matches(".swipe-action") && Math.abs(x) === OPEN) open(0); };

  return (
    <Tag ref={row as any} className="swipe-row" data-dragging={dragging || undefined} data-armed={armed || undefined} data-side={x > 0 ? "edit" : x < 0 ? "remove" : undefined} style={{ "--x": `${x}px` } as React.CSSProperties}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={end} onPointerCancel={(e) => end(e, true)}
      onClickCapture={onClickCapture} onDragStart={(e) => e.preventDefault()} onFocus={onFocus} onBlur={onBlur}>
      {edit ? <button type="button" className="swipe-action swipe-action--edit" aria-label={edit.name} onClick={() => { haptic(); doEdit(); }}>
        <span><Icon name={edit.icon} size={16} />{edit.label}</span>
      </button> : null}
      <div className="swipe-front">{children}</div>
      <button type="button" className="swipe-action swipe-action--remove" aria-label={remove.name} onClick={() => { haptic(); void doRemove(); }}>
        <span><Icon name={remove.icon} size={16} />{remove.label}</span>
      </button>
    </Tag>
  );
}
