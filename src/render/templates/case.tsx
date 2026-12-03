import type { ReactNode } from 'react';
import { annulus, choice, color, darken, f, lighten, polar, range } from '../util';
import { FlutedRing, SmoothRing } from './bezel';
import { MetalGradient, url, type MetalFinish, type Template, type TemplateProps } from './common';

// Case templates. Drawn 12:00-up at true size; the crown is a separate layer.
// Shapes are drawn twice: a dark outline pass, then a fill pass on top, so overlapping
// pieces (body + lugs) read as one silhouette.
//
// Side detail (chamfered edges, brushing, drilled lugs) is drawn inside that silhouette and clipped to it,
// so it never changes the case's outline. It is driven by the template's `finish`, `bevel` and `drilled`
// settings. Nothing here uses `lumeClass`: the case does not glow at night.

type Mirror = readonly [number, number];
const QUADRANTS: readonly Mirror[] = [
  [1, 1],
  [-1, 1],
  [1, -1],
  [-1, -1],
];

/**
 * Side detail, drawn once per mirror. Coordinates are those of the first mirror
 * (the top-right lug, or the whole body).
 */
interface Trim {
  mirrors: readonly Mirror[];
  /** Outline that gets the chamfer: open for a lug (so it leaves out the root), closed for a whole body. */
  edge: string;
  /** Fine straight lines for a brushed surface. */
  grain?: string;
  /** One sharp highlight along the piece, for a polished surface. */
  glint?: string;
  /** Drilled hole: x, y, radius. */
  hole?: readonly [number, number, number];
  /** Radius of the round case body that the trim stays out of (set for lugs, which join it). */
  outside?: number;
}

interface Silhouette {
  shapes: ReactNode[];
  /** Extra detail drawn above the body (bevels, integral bezel…). */
  detail?: ReactNode;
  trim?: Trim;
  /** Circular brushing on the case top between these two radii. */
  rings?: readonly [number, number];
}

const BEVEL_WIDTH = { none: 0, narrow: 0.5, wide: 0.9 } as const;
type Bevel = keyof typeof BEVEL_WIDTH;

/** Vertical lines `step` apart from x `from` to `to`, each running from y0 to y1. */
function vlines(from: number, to: number, step: number, y0: number, y1: number): string {
  const d: string[] = [];
  for (let x = from; x <= to + 1e-6; x += step) d.push(`M ${f(x)} ${f(y0)} L ${f(x)} ${f(y1)}`);
  return d.join(' ');
}

interface TrimProps {
  trim?: Trim;
  rings?: readonly [number, number];
  metal: string;
  finish: MetalFinish;
  bevel: Bevel;
  drilled: boolean;
  clipId: string;
  outsideId: string;
}

/**
 * Chamfer, brushing and drilled holes. A brushed case gets a bright chamfer and fine grain, a polished one a brighter
 * chamfer and a sharp highlight, a matte one a soft chamfer only.
 */
