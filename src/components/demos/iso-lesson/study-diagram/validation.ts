// Build-time only. The schemas used by editors also validate inputs before indexing.
import Ajv, { type ValidateFunction } from 'ajv';
import diagram from '../../../../../schemas/diagram.schema.json' with { type: 'json' };
import lesson from '../../../../../schemas/lesson.schema.json' with { type: 'json' };
import isoflow from '../../../../../schemas/isoflow-study.schema.json' with { type: 'json' };
import type { Model } from 'isoflow/dist/standaloneExports.js';
import type { Diagram } from './diagram';
import type { Lesson } from './lesson';

const ajv = new Ajv({ ownProperties: true, strictNumbers: true });
ajv.addSchema(diagram, 'diagram.schema.json');
export const diagramSchema = ajv.getSchema<Diagram>('diagram.schema.json')!;
export const lessonSchema = ajv.compile<Lesson>(lesson);
export const modelSchema = ajv.compile<Model>(isoflow);

export function checked<T>(validate: ValidateFunction<T>, input: unknown): T {
  if (validate(input)) return input;
  const issue = validate.errors![0];
  let value = input;
  const path = issue.instancePath.split('/').slice(1).map(key => {
    key = key.replaceAll('~1', '/').replaceAll('~0', '~');
    const array = Array.isArray(value);
    value = (value as Record<string, unknown>)[key];
    return array && value && typeof value === 'object' && 'id' in value ? `[${key}:${value.id}]` : key;
  });
  const detail = issue.params.additionalProperty ?? (typeof value === 'object' ? '' : value);
  throw new Error(`${path.join('.')} ${issue.message} ${detail ?? ''}`.trim());
}

export function inScene<T>(source: string, action: () => T): T {
  try {
    return action();
  } catch (cause) {
    throw new Error(`${source}: ${cause instanceof Error ? cause.message : cause}`, { cause });
  }
}
