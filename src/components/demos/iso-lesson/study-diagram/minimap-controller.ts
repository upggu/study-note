import { visibleRegion, minimapScroll } from './minimap';
import type { Viewport } from './viewport';

export function connectMinimap(host: HTMLElement, viewport: Viewport, signal: AbortSignal) {
  const panel = host.querySelector<HTMLElement>('.minimap')!;
  const { mode, corner } = panel.dataset;
  if (mode === 'hidden') return;
  signal.addEventListener('abort', () => { panel.hidden = true; });
  const toggle = panel.querySelector('button')!;
  const preview = panel.querySelector<HTMLElement>('.preview')!;
  const thumbnail = preview.querySelector('svg')!;
  const frame = preview.querySelector<HTMLElement>('.viewport')!;
  const { svg, canvas, scrollWindow } = viewport;
  let grab: { id: number; top: number; x: number; y: number } | undefined;

  function update() {
    const bounds = svg.getBoundingClientRect();
    const screen = viewport.screen();
    if (!bounds.width || !bounds.height) { panel.hidden = true; return; }
    const area = visibleRegion(bounds, screen);
    const clipped = area.width < .999 || area.height < .999;
    panel.hidden = !grab && (!area.width || !area.height ||
      (mode === 'auto' && !clipped && !svg.querySelector('[aria-expanded="true"]')));
    if (panel.hidden) return;
    if (!grab) panel.toggleAttribute('data-docked', area.height >= .999 && !canvas.style.height && host.matches('layered-diagram'));
    panel.style.setProperty('--limit', Math.max(54, Math.min(canvas.clientHeight, screen.height) - 68) + 'px');
    if (!preview.hidden) {
      const box = svg.viewBox.baseVal;
      const value = [box.x, box.y, box.width, box.height].join(' ');
      const changed = thumbnail.getAttribute('viewBox') !== value;
      if (changed) thumbnail.setAttribute('viewBox', value);
      preview.style.setProperty('--ratio', String(box.width / box.height));
      Object.assign(frame.style, {
        left: area.left * 100 + '%', top: area.top * 100 + '%',
        width: area.width * 100 + '%', height: area.height * 100 + '%'
      });
      if (changed && getComputedStyle(panel).position === 'static' &&
          panel.getBoundingClientRect().bottom - bounds.top + 12 <= screen.height) {
        panel.scrollIntoView({ block: 'nearest' });
      }
      const horizontal = area.width < area.height;
      const progress = horizontal ? area.left / Math.max(.001, 1 - area.width) : area.top / Math.max(.001, 1 - area.height);
      preview.setAttribute('aria-orientation', horizontal ? 'horizontal' : 'vertical');
      preview.setAttribute('aria-valuenow', String(Math.round(progress * 100)));
      preview.setAttribute('aria-valuetext', clipped ? `가로 ${Math.round(area.left*100)}%, 세로 ${Math.round(area.top*100)}%` : '전체 표시');
    }
    const rect = canvas.getBoundingClientRect();
    const top = Math.max(rect.top, screen.top);
    const bottom = Math.min(rect.bottom, screen.top + screen.height);
    const low = bottom - panel.offsetHeight - 8;
    const high = top + 8;
    let y = grab?.top ?? (corner?.startsWith('top') ? high : low);
    // Move away from node labels and controls when there is room at the same edge.
    if (!grab && low > high && getComputedStyle(panel).position === 'absolute') {
      const panelRect = panel.getBoundingClientRect();
      const obstacles = [...svg.querySelectorAll('text, image, [role="button"]')]
        .map(node => node.getBoundingClientRect())
        .filter(r => r.width && r.right > panelRect.left && r.left < panelRect.right);
      const clear = (at: number) => obstacles.every(r => r.bottom < at || r.top > at + panelRect.height);
      const direction = y === low ? -1 : 1;
      for (let at = y; at >= high && at <= low; at += direction * 16) {
        if (clear(at)) { y = at; break; }
      }
    }
    panel.style.top = Math.max(rect.top, y) - host.getBoundingClientRect().top + 'px';
  }

  let pending = 0;
  function schedule() {
    pending ||= requestAnimationFrame(() => { pending = 0; update(); });
  }
  const observer = new ResizeObserver(schedule);
  observer.observe(svg);
  observer.observe(canvas);
  signal.addEventListener('abort', () => { observer.disconnect(); cancelAnimationFrame(pending); });
  canvas.addEventListener('viewportchange', schedule, { signal });
  for (const source of [scrollWindow, scrollWindow.visualViewport, canvas]) {
    source?.addEventListener('scroll', schedule, { signal, passive: true });
    source?.addEventListener('resize', schedule, { signal });
  }
  toggle.addEventListener('click', () => {
    preview.hidden = !preview.hidden;
    toggle.setAttribute('aria-expanded', String(!preview.hidden));
    toggle.setAttribute('aria-label', preview.hidden ? '미니맵 펼치기' : '미니맵 접기');
    update();
  }, { signal });

  function move(event: PointerEvent) {
    if (!grab || event.pointerId !== grab.id) return;
    const distance = minimapScroll(svg.getBoundingClientRect(), viewport.screen(), preview.getBoundingClientRect(),
      { x: event.clientX, y: event.clientY }, grab);
    viewport.move(distance.left, distance.top);
  }

  preview.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary || grab) return;
    const bounds = svg.getBoundingClientRect();
    const screen = viewport.screen();
    const mini = preview.getBoundingClientRect();
    const inside = event.target === frame;
    grab = {
      id: event.pointerId, top: panel.getBoundingClientRect().top,
      x: inside ? (event.clientX - mini.left) / mini.width * bounds.width + bounds.left - screen.left : screen.width / 2,
      y: inside ? (event.clientY - mini.top) / mini.height * bounds.height + bounds.top - screen.top : screen.height / 2
    };
    preview.setPointerCapture(event.pointerId);
    if (!inside) move(event);
  }, { signal });
  preview.addEventListener('pointermove', move, { signal });
  preview.addEventListener('lostpointercapture', event => {
    if (grab?.id === event.pointerId) grab = undefined;
    schedule();
  }, { signal });
  preview.addEventListener('keydown', event => {
    const bounds = svg.getBoundingClientRect();
    const screen = viewport.screen();
    const { width, height } = screen;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-width / 4, 0], ArrowRight: [width / 4, 0],
      ArrowUp: [0, -height / 4], ArrowDown: [0, height / 4],
      PageUp: [0, -height], PageDown: [0, height],
      Home: [-Infinity, -Infinity], End: [Infinity, Infinity]
    };
    if (!Object.hasOwn(moves, event.key)) return;
    event.preventDefault();
    const [x, y] = moves[event.key];
    const delta = minimapScroll(bounds, screen, bounds,
      { x: screen.left + x, y: screen.top + y }, { x: 0, y: 0 });
    viewport.move(delta.left, delta.top);
  }, { signal });
  schedule();
}