function CaseTrim({ trim, rings, metal, finish, bevel, drilled, clipId, outsideId }: TrimProps) {
  const w = BEVEL_WIDTH[bevel];
  const brushed = finish === 'brushed';
  const grain = lighten(metal, 0.75);
  const ringRadii = rings && brushed ? range(Math.max(0, Math.floor((rings[1] - rings[0]) / 0.45))).map((i) => rings[0] + 0.3 + i * 0.45) : [];
  const edgeLight = lighten(metal, finish === 'polished' ? 0.78 : brushed ? 0.65 : 0.3);
  return (
    <g>
      {ringRadii.length > 0 && (
        <g clipPath={url(clipId)} fill="none" stroke={grain} strokeWidth={0.06} opacity={0.35}>
          {ringRadii.map((r) => (
            <circle key={r} r={f(r)} />
          ))}
        </g>
      )}
      {trim && (
        <g clipPath={url(clipId)}>
          <g clipPath={trim.outside ? url(outsideId) : undefined}>
            {trim.mirrors.map(([sx, sy]) => (
              <g key={`${sx}${sy}`} transform={`scale(${sx} ${sy})`} fill="none" strokeLinejoin="round">
                {brushed && trim.grain && <path d={trim.grain} stroke={grain} strokeWidth={0.07} opacity={0.4} />}
                {w > 0 && (
                  <>
                    <path d={trim.edge} stroke={darken(metal, 0.5)} strokeWidth={2 * (w + 0.1)} opacity={0.4} />
                    <path d={trim.edge} stroke={edgeLight} strokeWidth={2 * w} opacity={finish === 'polished' ? 0.92 : 0.8} />
                  </>
                )}
                {finish === 'polished' && trim.glint && (
                  <path d={trim.glint} stroke={lighten(metal, 0.92)} strokeWidth={0.16} strokeLinecap="round" opacity={0.7} />
                )}
              </g>
            ))}
          </g>
        </g>
      )}
      {drilled &&
        trim?.hole &&
        trim.mirrors.map(([sx, sy]) => (
          <circle
            key={`hole${sx}${sy}`}
            cx={f(sx * trim.hole![0])}
            cy={f(sy * trim.hole![1])}
            r={trim.hole![2]}
            fill={darken(metal, 0.78)}
            stroke={lighten(metal, 0.6)}
            strokeWidth={0.1}
          />
        ))}
    </g>
  );
}

function CaseBody({ ctx, part, params, silhouette }: TemplateProps<'case'> & { silhouette: (fill: string) => Silhouette }) {
  const metal = color(params, 'metal', '#c9ccd1');
  const finish = choice<MetalFinish>(params, 'finish', ['brushed', 'polished', 'matte'], 'brushed');
  const bevel = choice<Bevel>(params, 'bevel', ['none', 'narrow', 'wide'], 'narrow');
  const drilled = choice(params, 'drilled', ['no', 'yes'], 'no') === 'yes';
  const gid = ctx.id(`case-metal-${part.id}`);
  const clipId = ctx.id(`case-clip-${part.id}`);
  const outsideId = ctx.id(`case-outside-${part.id}`);
  const outline = silhouette(darken(metal, 0.55));
  const body = silhouette(url(gid));
  const { layout } = ctx;
  const flange = ctx.id(`case-flange-${part.id}`);
  const rf = layout.bezelInnerRadius + 0.05;
  const o = body.trim?.outside;
  // Everything outside a circle of radius `o` (even-odd): keeps lug trim off the round body.
  const outside = o ? `M -100 -100 H 100 V 100 H -100 Z M ${f(o)} 0 A ${f(o)} ${f(o)} 0 1 0 ${f(-o)} 0 A ${f(o)} ${f(o)} 0 1 0 ${f(o)} 0 Z` : '';
  return (
    <g>
      <defs>
        <MetalGradient id={gid} base={metal} finish={finish} r={layout.lugToLug / 2} />
        {/* Case opening: inner flange sloping down to the dial, darker towards the centre. */}
        <radialGradient id={flange} gradientUnits="userSpaceOnUse" cx={0} cy={0} r={rf}>
          <stop offset={0.8} stopColor={darken(metal, 0.7)} />
          <stop offset={1} stopColor={darken(metal, 0.35)} />
        </radialGradient>
        <clipPath id={clipId}>{body.shapes}</clipPath>
        {o && (
          <clipPath id={outsideId}>
            <path d={outside} clipRule="evenodd" />
          </clipPath>
        )}
      </defs>
      <g stroke={darken(metal, 0.55)} strokeWidth={0.35} strokeLinejoin="round">
        {outline.shapes}
      </g>
      <g>{body.shapes}</g>
      <CaseTrim trim={body.trim} rings={body.rings} metal={metal} finish={finish} bevel={bevel} drilled={drilled} clipId={clipId} outsideId={outsideId} />
      {body.detail}
      <circle r={rf} fill={url(flange)} />
    </g>
  );
}

/**
 * Four lugs. Each has a straight inner edge at the lug width and an outer edge that flares into
 * the case (`flare` × thickness at the root), with a rounded tip. Drawn for the top-right lug and mirrored.
 */
