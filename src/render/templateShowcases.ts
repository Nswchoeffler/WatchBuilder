import type { Part, Visual } from '../domain/schemas';

/**
 * Drawing templates no core part uses yet (no real product with published measurements has been found), so no
 * sample build would draw them. Each showcase renders an existing sample build with one part's drawing swapped,
 * so `npm run previews` and the golden check still cover the template. When a core part starts using one of these
 * templates, give it a sample build and drop its showcase.
 */
export interface TemplateShowcase {
  /** File stem for previews and goldens. */
  id: string;
  /** The sample build drawn (from `SAMPLE_BUILDS`). */
  sample: string;
  /** The slot whose part gets the drawing below. */
  slot: Part['type'];
  visual: Visual;
  /**
   * Sizes changed so the drawing reads as its style (a shroud needs a case wider than its bezel). For the
   * picture only: they never enter the catalog or a fit check.
   */
  resize?: Record<string, number>;
}

export const TEMPLATE_SHOWCASES: readonly TemplateShowcase[] = [
  {
    id: 'template-case-tuna',
    sample: 'diver-classic',
    slot: 'case',
    visual: { kind: 'template', template: 'case/tuna', params: { finish: 'brushed', metal: '#c9ccd1', shroud: 'black', screws: 'yes' } },
    resize: { diameter: 47, lugToLug: 48 },
  },
  {
    id: 'template-case-porthole',
    sample: 'octagon-tapisserie',
    slot: 'case',
    visual: { kind: 'template', template: 'case/porthole', params: { finish: 'brushed', metal: '#c9ccd1', ears: 'yes' } },
  },
];
