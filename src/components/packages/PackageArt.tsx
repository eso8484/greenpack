import type { PackageCategory } from "@/types";

/**
 * Illustrated packaging — the stand-in for "a photo of the packed box on ivory
 * or deep green" (build prompt §3) until the owner uploads real photography.
 * Once a package has an `image_url`, the photo is shown instead (PackageVisual).
 *
 * Each kind draws the luxury touch the brief assigns it (§2):
 *   student      — a neat box with a printed label
 *   family       — a premium box, gold-edged lid
 *   large_family — a premium double box
 *   occasional   — a gift box with ribbon and a bow (tinted per occasion)
 *
 * Pure SVG in an isometric projection: a few KB, no network request, crisp at
 * any size, and a Server Component (no hooks). Gradient ids are derived from
 * the content, so two identical drawings on one page share identical
 * definitions and a duplicate id can never paint the wrong thing.
 */

const C = 0.8660254; // cos 30°
const S = 0.5; // sin 30°

type V3 = readonly [number, number, number];

interface Palette {
  top: string;
  front: string;
  side: string;
  edge: string;
  label: string;
  labelInk: string;
}

const IVORY: Palette = {
  top: "#FDF9F0",
  front: "#F1E7D0",
  side: "#DFD1B2",
  edge: "#CDBB93",
  label: "#0F3D2E",
  labelInk: "#FAF6EC",
};

const FOREST: Palette = {
  top: "#22694F",
  front: "#14503C",
  side: "#0C3527",
  edge: "#082A1F",
  label: "#FAF6EC",
  labelInk: "#0F3D2E",
};

const GOLD = "#C9A24B";

/** A box placed by its front-bottom corner (the lowest point on screen). */
class Iso {
  readonly ox: number;
  readonly oy: number;
  constructor(
    anchorX: number,
    anchorY: number,
    readonly w: number,
    readonly d: number,
    readonly h: number,
    readonly z0 = 0
  ) {
    this.ox = anchorX - (w - d) * C;
    this.oy = anchorY - (w + d) * S;
  }
  p([x, y, z]: V3): string {
    const sx = this.ox + (x - y) * C;
    const sy = this.oy + (x + y) * S - (z + this.z0);
    return `${sx.toFixed(1)},${sy.toFixed(1)}`;
  }
  pts(list: V3[]): string {
    return list.map((v) => this.p(v)).join(" ");
  }
  xy([x, y, z]: V3): [number, number] {
    return [this.ox + (x - y) * C, this.oy + (x + y) * S - (z + this.z0)];
  }
  /** SVG matrix that maps local (u→x, v↓z) onto the front face (y = d). */
  frontFace(): string {
    const tx = this.ox - this.d * C;
    const ty = this.oy + this.d * S - (this.h + this.z0);
    return `matrix(${C} ${S} 0 1 ${tx.toFixed(2)} ${ty.toFixed(2)})`;
  }
  /** Local (u→−y, v↓z) onto the side face (x = w), reading left to right. */
  sideFace(): string {
    const tx = this.ox + (this.w - this.d) * C;
    const ty = this.oy + (this.w + this.d) * S - (this.h + this.z0);
    return `matrix(${C} ${-S} 0 1 ${tx.toFixed(2)} ${ty.toFixed(2)})`;
  }
  /** Local (u→x, v→y) onto the top face. */
  topFace(): string {
    return `matrix(${C} ${S} ${-C} ${S} ${this.ox.toFixed(2)} ${(this.oy - this.h - this.z0).toFixed(2)})`;
  }
}