function lugGeometry(R: number, lugWidth: number, lugToLug: number, t: number, flare: number, shape: LugShape = 'curved') {
  const h = lugToLug / 2;
  const xi = lugWidth / 2;
  const xo = xi + t;
  const rootY = -R * 0.55;
  if (shape === 'angular') {
    // Field / tool lugs: straight sides, a square tip with small chamfered corners, and an outer edge that runs
    // in a straight line from the tip to where it meets the case edge, so the taper shows.
    const c = Math.min(0.45, t / 5);
    const xr = Math.min(xi + t * flare, R * 0.95);
    const meet = -Math.sqrt(R * R - xr * xr);
    const open = [
      `M ${f(xi)} ${f(rootY)}`,
      `L ${f(xi)} ${f(-h + c)}`,
      `L ${f(xi + c)} ${f(-h)}`,
      `L ${f(xo - c)} ${f(-h)}`,
      `L ${f(xo)} ${f(-h + c)}`,
      `L ${f(xr)} ${f(meet)}`,
      `L ${f(xr)} ${f(Math.max(meet, rootY))}`,
    ].join(' ');
    return { h, xi, xo, rootY, tip: c, open, closed: `${open} Z` };
  }
  const tip = Math.min(1.1, t / 2);
  const open = [
    `M ${f(xi)} ${f(rootY)}`,
    `L ${f(xi)} ${f(-h + tip)}`,
    `Q ${f(xi)} ${f(-h)} ${f(xi + tip)} ${f(-h)}`,
    `L ${f(xo - tip)} ${f(-h)}`,
    `Q ${f(xo)} ${f(-h)} ${f(xo)} ${f(-h + tip)}`,
    `C ${f(xo)} ${f(-R * 0.95)} ${f(xi + t * flare)} ${f(-R * 0.85)} ${f(xi + t * flare)} ${f(rootY)}`,
  ].join(' ');
  return { h, xi, xo, rootY, tip, open, closed: `${open} Z` };
}

type LugShape = 'curved' | 'angular';

function lugs(fill: string, R: number, lugWidth: number, lugToLug: number, t: number, flare: number, key: string, shape?: LugShape) {
  const { closed } = lugGeometry(R, lugWidth, lugToLug, t, flare, shape);
  return QUADRANTS.map(([sx, sy]) => <path key={`${key}${sx}${sy}`} d={closed} fill={fill} transform={`scale(${sx} ${sy})`} />);
}

/** Trim for the four lugs: chamfer round the exposed edges, brushing along their length, a highlight down the middle, a hole at the spring bar. */
function lugTrim(R: number, lugWidth: number, lugToLug: number, t: number, flare: number, springBarY: number, shape?: LugShape): Trim {
  const { h, xi, xo, rootY, open } = lugGeometry(R, lugWidth, lugToLug, t, flare, shape);
  const mid = (xi + xo) / 2;
  return {
    mirrors: QUADRANTS,
    edge: open,
    grain: vlines(xi + 0.4, xo - 0.2, 0.4, -h, rootY),
    glint: `M ${f(mid)} ${f(-h + 1.2)} L ${f(mid)} ${f(rootY - 1)}`,
    hole: [mid, -springBarY, Math.min(0.5, t * 0.17)],
    outside: R,
  };
}

/** Rounded crown-guard shoulders either side of the crown, leaving a gap the crown's width. */
function crownGuards(fill: string, r: number, angle: number, size: number, crownDiameter: number) {
  const gap = (Math.asin(Math.min(1, (crownDiameter / 2 + size * 0.55) / r)) * 180) / Math.PI;
  return [-1, 1].map((side) => {
    const [x, y] = polar(r - size * 0.35, angle + side * gap);
    return <circle key={`guard${side}`} cx={f(x)} cy={f(y)} r={f(size)} fill={fill} />;
  });
}

