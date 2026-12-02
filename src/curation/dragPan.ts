import { useEffect, type RefObject } from 'react';

/**
 * Click and drag a scrolling picture to look at another part of it. A drag of a few pixels or more pans and swallows the
 * click that ends it, so a box under the pointer is not selected by mistake; a plain click still works.
 */
export function useDragPan (ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const el = ref.current;
    if (el == null) return;
    let start: { x: number; y: number; left: number; top: number; id: number } | null = null;
    let moved = false;
    const down = (e: PointerEvent) => {
      if (e.button !== 0 || e.pointerType === 'touch') return; // a finger already scrolls
      start = { x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop, id: e.pointerId };
      moved = false;
    };
    const move = (e: PointerEvent) => {
      if (start == null || e.pointerId !== start.id) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (!moved && Math.abs(dx) + Math.abs(dy) < 5) return;
      if (!moved) { moved = true; el.style.cursor = 'grabbing'; try { el.setPointerCapture(e.pointerId); } catch { /* gone */ } }
      el.scrollLeft = start.left - dx;
      el.scrollTop = start.top - dy;
      e.preventDefault();
    };
    const up = () => { start = null; el.style.cursor = ''; };
    const nativeDrag = (e: DragEvent) => e.preventDefault(); // the browser's own image drag would take the pointer
    const click = (e: MouseEvent) => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('click', click, true);
    el.addEventListener('dragstart', nativeDrag);
    return () => {
      el.removeEventListener('dragstart', nativeDrag);
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.removeEventListener('click', click, true);
    };
  }, [ref]);
}
