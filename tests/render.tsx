import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';

/** Draws into a fresh container; `unmount` removes it. */
export function render (ui: ReactNode): { container: HTMLElement; rerender: (ui: ReactNode) => void; unmount: () => void } {
  const container = document.createElement('div');
  document.body.appendChild(container);
  let root: Root;
  act(() => { root = createRoot(container); root.render(ui); });
  return {
    container,
    rerender: (next) => act(() => root.render(next)),
    unmount: () => { act(() => root.unmount()); container.remove(); }
  };
}

export const click = (el: Element | null) => act(() => { (el as HTMLElement).click(); });
export const byLabel = (root: ParentNode, label: string) => root.querySelector(`[aria-label="${label}"]`);