const diver: Template<'case'> = (props) => {
  const { layout } = props.ctx;
  const R = layout.caseRadius;
  const guards = choice(props.params, 'guards', ['yes', 'no'], 'yes') === 'yes';
  return (
    <CaseBody
      {...props}
      silhouette={(fill) => ({
        shapes: [
          <circle key="body" r={R} fill={fill} />,
          ...lugs(fill, R, layout.lugWidth, layout.lugToLug, 3.2, 2.2, 'lug'),
          ...(guards ? crownGuards(fill, R, layout.crownAngle, 2.3, props.ctx.parts.crown?.diameter ?? 6.5) : []),
        ],
        trim: lugTrim(R, layout.lugWidth, layout.lugToLug, 3.2, 2.2, layout.springBarY),
      })}
    />
  );
};

/**
 * Cushion case (Turtle-style): no separate lugs. The flanks bulge out to the full case width at 3/9
 * and curve back in to a flat end just wider than the strap.
 */
const cushion: Template<'case'> = (props) => {
  const { layout } = props.ctx;
  const R = layout.caseRadius;
  const half = layout.lugToLug / 2;
  const endX = layout.lugWidth / 2 + 2.4;
  const body = [
    `M ${f(R)} 0`,
    `C ${f(R)} ${f(-half * 0.62)} ${f(endX + (R - endX) * 0.55)} ${f(-half)} ${f(endX)} ${f(-half)}`,
    `L ${f(-endX)} ${f(-half)}`,
    `C ${f(-endX - (R - endX) * 0.55)} ${f(-half)} ${f(-R)} ${f(-half * 0.62)} ${f(-R)} 0`,
    `C ${f(-R)} ${f(half * 0.62)} ${f(-endX - (R - endX) * 0.55)} ${f(half)} ${f(-endX)} ${f(half)}`,
    `L ${f(endX)} ${f(half)}`,
    `C ${f(endX + (R - endX) * 0.55)} ${f(half)} ${f(R)} ${f(half * 0.62)} ${f(R)} 0 Z`,
  ].join(' ');
  return (
    <CaseBody
      {...props}
      silhouette={(fill) => ({
        shapes: [<path key="body" d={body} fill={fill} />],
        trim: { mirrors: [[1, 1]], edge: body, grain: vlines(-R, R, 0.5, -half, half) },
      })}
    />
  );
};

const sub: Template<'case'> = (props) => {
  const { layout } = props.ctx;
  const R = layout.caseRadius;
  const guards = choice(props.params, 'guards', ['yes', 'no'], 'yes') === 'yes';
  return (
    <CaseBody
      {...props}
      silhouette={(fill) => ({
        shapes: [
          <circle key="body" r={R} fill={fill} />,
          ...lugs(fill, R, layout.lugWidth, layout.lugToLug, 2.6, 1.8, 'lug'),
          ...(guards ? crownGuards(fill, R, layout.crownAngle, 1.7, props.ctx.parts.crown?.diameter ?? 7) : []),
        ],
        trim: lugTrim(R, layout.lugWidth, layout.lugToLug, 2.6, 1.8, layout.springBarY),
      })}
    />
  );
};

/** Dress case with slim lugs. `bezel` draws a bezel that is part of the case (bezel seat `integral`). */
const fluted: Template<'case'> = (props) => {
  const { layout, id } = props.ctx;
  const R = layout.caseRadius;
  const bezel = choice(props.params, 'bezel', ['none', 'smooth', 'fluted'], 'none');
  const metal = color(props.params, 'metal', '#d4d7db');
  const inner = layout.bezelInnerRadius;
  const outer = layout.bezelOuterRadius;
  return (
    <CaseBody
      {...props}
      silhouette={(fill) => ({
        shapes: [
          <circle key="body" r={R} fill={fill} />,
          ...lugs(fill, R, layout.lugWidth, layout.lugToLug, 2.3, 1.6, 'lug'),
        ],
        trim: lugTrim(R, layout.lugWidth, layout.lugToLug, 2.3, 1.6, layout.springBarY),
        // The case top shows between the opening and the edge, or between the built-in bezel and the edge.
        rings: [bezel === 'none' ? inner + 0.2 : outer + 0.2, R - 0.2],
        detail:
          bezel === 'fluted' ? (
            <FlutedRing inner={inner} outer={outer} metal={lighten(metal, 0.15)} />
          ) : bezel === 'smooth' ? (
            <SmoothRing inner={inner} outer={outer} metal={metal} gid={id(`case-bezel-${props.part.id}`)} />
          ) : undefined,
      })}
    />
  );
};