function BoxShape({
  box,
  palette,
  lid = 14,
  hairline = true,
}: {
  box: Iso;
  palette: Palette;
  lid?: number;
  hairline?: boolean;
}) {
  const { w, d, h } = box;
  const lidZ = h - lid;
  return (
    <g>
      {/* faces */}
      <polygon points={box.pts([[w, 0, 0], [w, d, 0], [w, d, h], [w, 0, h]])} fill={palette.side} />
      <polygon points={box.pts([[0, d, 0], [w, d, 0], [w, d, h], [0, d, h]])} fill={palette.front} />
      <polygon points={box.pts([[0, 0, h], [w, 0, h], [w, d, h], [0, d, h]])} fill={palette.top} />
      {/* lid seam — the shadow line under a fitted lid */}
      {lid > 0 && (
        <>
          <polyline
            points={box.pts([[0, d, lidZ], [w, d, lidZ], [w, 0, lidZ]])}
            fill="none"
            stroke={palette.edge}
            strokeWidth={1.4}
            strokeLinejoin="round"
          />
          {hairline && (
            <polyline
              points={box.pts([[0, d, lidZ - 2.2], [w, d, lidZ - 2.2], [w, 0, lidZ - 2.2]])}
              fill="none"
              stroke={GOLD}
              strokeWidth={1}
              strokeLinejoin="round"
            />
          )}
        </>
      )}
      {/* crisp outer edges */}
      <polyline
        points={box.pts([[0, d, h], [w, d, h], [w, 0, h]])}
        fill="none"
        stroke="#FFFFFF"
        strokeOpacity={0.35}
        strokeWidth={1}
      />
      <line
        x1={box.xy([w, d, 0])[0]}
        y1={box.xy([w, d, 0])[1]}
        x2={box.xy([w, d, h])[0]}
        y2={box.xy([w, d, h])[1]}
        stroke="#FFFFFF"
        strokeOpacity={0.25}
        strokeWidth={1}
      />
    </g>
  );
}

/** The printed label on the front face — brand line, leaf, package word. */
function FrontLabel({
  box,
  palette,
  word,
  lid,
}: {
  box: Iso;
  palette: Palette;
  word: string;
  lid: number;
}) {
  const labelW = Math.min(box.w * 0.62, 104);
  const labelH = Math.min((box.h - lid) * 0.5, 42);
  const u = (box.w - labelW) / 2;
  const v = lid + (box.h - lid - labelH) / 2;
  return (
    <g transform={box.frontFace()}>
      <rect x={u} y={v} width={labelW} height={labelH} rx={2.5} fill={palette.label} />
      <rect
        x={u + 3}
        y={v + 3}
        width={labelW - 6}
        height={labelH - 6}
        rx={1.5}
        fill="none"
        stroke={GOLD}
        strokeWidth={0.6}
      />
      <text
        x={u + labelW / 2}
        y={v + labelH * 0.36}
        textAnchor="middle"
        fontSize={4.6}
        letterSpacing={1.1}
        fill={palette.labelInk}
        opacity={0.78}
        style={{ fontFamily: "var(--font-inter), system-ui, sans-serif", fontWeight: 600 }}
      >
        GREEN PACK DELIGHT
      </text>
      <text
        x={u + labelW / 2}
        y={v + labelH * 0.76}
        textAnchor="middle"
        fontSize={Math.min(12.5, labelH * 0.34)}
        fill={palette.labelInk}
        style={{ fontFamily: "var(--font-display), Georgia, serif", fontStyle: "italic" }}
      >
        {word}
      </text>
    </g>
  );
}

/** Two leaves on a stem — the logo's sprout, as a quiet accent. */
function Sprig({ x, y, scale = 1, color = "#2F7A5A" }: { x: number; y: number; scale?: number; color?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d="M0 0 C 1 -10, 2 -18, 1 -28" stroke={color} strokeWidth={1.6} fill="none" strokeLinecap="round" />
      <path d="M1 -16 C -10 -18, -16 -28, -14 -38 C -4 -34, 1 -26, 1 -16 Z" fill={color} />
      <path d="M1.5 -22 C 10 -26, 18 -36, 16 -46 C 6 -42, 1 -32, 1.5 -22 Z" fill={color} opacity={0.85} />
    </g>
  );
}

function GroundShadow({ cx, cy, rx, ry, id, dark }: { cx: number; cy: number; rx: number; ry: number; id: string; dark: boolean }) {
  return (
    <>
      <defs>
        <radialGradient id={id}>
          <stop offset="0%" stopColor={dark ? "#000000" : "#0F3D2E"} stopOpacity={dark ? 0.45 : 0.28} />
          <stop offset="100%" stopColor={dark ? "#000000" : "#0F3D2E"} stopOpacity={0} />
        </radialGradient>
      </defs>
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={`url(#${id})`} />
    </>
  );
}

