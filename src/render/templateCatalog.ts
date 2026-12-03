import type { PartType } from '../domain/schemas';
import { bezelTemplates, crownTemplates } from './templates/bezel';
import { caseTemplates } from './templates/case';
import { dialTemplates } from './templates/dial';
import { DIAL_MARKS, DIAL_TEXT_MAX } from './templates/dialPrint';
import { handsTemplates } from './templates/hands';
import { strapDrawers } from './templates/strap';

/**
 * What each drawing template offers the part editor: its name and the settings it reads.
 * The registries above stay the source of truth for what can be drawn; this adds the
 * labels and defaults a form needs. A test keeps the two in step.
 */
export type ParamSpec =
  | { key: string; label: string; kind: 'color'; fallback: string; nullable?: boolean; hint?: string }
  | { key: string; label: string; kind: 'choice'; choices: readonly string[]; fallback: string }
  | { key: string; label: string; kind: 'lines'; hint?: string }
  | { key: string; label: string; kind: 'text'; maxLength: number; hint?: string };

export interface TemplateInfo {
  id: string;
  label: string;
  params: readonly ParamSpec[];
}

const color = (key: string, label: string, fallback: string, extra: { nullable?: boolean; hint?: string } = {}): ParamSpec => ({
  key,
  label,
  kind: 'color',
  fallback,
  ...extra,
});

const METAL_FINISH: ParamSpec = { key: 'finish', label: 'Finish', kind: 'choice', choices: ['brushed', 'polished', 'matte'], fallback: 'brushed' };
const INSERT_FINISH: ParamSpec = { key: 'finish', label: 'Material', kind: 'choice', choices: ['aluminium', 'ceramic'], fallback: 'aluminium' };

const metal = (fallback: string): ParamSpec[] => [color('metal', 'Metal', fallback)];

const FABRIC_STRAPS = new Set(['strap/nato', 'strap/rubber', 'strap/leather', 'strap/tropic', 'strap/waffle']);

/** The plainer insert scales all take a base colour and an ink. */
const SCALE_PARAMS: ParamSpec[] = [color('primary', 'Insert colour', '#141518'), color('secondary', 'Markings', '#e6e7e9'), INSERT_FINISH];

const DIAL_PARAMS: ParamSpec[] = [
  color('color', 'Dial colour', '#141518'),
  { key: 'finish', label: 'Finish', kind: 'choice', choices: ['matte', 'gloss', 'sunburst', 'tapisserie', 'fume'], fallback: 'matte' },
  {
    key: 'markers',
    label: 'Markers',
    kind: 'choice',
    choices: ['dots-bars', 'mercedes-classic', 'batons', 'roman', 'arabic', 'explorer', 'california', 'sector', 'pilot', 'plain'],
    fallback: 'dots-bars',
  },
  color('lume', 'Lume', '#e8f0d8', { nullable: true }),
  color('metal', 'Marker metal', '#dcdde0'),
  color('ink', 'Text & marker ink', '#f2f2ef', { hint: 'Leave blank to pick automatically from the dial colour.' }),
  color('dateWheel', 'Date wheel', '#f4f3ef'),
  {
    key: 'textTop',
    label: 'Text under 12',
    kind: 'text',
    maxLength: DIAL_TEXT_MAX,
    hint: 'Generic wording only, such as AUTOMATIC. No brand names or trademarks. Moved or left out if a window is in the way.',
  },
  { key: 'textBottom', label: 'Text above 6', kind: 'text', maxLength: DIAL_TEXT_MAX, hint: 'For example 200M. Left out if the open-heart aperture is in the way.' },
  { key: 'mark', label: 'Applied mark at 12', kind: 'choice', choices: DIAL_MARKS, fallback: 'none' },
  color('textColor', 'Text colour', '#f2f2ef', { hint: 'Leave blank to use the marker ink.' }),
];

const GUARDS: ParamSpec = { key: 'guards', label: 'Crown guards', kind: 'choice', choices: ['yes', 'no'], fallback: 'yes' };
const BEVEL: ParamSpec = { key: 'bevel', label: 'Polished bevel', kind: 'choice', choices: ['none', 'narrow', 'wide'], fallback: 'narrow' };
const DRILLED: ParamSpec = { key: 'drilled', label: 'Drilled lugs', kind: 'choice', choices: ['no', 'yes'], fallback: 'no' };