/** Wedge-shaped crown guards: a flat-topped shoulder either side of the crown, wider where it leaves the case. */
function angularGuards(fill: string, r: number, angle: number, size: number, crownDiameter: number) {
  const gap = (Math.asin(Math.min(1, (crownDiameter / 2 + 0.4) / r)) * 180) / Math.PI;
  const spread = (Math.asin(Math.min(1, (size * 1.6) / r)) * 180) / Math.PI;
  return [-1, 1].map((side) => {
    const pts = [polar(r - 0.6, angle + side * gap), polar(r + size, angle + side * gap), polar(r + size * 0.55, angle + side * (gap + spread * 0.55)), polar(r - 0.6, angle + side * (gap + spread))];
    return <polygon key={`guard${side}`} points={pts.map(([x, y]) => `${f(x)},${f(y)}`).join(' ')} fill={fill} />;
  });
}

/**
 * Angular dive case (Samurai-style): broad wedge lugs that run straight from a square tip far out along the case
 * side, a light facet down the outer half of each lug, and wedge crown guards.
 */
const angular: Template<'case'> = (props) => {
  const { layout } = props.ctx;
  const R = layout.caseRadius;
  const guards = choice(props.params, 'guards', ['yes', 'no'], 'yes') === 'yes';
  const metal = color(props.params, 'metal', '#c9ccd1');
  const t = 4.0;
  const flare = 2.6;
  const { h, xi, xo, tip } = lugGeometry(R, layout.lugWidth, layout.lugToLug, t, flare, 'angular');
  const xr = Math.min(xi + t * flare, R * 0.95);
  const meet = -Math.sqrt(R * R - xr * xr);
  // Outer face of the lug, from the middle of the tip to where the outer edge meets the case.
  const facet = `M ${f(xi + t * 0.5)} ${f(-h)} L ${f(xo - tip)} ${f(-h)} L ${f(xo)} ${f(-h + tip)} L ${f(xr)} ${f(meet)} Z`;
  return (
    <CaseBody
      {...props}
      silhouette={(fill) => ({
        shapes: [
          <circle key="body" r={R} fill={fill} />,
          ...lugs(fill, R, layout.lugWidth, layout.lugToLug, t, flare, 'lug', 'angular'),
          ...(guards ? angularGuards(fill, R, layout.crownAngle, 2.1, props.ctx.parts.crown?.diameter ?? 7) : []),
        ],
        trim: lugTrim(R, layout.lugWidth, layout.lugToLug, t, flare, layout.springBarY, 'angular'),
        detail: (
          <g fill={lighten(metal, 0.45)} opacity={0.35}>
            {QUADRANTS.map(([sx, sy]) => (
              <path key={`facet${sx}${sy}`} d={facet} transform={`scale(${sx} ${sy})`} />
            ))}
          </g>
        ),
      })}
    />
  );
};

/** Brushed flat ring with polished edges: the fixed bezel of a field / tool case. */
function FlatRing({ inner, outer, metal, gid }: { inner: number; outer: number; metal: string; gid: string }) {
  const grain = range(Math.max(0, Math.floor((outer - inner - 0.4) / 0.3))).map((i) => inner + 0.35 + i * 0.3);
  return (
    <g>
      <defs>
        <MetalGradient id={gid} base={metal} finish="brushed" r={outer} />
      </defs>
      <path d={annulus(inner, outer)} fill={url(gid)} fillRule="evenodd" stroke={darken(metal, 0.5)} strokeWidth={0.18} />
      <g fill="none" stroke={lighten(metal, 0.75)} strokeWidth={0.06} opacity={0.35}>
        {grain.map((r) => (
          <circle key={r} r={f(r)} />
        ))}
      </g>
      {/* Polished chamfers on both edges. */}
      <circle r={f(inner + 0.15)} fill="none" stroke={lighten(metal, 0.85)} strokeWidth={0.22} opacity={0.85} />
      <circle r={f(outer - 0.12)} fill="none" stroke={lighten(metal, 0.7)} strokeWidth={0.16} opacity={0.6} />
    </g>
  );
}