// ── Gift ribbon and bow ──────────────────────────────────────────────────────
function Ribbon({ box, color, band = 11 }: { box: Iso; color: string; band?: number }) {
  const { w, d, h } = box;
  const half = band / 2;
  return (
    <g>
      {/* top cross */}
      <g transform={box.topFace()}>
        <rect x={0} y={d / 2 - half} width={w} height={band} fill={color} />
        <rect x={w / 2 - half} y={0} width={band} height={d} fill={color} />
      </g>
      {/* down the front and the side */}
      <g transform={box.frontFace()}>
        <rect x={w / 2 - half} y={0} width={band} height={h} fill={color} />
      </g>
      <g transform={box.sideFace()} opacity={0.82}>
        <rect x={d / 2 - half} y={0} width={band} height={h} fill={color} />
      </g>
    </g>
  );
}

/** An upright bow: two loops with their inner shadow, draped tails, a knot. */
function Bow({ box, color, knot }: { box: Iso; color: string; knot: string }) {
  const [cx, raw] = box.xy([box.w / 2, box.d / 2, box.h]);
  const cy = raw - 3;
  const loop = (dir: 1 | -1) =>
    `M${cx} ${cy} C ${cx + dir * 10} ${cy - 30}, ${cx + dir * 44} ${cy - 34}, ${cx + dir * 40} ${cy - 10} C ${cx + dir * 37} ${cy + 4}, ${cx + dir * 14} ${cy + 4}, ${cx} ${cy} Z`;
  const inner = (dir: 1 | -1) =>
    `M${cx + dir * 4} ${cy - 3} C ${cx + dir * 12} ${cy - 20}, ${cx + dir * 30} ${cy - 22}, ${cx + dir * 29} ${cy - 10} C ${cx + dir * 27} ${cy - 3}, ${cx + dir * 14} ${cy - 2}, ${cx + dir * 4} ${cy - 3} Z`;
  return (
    <g>
      {/* tails, lying on the lid */}
      <path d={`M${cx - 2} ${cy + 2} Q ${cx - 16} ${cy + 12}, ${cx - 24} ${cy + 26} L ${cx - 15} ${cy + 24} L ${cx - 12} ${cy + 31} Q ${cx - 6} ${cy + 14}, ${cx + 2} ${cy + 3} Z`} fill={color} opacity={0.92} />
      <path d={`M${cx + 2} ${cy + 2} Q ${cx + 15} ${cy + 13}, ${cx + 20} ${cy + 28} L ${cx + 12} ${cy + 25} L ${cx + 8} ${cy + 31} Q ${cx + 5} ${cy + 15}, ${cx - 2} ${cy + 3} Z`} fill={color} opacity={0.8} />
      {/* loops */}
      <path d={loop(-1)} fill={color} />
      <path d={loop(1)} fill={color} />
      <path d={inner(-1)} fill="#000" opacity={0.18} />
      <path d={inner(1)} fill="#000" opacity={0.24} />
      {/* a sheen along each loop's top */}
      <path d={`M${cx - 8} ${cy - 16} Q ${cx - 24} ${cy - 30}, ${cx - 38} ${cy - 18}`} stroke="#FFFFFF" strokeOpacity={0.28} strokeWidth={1.4} fill="none" strokeLinecap="round" />
      <path d={`M${cx + 8} ${cy - 16} Q ${cx + 24} ${cy - 30}, ${cx + 38} ${cy - 18}`} stroke="#FFFFFF" strokeOpacity={0.2} strokeWidth={1.4} fill="none" strokeLinecap="round" />
      <rect x={cx - 7} y={cy - 7} width={14} height={13} rx={4} fill={knot} />
    </g>
  );
}

