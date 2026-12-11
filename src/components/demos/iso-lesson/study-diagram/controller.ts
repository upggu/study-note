import { PlaybackTime } from './playback-time';
import { connectInlineMap, connectViewer } from './viewer';

export class StudyDiagramElement extends HTMLElement {
  private panels: HTMLElement[] = [];
  private index = -1;
  private frame = 0;
  private arrivals: Animation[] = [];
  private motion = matchMedia('(prefers-reduced-motion: reduce)');

  private time = new PlaybackTime();
  private state: 'playing' | 'paused' | 'arrived' = 'arrived';
  private tick?: FrameRequestCallback;
  private toggle: HTMLButtonElement | null = null;
  private detachViewer?: () => void;

  connectedCallback() {
    this.toggle = this.querySelector('[data-action="toggle"]');
    this.detachViewer = this.querySelector('dialog') ? connectViewer(this) : connectInlineMap(this);
    this.panels = Array.from(this.querySelectorAll<HTMLElement>('[data-step]'));
    this.querySelectorAll<HTMLElement>('[data-controls]').forEach(control => control.hidden = false);
    this.addEventListener('click', this.onClick);
    window.addEventListener('hashchange', this.onHash);
    this.motion.addEventListener('change', this.onMotion);
    const linked = this.hashIndex();
    this.select(linked >= 0 ? linked : this.panels.findIndex(p => p.dataset.step === this.dataset.initial));
  }

  disconnectedCallback() {
    this.detachViewer?.();
    this.stop();
    this.removeEventListener('click', this.onClick);
    window.removeEventListener('hashchange', this.onHash);
    this.motion.removeEventListener('change', this.onMotion);
  }

  private hashIndex() {
    const panel = this.panels.find(p => new URL('#' + p.id, location.href).hash === location.hash);
    return panel ? this.panels.findIndex(p => p.dataset.step === (panel.dataset.group ?? panel.dataset.step)) : -1;
  }

  private onHash = () => {
    const target = this.hashIndex();
    if (target >= 0) this.select(target);
  };

  private onMotion = () => {
    if (this.motion.matches) {
      const group = this.panels[this.index].dataset.group;
      if (group) this.select(this.panels.findLastIndex(p => p.dataset.group === group));
      else this.finish();
    }
    this.updateControls();
  };

  private onClick = (event: MouseEvent) => {
    const control = (event.target as Element).closest<HTMLElement>('[data-select], [data-action]');
    if (!control || control.closest('study-diagram') !== this) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (control.dataset.action === 'toggle' && this.state !== 'arrived') {
      const now = performance.now();
      if (this.state === 'playing') {
        cancelAnimationFrame(this.frame);
        this.time.pause(now);
        this.arrivals.forEach(animation => animation.pause());
        this.state = 'paused';
      } else {
        this.time.resume(now);
        this.arrivals.forEach(animation => animation.play());
        this.state = 'playing';
        this.frame = requestAnimationFrame(this.tick!);
      }
      this.updateControls();
      return;
    }
    const group = this.panels[this.index].dataset.group;
    let target = group ? this.panels.findIndex(p => p.dataset.step === group) : this.index;
    if (control.dataset.select) target = this.panels.findIndex(p => p.dataset.step === control.dataset.select);
    if (control.dataset.action === 'prev') target--;
    if (control.dataset.action === 'next') target++;
    if (target < 0 || target >= this.panels.length) return;
    this.select(target);
    history.replaceState(history.state, '', '#' + this.panels[target].id);
  };

  private stop() {
    cancelAnimationFrame(this.frame);
    this.arrivals.forEach(animation => animation.cancel());
    this.arrivals = [];
    this.querySelectorAll('circle[visibility], [data-packet]').forEach(packet => packet.setAttribute('visibility', 'hidden'));
  }

  private updateControls() {
    if (!this.toggle) return;
    this.toggle.textContent = this.state === 'playing' ? '일시정지' : '재생';
    const isStatic = !!this.panels[this.index]?.dataset.staticTargets;
    this.toggle.hidden = isStatic;
    this.querySelector<HTMLButtonElement>('[data-action="replay"]')!.hidden = isStatic;
    this.toggle.disabled = this.motion.matches;
    this.querySelector<HTMLButtonElement>('[data-action="replay"]')!.disabled = this.motion.matches;
  }

  private showKnowledge(snapshot?: string) {
    if (!snapshot) return;
    const values: Record<string, string> = JSON.parse(snapshot);
    this.querySelectorAll<HTMLElement>('[data-knowledge]').forEach(row => {
      row.textContent = values[row.dataset.knowledge!];
    });
  }