/**
 * Field / tool case: round body, long straight angular lugs, and a fixed bezel that is part of the case:
 * flat and brushed (`flat`), or none, so the case top runs to the crystal.
 */
const field: Template<'case'> = (props) => {
  const { layout, id } = props.ctx;
  const R = layout.caseRadius;
  const bezel = choice(props.params, 'bezel', ['flat', 'none'], 'flat');
  const metal = color(props.params, 'metal', '#c9ccd1');
  const inner = layout.bezelInnerRadius;
  const outer = layout.bezelOuterRadius;
  return (
    <CaseBody
      {...props}
      silhouette={(fill) => ({
        shapes: [<circle key="body" r={R} fill={fill} />, ...lugs(fill, R, layout.lugWidth, layout.lugToLug, 2.8, 2.0, 'lug', 'angular')],
        trim: lugTrim(R, layout.lugWidth, layout.lugToLug, 2.8, 2.0, layout.springBarY, 'angular'),
        rings: [bezel === 'none' ? inner + 0.2 : outer + 0.2, R - 0.2],
        detail: bezel === 'flat' ? <FlatRing inner={inner} outer={outer} metal={metal} gid={id(`case-bezel-${props.part.id}`)} /> : undefined,
      })}
    />
  );
};

/**
 * Body of an integrated sports case: flanks curve in from full width at 3/9 to the bracelet width `endX`, ending
 * at `endY`. The first bracelet links (drawn underneath) make up the rest of the lug-to-lug.
 */
function integratedBody(R: number, endX: number, endY: number): string {
  return [
    `M ${f(R)} 0`,
    `C ${f(R)} ${f(-endY * 0.55)} ${f(endX + (R - endX) * 0.35)} ${f(-endY * 0.92)} ${f(endX)} ${f(-endY)}`,
    `L ${f(-endX)} ${f(-endY)}`,
    `C ${f(-endX - (R - endX) * 0.35)} ${f(-endY * 0.92)} ${f(-R)} ${f(-endY * 0.55)} ${f(-R)} 0`,
    `C ${f(-R)} ${f(endY * 0.55)} ${f(-endX - (R - endX) * 0.35)} ${f(endY * 0.92)} ${f(-endX)} ${f(endY)}`,
    `L ${f(endX)} ${f(endY)}`,
    `C ${f(endX + (R - endX) * 0.35)} ${f(endY * 0.92)} ${f(R)} ${f(endY * 0.55)} ${f(R)} 0 Z`,
  ].join(' ');
}

/** Rounded octagon (a superellipse), `a` wide and `b` tall, as a closed path. */
function roundedOctagon(a: number, b: number, n = 3.2, steps = 96): string {
  const pts = range(steps).map((i) => {
    const t = (i / steps) * 2 * Math.PI;
    const c = Math.cos(t);
    const s = Math.sin(t);
    return `${f(a * Math.sign(c) * Math.abs(c) ** (2 / n))} ${f(b * Math.sign(s) * Math.abs(s) ** (2 / n))}`;
  });
  return `M ${pts.join(' L ')} Z`;
}

/**
 * Nautilus-style integrated case: a rounded-octagon "porthole" bezel brushed horizontally with a polished edge,
 * side ears at 3 and 9, and the integrated cushion body. The crown passes through the right ear.
 */