/** A hanging gift tag — the handwritten card. */
function Tag({ box, ink }: { box: Iso; ink: string }) {
  const [x, y] = box.xy([box.w, box.d * 0.72, box.h * 0.82]);
  return (
    <g>
      <path d={`M${x - 6} ${y - 26} Q ${x + 4} ${y - 14}, ${x + 8} ${y - 2}`} stroke={GOLD} strokeWidth={0.9} fill="none" />
      <g transform={`translate(${x + 8} ${y - 2}) rotate(14)`}>
        <rect x={-11} y={0} width={22} height={30} rx={2} fill="#FFFDF8" stroke={GOLD} strokeWidth={0.8} />
        <circle cx={0} cy={4.5} r={1.6} fill="none" stroke={GOLD} strokeWidth={0.7} />
        <path d="M-6 14 q3 -3 6 0 t6 0" stroke={ink} strokeWidth={0.9} fill="none" strokeLinecap="round" />
        <path d="M-6 20 q3 -3 6 0" stroke={ink} strokeWidth={0.9} fill="none" strokeLinecap="round" opacity={0.6} />
      </g>
    </g>
  );
}

// ── Compositions ─────────────────────────────────────────────────────────────
const OCCASION_TINT: Record<string, { box: Palette; ribbon: string; knot: string }> = {
  Birthday: { box: IVORY, ribbon: "#0F3D2E", knot: "#0A2C21" },
  "Festive Season": { box: FOREST, ribbon: GOLD, knot: "#A9832F" },
  "Wedding and Naming": { box: IVORY, ribbon: GOLD, knot: "#A9832F" },
  "Thank You": { box: IVORY, ribbon: "#226146", knot: "#174E38" },
};

/**
 * The hero's lineup: Student, Family and Large Family standing on one gold
 * shelf, smallest to largest — the same fixed order as the core row below it.
 */
export function PackageLineupArt({ className }: { className?: string }) {
  const student = new Iso(110, 330, 104, 80, 70);
  const family = new Iso(311, 330, 136, 98, 92);
  const base = new Iso(536, 330, 146, 104, 66);
  const topW = 124;
  const topD = 86;
  const [ax, ay] = base.xy([(base.w - topW) / 2 + topW, (base.d - topD) / 2 + topD, base.h]);
  const upper = new Iso(ax, ay + base.h, topW, topD, 56, base.h);

  return (
    <svg
      viewBox="0 0 640 380"
      className={className}
      role="img"
      aria-label="The Student, Family and Large Family package boxes, smallest to largest"
    >
      <defs>
        <radialGradient id="gpa-lineup-shadow">
          <stop offset="0%" stopColor="#000" stopOpacity={0.42} />
          <stop offset="100%" stopColor="#000" stopOpacity={0} />
        </radialGradient>
        <linearGradient id="gpa-lineup-shelf" x1="0" x2="1">
          <stop offset="0%" stopColor={GOLD} stopOpacity={0} />
          <stop offset="18%" stopColor={GOLD} stopOpacity={0.9} />
          <stop offset="82%" stopColor={GOLD} stopOpacity={0.9} />
          <stop offset="100%" stopColor={GOLD} stopOpacity={0} />
        </linearGradient>
      </defs>
      <ellipse cx={100} cy={333} rx={92} ry={13} fill="url(#gpa-lineup-shadow)" />
      <ellipse cx={295} cy={333} rx={118} ry={15} fill="url(#gpa-lineup-shadow)" />
      <ellipse cx={518} cy={333} rx={126} ry={16} fill="url(#gpa-lineup-shadow)" />
      <rect x={0} y={331} width={640} height={1.2} fill="url(#gpa-lineup-shelf)" />

      <BoxShape box={student} palette={IVORY} lid={12} />
      <FrontLabel box={student} palette={IVORY} word="Student" lid={12} />

      <BoxShape box={family} palette={IVORY} lid={15} />
      <FrontLabel box={family} palette={FOREST} word="Family" lid={15} />

      <BoxShape box={base} palette={IVORY} lid={12} />
      <FrontLabel box={base} palette={FOREST} word="Large Family" lid={12} />
      <BoxShape box={upper} palette={IVORY} lid={11} />

      <Sprig x={22} y={330} scale={0.95} color="#559679" />
      <Sprig x={622} y={330} scale={0.8} color="#559679" />
    </svg>
  );
}

export interface PackageArtProps {
  kind: PackageCategory;
  /** Occasion name — tints the gift box. */
  occasion?: string | null;
  /** The word printed on the label — "Student", "Family". */
  word?: string;
  /** The ground the art sits on; shadows and contrast adapt to it. */
  ground?: "ivory" | "forest";
  className?: string;
  title?: string;
}