  private showArrival() {
    const panel = this.panels[this.index];
    this.showKnowledge(panel.dataset.after);
    panel.querySelector('[data-arrival]')?.removeAttribute('aria-hidden');
    const route = this.querySelector<SVGGElement>('[data-route="' + CSS.escape(panel.dataset.step!) + '"]')!;
    route.querySelector('[data-trail]')?.setAttribute('stroke-dashoffset', '0');
    route.querySelector('polygon')?.setAttribute('visibility', 'visible');
    if (route.dataset.receiver) {
      this.querySelector('[data-node="' + CSS.escape(route.dataset.receiver) + '"] [data-receipt]')?.setAttribute('visibility', 'visible');
    }
  }

  private finish() {
    this.stop();
    this.state = 'arrived';
    this.tick = undefined;
    this.showArrival();
    this.updateControls();
  }

  private select(index: number) {
    this.stop();
    const group = this.panels[index].dataset.group;
    const staticTargets: string[] | undefined = JSON.parse(this.panels[index].dataset.staticTargets ?? 'null');
    if (group && (this.motion.matches || staticTargets)) index = this.panels.findLastIndex(p => p.dataset.group === group);
    const panel = this.panels[index];
    this.querySelectorAll<HTMLElement>('[data-summary]').forEach(summary => {
      summary.hidden = summary.dataset.summary !== group;
    });
    const questions: Record<string, string> | undefined = panel.dataset.questions
      ? JSON.parse(panel.dataset.questions) : undefined;
    this.querySelectorAll<HTMLElement>('[data-actor]').forEach(row => {
      const actor = row.dataset.actor!;
      const question = row.querySelector<HTMLElement>('[data-question]')!;
      question.textContent = questions?.[actor] ?? '';
      question.hidden = !question.textContent;
      row.hidden = !!questions && !Object.hasOwn(questions, actor);
    });
    this.showKnowledge(panel.dataset.before);
    const visible = new Set<string>(JSON.parse(panel.dataset.visible!));
    const previous = this.index < 0 ? [] : JSON.parse(this.panels[this.index].dataset.visible!);
    this.index = index;
    this.state = 'playing';
    this.updateControls();
    const position = this.querySelector<HTMLElement>('span[data-position]');
    if (position) position.textContent = panel.dataset.position!;
    panel.querySelector('[data-arrival]')?.setAttribute('aria-hidden', 'true');
    this.querySelectorAll('[data-receipt]').forEach(badge => badge.setAttribute('visibility', 'hidden'));
    const target = this.querySelector<SVGGElement>('[data-route="' + CSS.escape(panel.dataset.step!) + '"]')?.dataset.target;
    const shownPhases = new Set<string>();
    this.panels.forEach((p, i) => {
      const completed = group && p.dataset.group === group && i < index;
      p.toggleAttribute('data-completed', Boolean(completed));
      p.hidden = p !== panel && !completed;
      if (!p.hidden) shownPhases.add(p.dataset.step!);
      const arrival = p.querySelector<HTMLElement>('[data-arrival]');
      if (arrival) arrival.hidden = Boolean(completed);
      const message = p.querySelector<HTMLElement>('[data-message]');
      if (message) message.hidden = Boolean(completed && !this.motion.matches && p.dataset.event && p.dataset.event !== 'transfer');
    });
    this.querySelectorAll<HTMLElement>('[data-select]').forEach(a => {
      if (a.dataset.select === (group ?? panel.dataset.step)) a.setAttribute('aria-current', 'step');
      else a.removeAttribute('aria-current');
    });
    if (!group) {
      this.querySelector<HTMLButtonElement>('[data-action="prev"]')!.disabled = index === 0;
      this.querySelector<HTMLButtonElement>('[data-action="next"]')!.disabled = index === this.panels.length - 1;
    }
    const bubbles = this.querySelectorAll<SVGForeignObjectElement>('[data-speech]');
    const speeches: string[] = [];
    for (const bubble of bubbles) {
      const shown = shownPhases.has(bubble.dataset.speech!);
      bubble.style.display = shown ? 'inline' : 'none';
      if (shown) speeches.push(bubble.textContent!.trim());
    }
    this.querySelector('svg title')!.textContent = (panel.dataset.title ?? panel.querySelector('strong, h2')!.textContent)
      + ' · ' + panel.querySelector('[data-message]')!.textContent + (speeches.length ? ' · ' + speeches.join(' · ') : '');

    this.querySelectorAll<SVGGElement>('[data-node]').forEach(node => {
      const key = node.dataset.node!;
      node.toggleAttribute('data-focused', staticTargets ? staticTargets.includes(key) : target === key);
      node.style.display = visible.has(key) ? 'inline' : 'none';
      const appears = !this.toggle && !previous.includes(key);
      if (visible.has(key) && appears && !this.motion.matches) {
        this.arrivals.push(node.querySelector('[data-icon]')!.animate(
          [{ transform: 'translateY(-9px)', opacity: .5 }, { transform: 'translateY(0)', opacity: 1 }],
          { duration: 180, easing: 'ease-out' },
        ));
      }
    });
    this.querySelectorAll<SVGGElement>('[data-connection]').forEach(connection => {
      connection.toggleAttribute('data-active', connection.dataset.connection === panel.dataset.link);
    });
    this.querySelectorAll<SVGElement>('[data-ends]').forEach(line => {
      const ends: string[] = JSON.parse(line.dataset.ends!);
      line.style.display = ends.every(key => visible.has(key)) ? 'inline' : 'none';
    });
    this.querySelectorAll<SVGGElement>('[data-route]').forEach(route => {
      const active = route.dataset.route === panel.dataset.step;
      route.style.display = active ? 'inline' : 'none';
      if (active) {
        if (this.motion.matches || staticTargets) this.finish();
        else this.play(route);
      }
    });
    if (staticTargets && !this.motion.matches) {
      for (const phase of this.panels) {
        if (phase.dataset.group === group && phase.dataset.event === 'reveal') this.drop(phase.dataset.target!);
      }
    }
  }

