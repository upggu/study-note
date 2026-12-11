// Keep one live scene so the stage, narration, SVG references and animation stay in sync.
export function connectViewer(host: HTMLElement) {
  const dialog = host.querySelector('dialog')!;
  const scene = host.querySelector<HTMLElement>('[data-scene]')!;
  const drawing = scene.querySelector<HTMLElement>('.drawing')!;
  const svg = drawing.querySelector('svg')!;
  const open = drawing.querySelector<HTMLButtonElement>('[data-open]')!;
  const output = dialog.querySelector<HTMLOutputElement>('[data-scale]')!;
  const home = host.querySelector<HTMLElement>('[data-home]')!;
  const expanded = dialog.querySelector('[data-expanded]')!;
  const abort = new AbortController();
  const options = { signal: abort.signal };
  const pointers = new Map<number, { x: number; y: number }>();
  let scale = 1, x = 0, y = 0;

  function render() {
    svg.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
    output.value = Math.round(scale * 100) + '%';
    dialog.querySelector<HTMLButtonElement>('[data-zoom="out"]')!.disabled = scale <= 1;
    dialog.querySelector<HTMLButtonElement>('[data-zoom="in"]')!.disabled = scale >= 5;
  }

  function fit() {
    scale = 1;
    x = y = 0;
    render();
  }

  function center() {
    const rect = drawing.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }

  // Keep the SVG point under the cursor (or pinch midpoint) under the new midpoint.
  function zoom(factor: number, from = center(), to = from) {
    const origin = center();
    const next = Math.min(5, Math.max(1, scale * factor));
    x = to.x - origin.x - (from.x - origin.x - x) * next / scale;
    y = to.y - origin.y - (from.y - origin.y - y) * next / scale;
    scale = next;
    render();
  }

  function gesture() {
    const [a, b = a] = pointers.values();
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(b.x - a.x, b.y - a.y) };
  }

  open.addEventListener('click', () => {
    home.style.minHeight = home.offsetHeight + 'px';
    expanded.append(scene);
    drawing.tabIndex = 0;
    dialog.showModal();
    fit();
    dialog.querySelector<HTMLButtonElement>('[data-close]')!.focus();
  }, options);

  function restore() {
    pointers.clear();
    home.append(scene);
    home.style.removeProperty('min-height');
    svg.style.removeProperty('transform');
    drawing.removeAttribute('tabindex');
    if (host.isConnected) open.focus({ preventScroll: true });
  }

  dialog.addEventListener('close', restore, options);
  dialog.querySelector('[data-close]')!.addEventListener('click', () => dialog.close(), options);
  dialog.querySelector('[data-fit]')!.addEventListener('click', fit, options);
  for (const button of dialog.querySelectorAll<HTMLButtonElement>('[data-zoom]')) {
    button.addEventListener('click', () => zoom(button.dataset.zoom === 'in' ? 1.25 : .8), options);
  }
  drawing.addEventListener('wheel', event => {
    if (!dialog.open) return;
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? drawing.clientHeight : 1;
    zoom(Math.exp(-event.deltaY * unit * .002), { x: event.clientX, y: event.clientY });
  }, { ...options, passive: false });

  drawing.addEventListener('pointerdown', event => {
    if (!dialog.open || event.button !== 0 || pointers.size >= 2) return;
    drawing.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  }, options);
  drawing.addEventListener('pointermove', event => {
    if (!pointers.has(event.pointerId)) return;
    const before = gesture();
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const after = gesture();
    zoom(before.distance && after.distance ? after.distance / before.distance : 1, before, after);
  }, options);
  const release = (event: PointerEvent) => { pointers.delete(event.pointerId); };
  drawing.addEventListener('lostpointercapture', release, options);
  drawing.addEventListener('pointerup', release, options);
  drawing.addEventListener('pointercancel', release, options);
  drawing.addEventListener('keydown', event => {
    if (!dialog.open) return;
    switch (event.key) {
      case 'ArrowLeft': x += 40; break;
      case 'ArrowRight': x -= 40; break;
      case 'ArrowUp': y += 40; break;
      case 'ArrowDown': y -= 40; break;
      default: return;
    }
    event.preventDefault();
    render();
  }, options);

  return () => {
    abort.abort();
    if (dialog.open) {
      dialog.close();
      restore();
    }
  };
}

// Change the camera, leaving route lengths and animation coordinates in scene units.
export function connectInlineMap(host: HTMLElement) {
  const map = host.querySelector<HTMLElement>('[data-map]')!;
  const svg = map.querySelector('svg')!;
  const toggle = host.querySelector<HTMLButtonElement>('[data-map-zoom]')!;
  const { x, y, width, height } = svg.viewBox.baseVal;
  const events = new AbortController();
  const options = { signal: events.signal };
  let zoomed = false;
  let drag: { id: number; x: number; y: number } | undefined;

  function place(left: number, top: number) {
    const w = zoomed ? width / 2 : width;
    const h = zoomed ? height / 2 : height;
    const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
    svg.setAttribute('viewBox', [clamp(left, x, x + width - w), clamp(top, y, y + height - h), w, h].join(' '));
  }

  function switchZoom(fx = .5, fy = .5) {
    zoomed = !zoomed;
    drag = undefined;
    place(x + fx * width / 2, y + fy * height / 2);
    map.toggleAttribute('data-zoomed', zoomed);
    toggle.textContent = zoomed ? '전체 보기' : '확대';
    toggle.setAttribute('aria-pressed', String(zoomed));
  }

  map.tabIndex = 0;
  toggle.addEventListener('click', () => switchZoom(), options);
  map.addEventListener('dblclick', event => {
    const rect = svg.getBoundingClientRect();
    switchZoom((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
  }, options);
  map.addEventListener('pointerdown', event => {
    if (!zoomed || drag || event.button !== 0) return;
    map.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
  }, options);
  map.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId || !drag) return;
    const view = svg.viewBox.baseVal;
    const rect = svg.getBoundingClientRect();
    place(view.x - (event.clientX - drag.x) * view.width / rect.width,
      view.y - (event.clientY - drag.y) * view.height / rect.height);
    drag.x = event.clientX;
    drag.y = event.clientY;
  }, options);
  const release = (event: PointerEvent) => { if (drag?.id === event.pointerId) drag = undefined; };
  map.addEventListener('lostpointercapture', release, options);
  map.addEventListener('pointerup', release, options);
  map.addEventListener('pointercancel', release, options);
  map.addEventListener('keydown', event => {
    if (!zoomed) return;
    const view = svg.viewBox.baseVal;
    switch (event.key) {
      case 'ArrowLeft': place(view.x - view.width / 10, view.y); break;
      case 'ArrowRight': place(view.x + view.width / 10, view.y); break;
      case 'ArrowUp': place(view.x, view.y - view.height / 10); break;
      case 'ArrowDown': place(view.x, view.y + view.height / 10); break;
      case 'Escape': switchZoom(); break;
      default: return;
    }
    event.preventDefault();
  }, options);
  return () => {
    events.abort();
    if (zoomed) switchZoom();
    map.removeAttribute('tabindex');
  };
}
