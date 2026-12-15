import { checked, lessonSchema } from './validation.ts';
import type { IsoLayout } from './isoflow';

interface LessonEvent {
  id?: string;
  type: string;
  target?: string;
  link?: string;
  direction?: string;
  label?: string;
  arrival?: string;
  speech?: string;
  questions?: Record<string, string>;
  knowledge?: Record<string, string>;
}

export interface Lesson {
  minimap?: import('./minimap').MinimapOptions;
  title: string;
  view: string;
  initialStep?: string;
  showAllNodes?: boolean;
  perspectives?: Record<string, string>;
  steps: { id: string; title: string; summary?: string; addressExamples?: { label: string; url: string }[]; presentation?: 'static'; events: LessonEvent[] }[];
}

export function compileLesson(lesson: Lesson, layout: IsoLayout) {
  checked(lessonSchema, lesson);
  const nodes = new Map(layout.nodes.map(node => [node.id, node.name]));
  const revealed = new Set(lesson.steps.flatMap(step => step.events.filter(e => e.type === 'reveal').map(e => e.target)));
  const visible = new Set([...nodes.keys()].filter(id => lesson.showAllNodes || !revealed.has(id)));
  const ids = new Set<string>();
  function reserve(id: string, path: string) {
    if (ids.has(id)) throw new Error(`${path}: duplicate step/event ID ${id}`);
    ids.add(id);
  }
  const lessonSteps = lesson.steps.map(step => {
    reserve(step.id, 'steps');
    const phases = step.events.map((event, i) => {
      // The first phase uses the step's hash. Its optional event ID still occupies the shared namespace.
      const id = event.id ?? step.id + '-' + (i + 1);
      if (i || event.id) reserve(id, `steps.${step.id}.events[${i}]`);
      return i === 0 ? step.id : id;
    });
    const isStatic = step.presentation === 'static';
    if (isStatic && step.events.some(event => event.type !== 'focus' && event.type !== 'reveal')) {
      throw new Error(step.id + ': static steps require focus or reveal events');
    }
    return {
      id: step.id, title: step.title, summary: step.summary, addressExamples: step.addressExamples, phases,
      staticTargets: isStatic ? step.events.map(event => event.target!) : undefined,
      staticQuestions: isStatic && step.events.some(event => event.questions)
        ? Object.assign({}, ...step.events.map(event => event.questions)) : undefined
    };
  });
  const initialStep = lesson.initialStep ?? lessonSteps[0].id;
  if (!lessonSteps.some(step => step.id === initialStep)) throw new Error('Unknown initial step: ' + initialStep);

  let knowledge = { ...lesson.perspectives };
  const perspectiveNames = Object.fromEntries(Object.keys(knowledge).map(id => {
    if (!nodes.has(id)) throw new Error('Unknown perspective: ' + id);
    return [id, nodes.get(id)!];
  }));
  const steps = lesson.steps.flatMap((step, index) => step.events.map((event, i) => {
    const id = lessonSteps[index].phases[i];
    const direction = event.direction ?? 'forward';
    const priorKnowledge = knowledge;
    for (const actor of [...Object.keys(event.knowledge ?? {}), ...Object.keys(event.questions ?? {})]) {
      if (!Object.hasOwn(perspectiveNames, actor)) throw new Error(id + ': unknown perspective ' + actor);
    }
    knowledge = { ...priorKnowledge, ...event.knowledge };
    const base = { speech: event.speech, questions: event.questions, before: priorKnowledge, after: knowledge, id, title: step.title, ordinal: index + 1, direction, value: event.label ?? '',
      arrival: event.arrival ?? '', type: event.type, target: event.target, link: '', from: '', to: '',
      sender: '', receiver: '', color: '', arrowTransform: '', visible: [...visible] };
    if (event.type === 'focus' || event.type === 'reveal') {
      if (!event.target || !nodes.has(event.target)) throw new Error(id + ': unknown target ' + event.target);
      if (event.type === 'reveal') visible.add(event.target);
      if (!visible.has(event.target)) throw new Error(id + ': hidden target ' + event.target);
      return { ...base, from: nodes.get(event.target)!, visible: [...visible] };
    }
    if (event.type !== 'transfer') throw new Error(id + ': unknown event ' + event.type);
    const route = layout.routes.find(route => route.id === event.link);
    if (!route) throw new Error(id + ': unknown connector ' + event.link);
    const reverse = direction === 'reverse';
    const [sender, receiver] = reverse ? [route.to, route.from] : [route.from, route.to];
    if (!visible.has(sender) || !visible.has(receiver)) throw new Error(id + ': hidden connector endpoint');
    const points = reverse ? [...route.points].reverse() : route.points;
    const end = points.at(-1)!;
    const before = points.findLast(p => p.x !== end.x || p.y !== end.y);
    let arrowTransform = '';
    if (before) {
      const dx = end.x - before.x, dy = end.y - before.y;
      const offset = Math.min(.85, 70 / Math.hypot(dx, dy));
      arrowTransform = `translate(${end.x - dx * offset} ${end.y - dy * offset}) rotate(${Math.atan2(dy, dx) * 180 / Math.PI})`;
    }
    return { ...base, link: route.id, sender, receiver, from: nodes.get(sender)!, to: nodes.get(receiver)!,
      arrowTransform, color: route.color };
  }));
  return { steps, lessonSteps, initialStep, perspectiveNames };
}