  private drop(target: string) {
    const icon = this.querySelector('[data-node="' + CSS.escape(target) + '"] [data-icon]')!;
    this.arrivals.push(icon.animate([
      { transform: 'translateY(-96px)', opacity: .18, easing: 'ease-in' },
      { transform: 'translateY(-80px)', opacity: 1, offset: .22, easing: 'ease-in' },
      { transform: 'translateY(2px) scale(1.06, .94)', offset: .56, easing: 'ease-out' },
      { transform: 'translateY(-11px)', offset: .76, easing: 'ease-in' },
      { transform: 'none', opacity: 1 }
    ], { duration: 820 }));
  }

  private pulse(id: string | undefined, delay = 0) {
    if (!id || this.motion.matches) return;
    const halo = this.querySelector<SVGElement>('[data-node="' + CSS.escape(id) + '"] [data-halo]');
    if (!halo) return;
    this.arrivals.push(halo.animate([
      { opacity: 0, transform: 'scale(.65)' },
      { opacity: .95, offset: .25 },
      { opacity: 0, transform: 'scale(1.48)' }
    ], { duration: 560, delay, easing: 'ease-out' }));
  }

  private play(route: SVGGElement) {
    if (route.dataset.event === 'focus' || route.dataset.event === 'reveal') {
      const target = route.dataset.target!;
      const reveal = route.dataset.event === 'reveal';
      this.pulse(target, reveal ? 460 : 0);
      if (reveal) {
        this.drop(target);
      }
      const duration = reveal ? 1020 : 650;
      this.time.start(performance.now());
      const tick = (now: number) => {
        if (this.time.elapsed(now) < duration) this.frame = requestAnimationFrame(tick);
        else if (this.panels[this.index + 1]?.dataset.group === this.panels[this.index].dataset.group) this.select(this.index + 1);
        else this.finish();
      };
      this.tick = tick;
      this.frame = requestAnimationFrame(tick);
      return;
    }
    const path = route.dataset.path
      ? this.querySelector<SVGPathElement>('#' + CSS.escape(route.dataset.path))!
      : route.querySelector('path')!;
    const packet = route.querySelector('[data-packet], circle')!;
    const length = path.getTotalLength();
    const entrance = this.arrivals.length ? 180 : 0;
    const phase = this.panels[this.index];
    const group = phase.dataset.group;
    const preview = this.toggle && phase.dataset.step === group ? 300 : 0;
    const travel = this.toggle ? 1100 : 650;
    const arrow = route.querySelector('polygon');
    this.pulse(route.dataset.sender);
    const trail = route.querySelector<SVGUseElement>('[data-trail]');
    trail?.setAttribute('stroke-dashoffset', '1');
    arrow?.setAttribute('visibility', entrance ? 'hidden' : 'visible');
    this.time.start(performance.now());
    const continues = group && this.panels[this.index + 1]?.dataset.group === group;
    let waiting = false;
    const tick = (now: number) => {
      const elapsed = this.time.elapsed(now);
      if (elapsed >= entrance) arrow?.setAttribute('visibility', 'visible');
      const progress = (elapsed - entrance - preview) / travel;
      if (progress >= 1) {
        if (continues) {
          // The next phase starts with the state produced by this arrival.
          this.select(this.index + 1);
          return;
        }
        if (!waiting) {
          packet.setAttribute('visibility', 'hidden');
          this.showArrival();
          this.pulse(route.dataset.receiver);
          waiting = true;
        }
        if (elapsed >= entrance + preview + travel + (route.dataset.event ? 560 : 0)) {
          this.finish();
          return;
        }
        this.frame = requestAnimationFrame(tick);
        return;
      }
      if (progress >= 0) {
        trail?.setAttribute('stroke-dashoffset', String((route.dataset.direction === 'reverse' ? -1 : 1) * (1 - progress)));
        const point = path.getPointAtLength((route.dataset.direction === 'reverse' ? 1 - progress : progress) * length);
        packet.setAttribute('transform', `translate(${point.x} ${point.y})`);
        packet.setAttribute('visibility', 'visible');
      }
      this.frame = requestAnimationFrame(tick);
    };
    this.tick = tick;
    this.frame = requestAnimationFrame(tick);
  }
}