/** Every case takes a bevel; lugged ones can also be drilled. The finish decides how the surface and bevel are drawn. */
const CASE_EXTRA_PARAMS: Record<string, ParamSpec[]> = {
  'case/diver': [GUARDS, BEVEL, DRILLED],
  'case/sub': [GUARDS, BEVEL, DRILLED],
  'case/fluted': [{ key: 'bezel', label: 'Built-in bezel', kind: 'choice', choices: ['none', 'smooth', 'fluted'], fallback: 'none' }, BEVEL, DRILLED],
  'case/cushion': [BEVEL],
  'case/angular': [GUARDS, BEVEL],
  'case/tuna': [
    { key: 'shroud', label: 'Shroud', kind: 'choice', choices: ['metal', 'black'], fallback: 'metal' },
    { key: 'screws', label: 'Shroud screws', kind: 'choice', choices: ['yes', 'no'], fallback: 'yes' },
    BEVEL,
  ],
  'case/porthole': [{ key: 'ears', label: 'Side ears', kind: 'choice', choices: ['yes', 'no'], fallback: 'yes' }, BEVEL],
  'case/octagon': [BEVEL],
  'case/field': [{ key: 'bezel', label: 'Built-in bezel', kind: 'choice', choices: ['flat', 'none'], fallback: 'flat' }, BEVEL, DRILLED],
};

const HAND_PARAMS: ParamSpec[] = [
  color('metal', 'Metal', '#e6e7e9'),
  color('lume', 'Lume', '#e8f0d8', { nullable: true }),
  color('accent', 'Accent', '#e6e7e9', { hint: 'Seconds hand or GMT tip.' }),
];

const label = (id: string) =>
  id
    .split('/')[1]!
    .replace(/-/g, ' ')
    .replace(/^./, (c) => c.toUpperCase());

const info = (id: string, params: readonly ParamSpec[]): TemplateInfo => ({ id, label: label(id), params });

/** Templates offered per part type, in the order they appear in the editor. */
export const TEMPLATE_CATALOG: Record<PartType, readonly TemplateInfo[]> = {
  // Movements sit under the dial and are never drawn; the name is kept so a part can say what it is.
  movement: ['movement/nh', 'movement/miyota', 'movement/eta', 'movement/vh'].map((id) => info(id, [])),
  case: Object.keys(caseTemplates).map((id) => info(id, [...metal('#c9ccd1'), METAL_FINISH, ...(CASE_EXTRA_PARAMS[id] ?? [])])),
  dial: Object.keys(dialTemplates).map((id) => info(id, DIAL_PARAMS)),
  hands: Object.keys(handsTemplates).map((id) => info(id, HAND_PARAMS)),
  chapterRing: [
    info('chapterRing/minutes', [color('color', 'Ring colour', '#c9ccd1'), color('marks', 'Markings', '#141518')]),
    info('chapterRing/plain', [color('color', 'Ring colour', '#d4d7db')]),
  ],
  bezel: Object.keys(bezelTemplates).map((id) => info(id, metal(id === 'bezel/fluted' ? '#e1e3e6' : id === 'bezel/smooth' ? '#d4d7db' : '#c9ccd1'))),
  bezelInsert: [
    info('bezelInsert/dive', [
      color('primary', 'Insert colour', '#141518'),
      color('secondary', 'Markings', '#e6e7e9'),
      color('lume', 'Pip lume', '#e8f0d8', { nullable: true }),
      INSERT_FINISH,
    ]),
    info('bezelInsert/gmt', [
      color('primary', 'Day half', '#b3262b'),
      color('secondary', 'Night half', '#1d3a78'),
      color('accent', 'Numerals', '#e6e7e9'),
      INSERT_FINISH,
    ]),
    info('bezelInsert/tachymeter', SCALE_PARAMS),
    info('bezelInsert/countdown', [...SCALE_PARAMS, color('lume', 'Pip lume', '#e8f0d8', { nullable: true })]),
    info('bezelInsert/compass', SCALE_PARAMS),
    info('bezelInsert/plain', [color('primary', 'Insert colour', '#c9ccd1'), INSERT_FINISH]),
  ],
  crystal: [info('crystal/flat', []), info('crystal/dome', [])],
  crown: Object.keys(crownTemplates).map((id) => info(id, metal(id === 'crown/fluted' ? '#e1e3e6' : '#c9ccd1'))),
  // Bracelets take a metal; anything woven, moulded or stitched takes a strap colour.
  strap: Object.keys(strapDrawers).map((id) =>
    info(id, FABRIC_STRAPS.has(id) ? [color('primary', 'Strap colour', '#1b1c1e')] : metal('#c9ccd1')),
  ),
};

/** Part types the renderer draws from a template registry (movement and crystal are drawn from their measurements). */
export const templatesFor = (type: PartType): readonly TemplateInfo[] => TEMPLATE_CATALOG[type];

export const templateInfo = (type: PartType, id: string): TemplateInfo | undefined =>
  TEMPLATE_CATALOG[type].find((t) => t.id === id);