export default function PackageArt({
  kind,
  occasion,
  word,
  ground = "ivory",
  className,
  title,
}: PackageArtProps) {
  const dark = ground === "forest";
  const uid = `gpa-${kind}-${(occasion ?? "x").replace(/\W+/g, "")}-${ground}`;
  const sprigColor = dark ? "#559679" : "#2F7A5A";

  let body: React.ReactNode;

  if (kind === "student") {
    const box = new Iso(214, 252, 128, 96, 84);
    body = (
      <>
        <GroundShadow id={`${uid}-sh`} cx={200} cy={254} rx={128} ry={22} dark={dark} />
        <Sprig x={92} y={250} scale={1.05} color={sprigColor} />
        <BoxShape box={box} palette={dark ? IVORY : IVORY} lid={14} />
        <FrontLabel box={box} palette={IVORY} word={word ?? "Student"} lid={14} />
      </>
    );
  } else if (kind === "family") {
    const box = new Iso(216, 262, 156, 112, 102);
    body = (
      <>
        <GroundShadow id={`${uid}-sh`} cx={200} cy={264} rx={150} ry={25} dark={dark} />
        <Sprig x={70} y={258} scale={1.15} color={sprigColor} />
        <BoxShape box={box} palette={dark ? IVORY : FOREST} lid={17} />
        <FrontLabel box={box} palette={dark ? IVORY : FOREST} word={word ?? "Family"} lid={17} />
      </>
    );
  } else if (kind === "large_family") {
    const base = new Iso(214, 268, 166, 118, 76);
    // The upper box sits centred on the lower one's lid.
    const topW = 138;
    const topD = 98;
    const dx = (base.w - topW) / 2;
    const dy = (base.d - topD) / 2;
    const [ax, ay] = base.xy([dx + topW, dy + topD, base.h]);
    const upper = new Iso(ax, ay + base.h, topW, topD, 62, base.h);
    body = (
      <>
        <GroundShadow id={`${uid}-sh`} cx={200} cy={270} rx={158} ry={26} dark={dark} />
        <BoxShape box={base} palette={dark ? IVORY : FOREST} lid={13} />
        <FrontLabel box={base} palette={dark ? IVORY : FOREST} word={word ?? "Large Family"} lid={13} />
        <BoxShape box={upper} palette={dark ? IVORY : FOREST} lid={12} />
        <Sprig x={334} y={262} scale={1.05} color={sprigColor} />
      </>
    );
  } else if (kind === "occasional") {
    const tint = OCCASION_TINT[occasion ?? ""] ?? OCCASION_TINT.Birthday;
    const palette = dark && tint.box === FOREST ? IVORY : tint.box;
    const box = new Iso(206, 258, 120, 112, 92);
    body = (
      <>
        <GroundShadow id={`${uid}-sh`} cx={196} cy={260} rx={126} ry={22} dark={dark} />
        <BoxShape box={box} palette={palette} lid={0} hairline={false} />
        <Ribbon box={box} color={tint.ribbon} />
        <Bow box={box} color={tint.ribbon} knot={tint.knot} />
        <Tag box={box} ink={palette === FOREST ? "#FAF6EC" : "#0F3D2E"} />
      </>
    );
  } else {
    // soup — never public, but the admin preview still needs a picture
    const box = new Iso(214, 252, 128, 110, 70);
    body = (
      <>
        <GroundShadow id={`${uid}-sh`} cx={200} cy={254} rx={128} ry={22} dark={dark} />
        <BoxShape box={box} palette={IVORY} lid={0} hairline={false} />
        <FrontLabel box={box} palette={IVORY} word={word ?? "Soup"} lid={8} />
      </>
    );
  }

  // The canvas is cropped to the drawings' real bounds (boxes, sprigs, bow and
  // tag all fall inside x 44–356, y 4–294 of the 400×300 design grid), so the
  // box fills its frame — it matters most in the narrow phone-card column.
  return (
    <svg
      viewBox="44 4 312 290"
      className={className}
      role="img"
      aria-label={title ?? `Illustration of the ${word ?? kind.replace("_", " ")} package box`}
      preserveAspectRatio="xMidYMid meet"
    >
      {body}
    </svg>
  );
}