const porthole: Template<'case'> = (props) => {
  const { layout, id } = props.ctx;
  const { part, params } = props;
  const R = layout.caseRadius;
  const half = layout.lugToLug / 2;
  const metal = color(params, 'metal', '#c9ccd1');
  const ears = choice(params, 'ears', ['yes', 'no'], 'yes') === 'yes';
  const bezelId = id(`porthole-bezel-${part.id}`);
  const grainClip = id(`porthole-grain-${part.id}`);
  // Bezel: just inside the case at 3/9, a little shorter top to bottom.
  const a = R * 0.9;
  const b = R * 0.84;
  const bezel = roundedOctagon(a, b);
  const opening = layout.crystalRadius + 0.5;
  const endY = Math.min(half, b + 2.4);
  const endX = Math.min(R * 0.66, layout.lugWidth / 2);
  const body = integratedBody(R, endX, endY);
  const earW = 1.6;
  const earH = Math.min(6, R * 0.3);
  const earShapes = (fill: string) =>
    ears ? [-1, 1].map((side) => <rect key={`ear${side}`} x={f(side > 0 ? R - 0.6 : -R - earW + 0.6)} y={f(-earH / 2)} width={earW} height={f(earH)} rx={0.7} fill={fill} />) : [];
  return (
    <g>
      <defs>
        <MetalGradient id={bezelId} base={metal} finish="brushed" r={a} />
        <clipPath id={grainClip}>
          <path d={`${bezel} M ${f(opening)} 0 A ${f(opening)} ${f(opening)} 0 1 0 ${f(-opening)} 0 A ${f(opening)} ${f(opening)} 0 1 0 ${f(opening)} 0 Z`} clipRule="evenodd" />
        </clipPath>
      </defs>
      <CaseBody
        {...props}
        silhouette={(fill) => ({
          shapes: [<path key="body" d={body} fill={fill} />, ...earShapes(fill)],
          trim: { mirrors: [[1, 1]], edge: body, grain: vlines(-R, R, 0.5, -endY, endY) },
          detail: (
            <g>
              <path d={bezel} fill={url(bezelId)} stroke={darken(metal, 0.5)} strokeWidth={0.22} />
              {/* Horizontal brushing across the bezel, kept off the opening. */}
              <g clipPath={url(grainClip)} stroke={lighten(metal, 0.75)} strokeWidth={0.07} opacity={0.4}>
                {range(Math.floor((2 * b) / 0.4)).map((i) => {
                  const y = -b + 0.2 + i * 0.4;
                  return <line key={i} x1={f(-a)} y1={f(y)} x2={f(a)} y2={f(y)} />;
                })}
              </g>
              <path d={bezel} fill="none" stroke={lighten(metal, 0.85)} strokeWidth={0.18} opacity={0.7} transform="scale(0.985)" />
              <circle r={f(opening)} fill={lighten(metal, 0.3)} stroke={darken(metal, 0.45)} strokeWidth={0.15} />
            </g>
          ),
        })}
      />
    </g>
  );
};

/**
 * Tuna-style case: a wide shroud round the whole case (metal or black, optionally screwed down) over a smaller
 * body, with short lugs that only just show past it.
 */
const tuna: Template<'case'> = (props) => {
  const { layout, id } = props.ctx;
  const { part, params } = props;
  const R = layout.caseRadius;
  const metal = color(params, 'metal', '#c9ccd1');
  const black = choice(params, 'shroud', ['metal', 'black'], 'metal') === 'black';
  const screws = choice(params, 'screws', ['yes', 'no'], 'yes') === 'yes';
  const shroudId = id(`tuna-shroud-${part.id}`);
  // The shroud runs from just outside the bezel (the layout keeps a rim for it) to the case edge.
  const inner = Math.min(R - 1.2, layout.bezelOuterRadius + 0.15);
  const shroudFill = black ? '#1c1d20' : url(shroudId);
  const screwR = (inner + R) / 2;
  return (
    <g>
      <defs>
        <MetalGradient id={shroudId} base={metal} finish="brushed" r={R} />
      </defs>
      <CaseBody
        {...props}
        silhouette={(fill) => ({
          shapes: [<circle key="body" r={R} fill={fill} />, ...lugs(fill, R, layout.lugWidth, layout.lugToLug, 2.0, 1.2, 'lug')],
          trim: lugTrim(R, layout.lugWidth, layout.lugToLug, 2.0, 1.2, layout.springBarY),
          detail: (
            <g>
              <path d={annulus(inner, R)} fill={shroudFill} fillRule="evenodd" stroke={darken(metal, 0.55)} strokeWidth={0.25} />
              {/* Step down from the shroud to the case top. */}
              <circle r={f(inner)} fill="none" stroke={black ? '#000' : darken(metal, 0.45)} strokeWidth={0.3} />
              <circle r={f(R - 0.3)} fill="none" stroke={black ? '#3a3c40' : lighten(metal, 0.7)} strokeWidth={0.18} opacity={0.7} />
              {screws &&
                [45, 135, 225, 315].map((deg) => {
                  const [x, y] = polar(screwR, deg);
                  return (
                    <g key={deg} transform={`translate(${f(x)} ${f(y)}) rotate(${deg})`}>
                      <circle r={0.75} fill={lighten(metal, 0.45)} stroke={darken(metal, 0.55)} strokeWidth={0.12} />
                      <line x1={-0.5} y1={0} x2={0.5} y2={0} stroke={darken(metal, 0.6)} strokeWidth={0.18} />
                    </g>
                  );
                })}
            </g>
          ),
        })}
      />
    </g>
  );
};

