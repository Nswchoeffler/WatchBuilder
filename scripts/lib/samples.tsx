/**
 * Shared rendering for the sample builds: used by `npm run previews` (visual review) and the golden-image check.
 */
import { Resvg } from '@resvg/resvg-js';
import { renderToStaticMarkup } from 'react-dom/server';
import { Catalog, loadCorePack } from '../../src/data/catalog';
import { SAMPLE_BUILDS, type SampleBuild } from '../../src/data/sampleBuilds';
import { evaluate, resolveParts, type ResolvedParts } from '../../src/domain/rules';
import { TEMPLATE_SHOWCASES } from '../../src/render/templateShowcases';
import { NIGHT_BACKGROUND, WatchSvg } from '../../src/render/WatchSvg';

export const DAY_BACKGROUND = '#f3f3f1';

export interface RenderedSample {
  /** `diver-classic` or `diver-classic-night`; also the file stem. */
  name: string;
  sampleId: string;
  night: boolean;
  /** Rule-engine status, for the previews log. */
  status: string;
  svg: string;
  background: string;
}

/**
 * Each sample build by day, then at night on a dark background to check the lume. Then each template showcase:
 * a sample build with one part's drawing swapped, for templates no core part uses yet.
 */
export function renderSamples(): RenderedSample[] {
  const catalog = new Catalog([loadCorePack()]);
  const out: RenderedSample[] = [];
  const resolve = (sample: SampleBuild) => {
    const build = {
      slots: Object.fromEntries(Object.entries(sample.slots).map(([slot, partId]) => [slot, { packId: 'core', partId }])),
      flags: sample.flags ?? [],
    };
    return { status: evaluate(build, catalog).status, parts: resolveParts(build, catalog).parts };
  };
  const draw = (id: string, title: string, status: string, parts: ResolvedParts) => {
    for (const night of [false, true]) {
      const name = night ? `${id}-night` : id;
      const svg = renderToStaticMarkup(<WatchSvg parts={parts} idPrefix={name} title={title} night={night} />);
      out.push({ name, sampleId: id, night, status, svg, background: night ? NIGHT_BACKGROUND : DAY_BACKGROUND });
    }
  };

  for (const sample of SAMPLE_BUILDS) {
    const { status, parts } = resolve(sample);
    draw(sample.id, sample.name, status, parts);
  }
  for (const show of TEMPLATE_SHOWCASES) {
    const sample = SAMPLE_BUILDS.find((s) => s.id === show.sample);
    if (!sample) throw new Error(`Showcase ${show.id}: no sample build "${show.sample}"`);
    const { status, parts } = resolve(sample);
    const part = parts[show.slot];
    if (!part) throw new Error(`Showcase ${show.id}: sample "${show.sample}" has no ${show.slot}`);
    draw(show.id, `${sample.name} (${show.visual.kind === 'template' ? show.visual.template : 'upload'})`, status, {
      ...parts,
      [show.slot]: { ...part, ...show.resize, visual: show.visual },
    });
  }
  return out;
}

export const widthMmOf = (svg: string) => Number(/data-mm-width="([\d.]+)"/.exec(svg)?.[1] ?? 60);

/**
 * Rasterise with resvg. `systemFonts` is for human review only: goldens pass false so output cannot depend on
 * the machine's fonts (text is then simply not drawn; the SVG golden covers it instead).
 */
export function rasterise(s: Pick<RenderedSample, 'svg' | 'background'>, pxPerMm: number, systemFonts: boolean): Buffer {
  return new Resvg(s.svg, {
    fitTo: { mode: 'width', value: Math.round(widthMmOf(s.svg) * pxPerMm) },
    background: s.background,
    font: systemFonts ? { loadSystemFonts: true, defaultFontFamily: 'Arial' } : { loadSystemFonts: false },
  })
    .render()
    .asPng();
}