const octagon: Template<'case'> = (props) => {
  const { layout, id } = props.ctx;
  const { part, params } = props;
  const R = layout.caseRadius;
  const half = layout.lugToLug / 2;
  const metal = color(params, 'metal', '#c9ccd1');
  const polishId = id(`oct-polish-${part.id}`);
  const hexId = id(`oct-screw-${part.id}`);

  // Integral octagonal bezel, flat side at 12.
  const bezelR = R * 0.93;
  const octagonPts = range(8)
    .map((i) => polar(bezelR, 22.5 + i * 45))
    .map(([x, y]) => `${f(x)},${f(y)}`)
    .join(' ');
  // Screws sit midway between the crystal opening and the octagon's corners.
  const screwR = (bezelR + layout.crystalRadius + 0.55) / 2;
  // Cushion-shaped body: flanks curve in from full width at 3/9 to the bracelet width, ending just past
  // the bezel's flat. The first bracelet links (drawn underneath) make up the rest of the lug-to-lug.
  const endY = Math.min(half, bezelR * Math.cos(22.5 * (Math.PI / 180)) + 2.6);
  const endX = Math.min(R * 0.66, layout.lugWidth / 2);
  const body = integratedBody(R, endX, endY);

  return (
    <g>
      <defs>
        <MetalGradient id={polishId} base={metal} finish="polished" r={R} />
      </defs>
      <CaseBody
        {...props}
        silhouette={(fill) => ({
          shapes: [<path key="body" fill={fill} d={body} />],
          trim: { mirrors: [[1, 1]], edge: body, grain: vlines(-R, R, 0.5, -endY, endY) },
          detail: (
            <g>
              <polygon points={octagonPts} fill={url(polishId)} stroke={darken(metal, 0.5)} strokeWidth={0.25} />
              <circle r={layout.crystalRadius + 0.55} fill={lighten(metal, 0.35)} />
              <symbol id={hexId} viewBox="-1 -1 2 2">
                <polygon points="1,0 0.5,0.866 -0.5,0.866 -1,0 -0.5,-0.866 0.5,-0.866" fill={lighten(metal, 0.5)} stroke={darken(metal, 0.5)} strokeWidth={0.15} />
                <line x1={-0.55} y1={0} x2={0.55} y2={0} stroke={darken(metal, 0.55)} strokeWidth={0.2} />
              </symbol>
              {range(8).map((i) => {
                const [x, y] = polar(screwR, 22.5 + i * 45);
                return <use key={i} href={`#${hexId}`} x={f(x - 0.75)} y={f(y - 0.75)} width={1.5} height={1.5} />;
              })}
            </g>
          ),
        })}
      />
    </g>
  );
};

export const caseTemplates: Record<string, Template<'case'>> = {
  'case/diver': diver,
  'case/sub': sub,
  'case/fluted': fluted,
  'case/octagon': octagon,
  'case/cushion': cushion,
  'case/field': field,
  'case/angular': angular,
  'case/tuna': tuna,
  'case/porthole': porthole,
};
