import { Fragment, type ReactNode } from "react";
import {
  Defs,
  Document,
  Font,
  Image,
  LinearGradient,
  Link,
  Page,
  Rect,
  Stop,
  Svg,
  Text,
  View,
} from "@react-pdf/renderer";
import { extractHero, type HeroContent } from "@/lib/caseStudyHero";
import type {
  BeforeAfterBlock,
  CaseStudyBlock,
  CreditsBlock,
  Fact,
  FullBleedImageBlock,
  FurnitureBlock,
  MaterialsBlock,
  OverviewBlock,
  PlansBlock,
  Plate,
  Project,
  QuotePortraitBlock,
  SiteSettings,
  TextImageBlock,
  TitleLine,
  TwoUpImageBlock,
} from "@/sanity/lib/types";
import type { PortfolioExport, PortfolioProject, PreparedImages } from "./types";

// The portfolio as a PDF: the site's palette and faces on A4 landscape, one
// thing per page. Every case-study block becomes a page of its own, so
// nothing is ever split across a page break and each project starts on a
// fresh sheet. Runs unchanged in the browser (the export button) and in
// Node (a test render); only where fonts and images come from differs.

// --- Fonts ----------------------------------------------------------------

const DISPLAY = "Italiana";
const ITALIC = "Cormorant Garamond";
const SANS = "Space Grotesk";

/**
 * `base` is where the five .woff files live: "/fonts/pdf" in the browser, an
 * absolute directory in Node. Safe to call more than once.
 */
export function registerPortfolioFonts(base: string) {
  Font.register({ family: DISPLAY, src: `${base}/italiana-latin-400-normal.woff` });
  Font.register({
    family: ITALIC,
    fonts: [{ src: `${base}/cormorant-garamond-latin-500-italic.woff`, fontStyle: "italic", fontWeight: 500 }],
  });
  Font.register({
    family: SANS,
    fonts: [
      { src: `${base}/space-grotesk-latin-300-normal.woff`, fontWeight: 300 },
      { src: `${base}/space-grotesk-latin-400-normal.woff`, fontWeight: 400 },
      { src: `${base}/space-grotesk-latin-500-normal.woff`, fontWeight: 500 },
    ],
  });
  // Never hyphenate: a broken word reads as a typo at display size.
  Font.registerHyphenationCallback((word) => [word]);
}

// --- Tokens (src/app/globals.css, with the translucent ones flattened onto
// the ivory page, since a PDF hairline shouldn't depend on blending) --------

const C = {
  bg: "#f1ebdf",
  ink: "#40291a",
  body: "#5f574b",
  dim: "#857c6c",
  meta: "#9a9078",
  gold: "#c9a96a",
  line: "#ddd2be",
  goldRule: "#ddcaa5",
  goldFrame: "#dccba6",
  imageBg: "#cabfa8",
  placeholder: "#e2d9c7",
  shade: "#140f09",
  ivory: "#f1ebdf",
};

// A4 landscape, in points.
const PAGE_W = 841.89;
const PAGE_H = 595.28;
const MARGIN_X = 52;
const FOOTER_H = 38;
const PAD_TOP = 44;
const PAD_BOTTOM = 24;
const CONTENT_W = PAGE_W - MARGIN_X * 2;
const CONTENT_H = PAGE_H - FOOTER_H - PAD_TOP - PAD_BOTTOM;
const HEADER_H = 34;
const GAP = 18;

const T = {
  eyebrow: { fontFamily: SANS, fontWeight: 400, fontSize: 7.2, letterSpacing: 2.2, textTransform: "uppercase" },
  meta: { fontFamily: SANS, fontWeight: 400, fontSize: 6.6, letterSpacing: 1.5, textTransform: "uppercase" },
  body: { fontFamily: SANS, fontWeight: 300, fontSize: 9.4, lineHeight: 1.85, color: C.body },
  display: { fontFamily: DISPLAY, fontWeight: 400, color: C.ink },
} as const;

// --- Small pieces ---------------------------------------------------------

/** Largest box of the given width ÷ height that fits inside maxW × maxH. */
function fitBox(ratio: number, maxW: number, maxH: number) {
  const width = Math.min(maxW, maxH * ratio);
  return { width, height: width / ratio };
}

function parseRatio(value: string | undefined): number | undefined {
  const n = Number(value);
  return value && Number.isFinite(n) && n > 0 ? n : undefined;
}

function joinCaption(plate: Plate): string {
  return [plate.fig, plate.label].filter(Boolean).join("  —  ");
}

/** A fixed frame with the image cover- or contain-fitted inside it. */
function Picture({
  images,
  src,
  width,
  height,
  fit = "cover",
  background = C.imageBg,
}: {
  images: PreparedImages;
  src: string;
  width: number;
  height: number;
  fit?: "cover" | "contain";
  background?: string;
}) {
  const prepared = images.get(src);
  return (
    <View style={{ width, height, backgroundColor: background, overflow: "hidden" }}>
      {/* react-pdf's Image paints into the page; it has no alt to give. */}
      {/* eslint-disable-next-line jsx-a11y/alt-text */}
      {prepared && <Image src={prepared.source} style={{ width, height, objectFit: fit }} />}
    </View>
  );
}

function Eyebrow({
  number,
  label,
  tone = "ink",
}: {
  number?: string;
  label: string;
  tone?: "ink" | "ivory";
}) {
  const ivory = tone === "ivory";
  return (
    <View style={{ flexDirection: "row", alignItems: "center" }}>
      {number ? <Text style={{ ...T.eyebrow, color: C.gold, marginRight: 10 }}>{number}</Text> : null}
      <View style={{ width: 32, height: 0.6, backgroundColor: ivory ? C.gold : C.goldRule, marginRight: 10 }} />
      <Text style={{ ...T.eyebrow, color: ivory ? C.ivory : C.dim, opacity: ivory ? 0.9 : 1 }}>{label}</Text>
    </View>
  );
}

/** An eyebrow with a rule either side, for the centred pages. */
function CentredEyebrow({ label }: { label: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center" }}>
      <View style={{ width: 34, height: 0.6, backgroundColor: C.goldRule, marginRight: 12 }} />
      <Text style={{ ...T.eyebrow, color: C.dim }}>{label}</Text>
      <View style={{ width: 34, height: 0.6, backgroundColor: C.goldRule, marginLeft: 12 }} />
    </View>
  );
}

function FactItem({
  fact,
  tone = "ink",
  width,
  align = "left",
}: {
  fact: Fact;
  tone?: "ink" | "ivory";
  width?: number | string;
  align?: "left" | "center";
}) {
  const ivory = tone === "ivory";
  return (
    // The right padding keeps a long value from running into its neighbour.
    <View style={{ width, marginBottom: 13, paddingRight: align === "left" ? 16 : 0 }}>
      <Text
        style={{
          ...T.meta,
          fontSize: 6.2,
          letterSpacing: 1.6,
          textAlign: align,
          color: ivory ? C.ivory : C.meta,
          opacity: ivory ? 0.62 : 1,
        }}
      >
        {fact.label}
      </Text>
      <Text
        style={{
          fontFamily: SANS,
          fontWeight: 300,
          fontSize: 9.6,
          letterSpacing: 0.2,
          marginTop: 5,
          textAlign: align,
          color: fact.accent ? C.gold : ivory ? C.ivory : C.ink,
        }}
      >
        {fact.value}
      </Text>
    </View>
  );
}

/** Facts two to a row, as the site's fact grids are. */
function FactGrid({ facts, tone }: { facts: Fact[]; tone?: "ink" | "ivory" }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
      {facts.map((fact, i) => (
        <FactItem key={`${fact.label}-${i}`} fact={fact} tone={tone} width="50%" />
      ))}
    </View>
  );
}

const TITLE_SCALE: Record<TitleLine["size"], number> = { small: 0.64, regular: 1, large: 1.3 };

/** A project's display title: one line each, in its own voice, as ProjectName sets it. */
function TitleLines({
  lines,
  size,
  color,
  align = "left",
}: {
  lines: TitleLine[];
  size: number;
  color: string;
  align?: "left" | "center";
}) {
  return (
    <View style={{ alignItems: align === "center" ? "center" : "flex-start" }}>
      {lines.map((line, i) => {
        const italic = line.style === "italic" || line.style === "goldItalic";
        const gold = line.style === "gold" || line.style === "goldItalic";
        const fontSize = size * TITLE_SCALE[line.size] * (italic ? 1.08 : 1);
        return (
          <Text
            key={i}
            style={{
              fontFamily: italic ? ITALIC : DISPLAY,
              fontStyle: italic ? "italic" : "normal",
              fontWeight: italic ? 500 : 400,
              fontSize,
              lineHeight: 1.02,
              textAlign: align,
              color: gold ? C.gold : color,
            }}
          >
            {line.text}
          </Text>
        );
      })}
    </View>
  );
}

/** Display text with one phrase picked out in gold italic. */
function Emphasised({ text, phrase }: { text: string; phrase: string }) {
  const at = phrase ? text.indexOf(phrase) : -1;
  if (at === -1) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <Text style={{ fontFamily: ITALIC, fontStyle: "italic", fontWeight: 500, color: C.gold }}>{phrase}</Text>
      {text.slice(at + phrase.length)}
    </>
  );
}

function SectionHeader({ number, label, meta }: { number?: string; label?: string; meta?: string }) {
  return (
    <View style={{ height: HEADER_H, flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
      {label ? <Eyebrow number={number} label={label} /> : <View />}
      {meta ? <Text style={{ ...T.meta, color: C.meta }}>{meta}</Text> : null}
    </View>
  );
}

function Caption({ children, width }: { children: string; width?: number }) {
  if (!children) return null;
  return <Text style={{ ...T.meta, color: C.meta, marginTop: 9, width }}>{children}</Text>;
}

// --- Page shell -----------------------------------------------------------

interface Running {
  wordmark: string;
  /** Centre of the footer, e.g. "01 — Terra Mare". */
  label: string;
}

function Footer({ running, tone = "ink" }: { running: Running; tone?: "ink" | "ivory" }) {
  const ivory = tone === "ivory";
  const text = { ...T.meta, fontSize: 6.2, flex: 1, color: ivory ? C.ivory : C.meta, opacity: ivory ? 0.7 : 1 } as const;
  return (
    <View
      style={{
        position: "absolute",
        left: MARGIN_X,
        bottom: 0,
        width: CONTENT_W,
        height: FOOTER_H,
        flexDirection: "row",
        alignItems: "center",
        borderTopWidth: ivory ? 0 : 0.6,
        borderTopColor: C.line,
      }}
    >
      <Text style={text}>{running.wordmark}</Text>
      <Text style={{ ...text, textAlign: "center" }}>{running.label}</Text>
      <Text
        style={{ ...text, textAlign: "right" }}
        render={({ pageNumber }) => String(pageNumber).padStart(2, "0")}
      />
    </View>
  );
}

function Sheet({ children, background = C.bg }: { children: ReactNode; background?: string }) {
  return (
    <Page size="A4" orientation="landscape" style={{ backgroundColor: background, color: C.ink }}>
      {children}
    </Page>
  );
}

/** The area inside the margins and above the footer; content is centred in it. */
function Body({ children, align = "center" }: { children: ReactNode; align?: "center" | "flex-start" }) {
  return (
    <View
      style={{
        position: "absolute",
        left: MARGIN_X,
        top: PAD_TOP,
        width: CONTENT_W,
        height: CONTENT_H,
        justifyContent: align,
      }}
    >
      {children}
    </View>
  );
}

// --- Front and back matter --------------------------------------------------

function CoverPage({ settings, year }: { settings: SiteSettings; year: number }) {
  const wordmark = settings.wordmark || "Portfolio";
  return (
    <Sheet>
      <View style={{ position: "absolute", left: 0, top: 0, width: PAGE_W, height: PAGE_H, alignItems: "center", justifyContent: "center" }}>
        <View style={{ marginBottom: 30 }}>
          <CentredEyebrow label="Portfolio" />
        </View>
        <Text style={{ ...T.display, fontSize: 62, lineHeight: 1.05, textAlign: "center" }}>{wordmark}</Text>
        <Text style={{ ...T.eyebrow, color: C.gold, marginTop: 22, letterSpacing: 3 }}>Interior Designer</Text>
      </View>
      <View
        style={{
          position: "absolute",
          left: MARGIN_X,
          bottom: 0,
          width: CONTENT_W,
          height: FOOTER_H + 8,
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <Text style={{ ...T.meta, color: C.meta }}>{settings.footerCoordinates}</Text>
        <Text style={{ ...T.meta, color: C.meta }}>{String(year)}</Text>
      </View>
    </Sheet>
  );
}

interface ContentsEntry {
  project: Project;
  /** Position in the portfolio, "01" up. */
  number: string;
  page: number;
}

const CONTENTS_ROWS_PER_PAGE = 8;

function ContentsPage({ entries, running }: { entries: ContentsEntry[]; running: Running }) {
  return (
    <Sheet>
      <Body align="flex-start">
        <SectionHeader label="Contents" />
        <View style={{ borderTopWidth: 0.6, borderTopColor: C.line }}>
          {entries.map(({ project, number, page }) => (
            <Link key={project.slug} src={`#${destination(project)}`} style={{ textDecoration: "none" }}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  height: 51,
                  borderBottomWidth: 0.6,
                  borderBottomColor: C.line,
                }}
              >
                <Text style={{ ...T.eyebrow, color: C.gold, width: 44 }}>{number}</Text>
                <Text style={{ ...T.display, fontSize: 19, width: 300 }}>{project.name}</Text>
                <Text style={{ ...T.meta, color: C.dim, flex: 1 }}>{project.tag}</Text>
                <Text style={{ ...T.meta, color: C.meta, width: 170 }}>
                  {[project.location, project.year].filter(Boolean).join("  ·  ")}
                </Text>
                <Text style={{ ...T.eyebrow, color: C.ink, width: 30, textAlign: "right", letterSpacing: 1 }}>
                  {String(page).padStart(2, "0")}
                </Text>
              </View>
            </Link>
          ))}
        </View>
      </Body>
      <Footer running={running} />
    </Sheet>
  );
}

function ClosingPage({ settings }: { settings: SiteSettings }) {
  return (
    <Sheet>
      <View style={{ position: "absolute", left: 0, top: 0, width: PAGE_W, height: PAGE_H, alignItems: "center", justifyContent: "center" }}>
        <View style={{ marginBottom: 26 }}>
          <CentredEyebrow label="Inquiries" />
        </View>
        {settings.inquireEmail ? (
          <Link src={`mailto:${settings.inquireEmail}`} style={{ textDecoration: "none" }}>
            <Text style={{ ...T.display, fontSize: 32 }}>{settings.inquireEmail}</Text>
          </Link>
        ) : (
          <Text style={{ ...T.display, fontSize: 32 }}>{settings.wordmark}</Text>
        )}
        {settings.inquireAddress ? (
          <Text style={{ ...T.meta, color: C.meta, marginTop: 20 }}>{settings.inquireAddress}</Text>
        ) : null}
      </View>
      <View
        style={{
          position: "absolute",
          left: MARGIN_X,
          bottom: 0,
          width: CONTENT_W,
          height: FOOTER_H + 8,
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <Text style={{ ...T.meta, color: C.meta }}>{settings.footerCopyright}</Text>
        <Text style={{ ...T.meta, color: C.meta }}>{settings.footerCoordinates}</Text>
      </View>
    </Sheet>
  );
}

// --- Project pages ----------------------------------------------------------

interface PageProps {
  images: PreparedImages;
  running: Running;
}

function destination(project: Project): string {
  return `project-${project.slug}`;
}

/**
 * The opening page: the hero image across the whole sheet with the same
 * dark base the site lays under its hero text, and that text set over it.
 */
function HeroPage({
  project,
  number,
  hero,
  images,
  running,
}: PageProps & { project: Project; number: string; hero: HeroContent }) {
  const prepared = images.get(hero.plate.src);
  // A hair short of the sheet: react-pdf moves anything that is not
  // strictly shorter than the page onto a page of its own. The sliver left
  // at the foot is the sheet's own dark ground, the colour the shade ends on.
  const height = PAGE_H - 0.5;
  return (
    <Sheet background={C.shade}>
      <View id={destination(project)} style={{ position: "absolute", left: 0, top: 0, width: PAGE_W, height, backgroundColor: C.imageBg }}>
        {/* eslint-disable-next-line jsx-a11y/alt-text */}
        {prepared && <Image src={prepared.source} style={{ width: PAGE_W, height, objectFit: "cover" }} />}
      </View>
      <Svg width={PAGE_W} height={height} style={{ position: "absolute", left: 0, top: 0 }}>
        <Defs>
          {/* Top to bottom. x2 is a hair off zero on purpose: react-pdf reads
              an x2 of exactly 0 as "not given" and falls back to 1, which
              turns the shade into a diagonal. */}
          <LinearGradient id="shade" x1={0} y1={0} x2={0.0001} y2={1}>
            <Stop offset="0%" stopColor={C.shade} stopOpacity={0.36} />
            <Stop offset="24%" stopColor={C.shade} stopOpacity={0.05} />
            <Stop offset="46%" stopColor={C.shade} stopOpacity={0.28} />
            <Stop offset="64%" stopColor={C.shade} stopOpacity={0.72} />
            <Stop offset="100%" stopColor={C.shade} stopOpacity={0.92} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={PAGE_W} height={height} fill="url('#shade')" />
      </Svg>
      <View
        style={{
          position: "absolute",
          left: MARGIN_X,
          bottom: FOOTER_H + 22,
          width: CONTENT_W,
          flexDirection: "row",
          alignItems: "flex-end",
        }}
      >
        <View style={{ width: CONTENT_W * 0.56, paddingRight: 40 }}>
          <View style={{ marginBottom: 20 }}>
            <Eyebrow number={number} label={hero.eyebrow} tone="ivory" />
          </View>
          <TitleLines lines={hero.title} size={52} color={C.ivory} />
        </View>
        <View style={{ width: CONTENT_W * 0.44 }}>
          <Text style={{ ...T.body, color: C.ivory, opacity: 0.84, marginBottom: 18 }}>{hero.intro}</Text>
          <View style={{ borderTopWidth: 0.6, borderTopColor: C.ivory, opacity: 0.3 }} />
          <View style={{ paddingTop: 16 }}>
            <FactGrid facts={hero.facts} tone="ivory" />
          </View>
        </View>
      </View>
      <Footer running={running} tone="ivory" />
    </Sheet>
  );
}

/** One image to the edges of the sheet, its caption as the site's chip. */
function FullBleedPage({ block, images, running }: PageProps & { block: FullBleedImageBlock }) {
  const height = PAGE_H - FOOTER_H;
  const caption = joinCaption(block.plate);
  return (
    <Sheet>
      <View style={{ position: "absolute", left: 0, top: 0 }}>
        <Picture images={images} src={block.plate.src} width={PAGE_W} height={height} />
      </View>
      {caption ? (
        <View
          style={{
            position: "absolute",
            left: MARGIN_X,
            bottom: FOOTER_H + 16,
            backgroundColor: "rgba(20, 15, 9, 0.5)",
            borderRadius: 3,
            paddingVertical: 5,
            paddingHorizontal: 9,
          }}
        >
          <Text style={{ ...T.meta, fontSize: 6.2, color: C.ivory }}>{caption}</Text>
        </View>
      ) : null}
      <Footer running={running} />
    </Sheet>
  );
}

function OverviewPage({ block, running }: PageProps & { block: OverviewBlock }) {
  const left = CONTENT_W * 0.36;
  return (
    <Sheet>
      <Body>
        <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
          <View style={{ width: left, paddingRight: 44 }}>
            <Eyebrow number={block.sectionNumber} label={block.eyebrowLabel} />
            <View style={{ marginTop: 26 }}>
              <FactGrid facts={block.facts} />
            </View>
          </View>
          <View style={{ width: CONTENT_W - left }}>
            <Text style={{ ...T.display, fontSize: 25, lineHeight: 1.18 }}>
              <Emphasised text={block.statement} phrase={block.statementEmphasis} />
            </Text>
            {block.body ? <Text style={{ ...T.body, marginTop: 24, maxWidth: 400 }}>{block.body}</Text> : null}
          </View>
        </View>
      </Body>
      <Footer running={running} />
    </Sheet>
  );
}

/** Two plates side by side, sized together so their tops and bottoms align. */
function PairPage({
  header,
  left,
  right,
  leftRatio,
  rightRatio,
  leftCaption,
  rightCaption,
  note,
  images,
  running,
}: PageProps & {
  header: ReactNode;
  left: Plate;
  right: Plate;
  leftRatio: number;
  rightRatio: number;
  leftCaption: string;
  rightCaption: string;
  note?: string;
}) {
  // One shared height: as tall as the page allows, unless that makes the
  // pair wider than the measure.
  const maxH = CONTENT_H - (header ? HEADER_H : 0) - 24 - (note ? 26 : 0);
  const height = Math.min(maxH, (CONTENT_W - GAP) / (leftRatio + rightRatio));
  const leftW = height * leftRatio;
  const rightW = height * rightRatio;

  return (
    <Sheet>
      <Body>
        {header}
        <View style={{ flexDirection: "row", justifyContent: "center" }}>
          <View style={{ marginRight: GAP }}>
            <Picture images={images} src={left.src} width={leftW} height={height} />
            <Caption width={leftW}>{leftCaption}</Caption>
          </View>
          <View>
            <Picture images={images} src={right.src} width={rightW} height={height} />
            <Caption width={rightW}>{rightCaption}</Caption>
          </View>
        </View>
        {note ? <Text style={{ ...T.body, fontSize: 8.6, marginTop: 16, textAlign: "center" }}>{note}</Text> : null}
      </Body>
      <Footer running={running} />
    </Sheet>
  );
}

const DEFAULT_PLATE_RATIO = 1.438;

function TwoUpPage({ block, ...page }: PageProps & { block: TwoUpImageBlock }) {
  const leftRatio = parseRatio(block.leftAspectRatio) ?? DEFAULT_PLATE_RATIO;
  const rightRatio = parseRatio(block.rightAspectRatio) ?? leftRatio;
  const hasHeader = Boolean(block.sectionNumber || block.eyebrowLabel || block.metaLabel);
  return (
    <PairPage
      {...page}
      header={
        hasHeader ? (
          <SectionHeader number={block.sectionNumber} label={block.eyebrowLabel} meta={block.metaLabel} />
        ) : null
      }
      left={block.left}
      right={block.right}
      leftRatio={leftRatio}
      rightRatio={rightRatio}
      leftCaption={joinCaption(block.left)}
      rightCaption={joinCaption(block.right)}
    />
  );
}

/** The site's drag-to-compare slider, laid flat: before on the left, after on the right. */
function BeforeAfterPage({ block, ...page }: PageProps & { block: BeforeAfterBlock }) {
  return (
    <PairPage
      {...page}
      header={<SectionHeader number={block.sectionNumber} label={block.eyebrowLabel} />}
      left={block.before}
      right={block.after}
      leftRatio={DEFAULT_PLATE_RATIO}
      rightRatio={DEFAULT_PLATE_RATIO}
      leftCaption={block.before.label || "Before"}
      rightCaption={block.after.label || "After"}
      note={block.caption}
    />
  );
}

function QuotePortraitPage({ block, images, running }: PageProps & { block: QuotePortraitBlock }) {
  const portrait = fitBox(0.547, 250, CONTENT_H - 24);
  return (
    <Sheet>
      <Body>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Text style={{ ...T.display, fontSize: 31, lineHeight: 1.14, width: CONTENT_W - portrait.width - 70 }}>
            <Emphasised text={block.quote} phrase={block.quoteEmphasis} />
          </Text>
          <View>
            <Picture images={images} src={block.portrait.src} width={portrait.width} height={portrait.height} />
            <Caption width={portrait.width}>{joinCaption(block.portrait)}</Caption>
          </View>
        </View>
      </Body>
      <Footer running={running} />
    </Sheet>
  );
}

function TextImagePage({ block, images, running }: PageProps & { block: TextImageBlock }) {
  const plate = fitBox(0.896, CONTENT_W * 0.54, CONTENT_H - 24);
  return (
    <Sheet>
      <Body>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <View style={{ width: CONTENT_W - plate.width - 64 }}>
            <Eyebrow number={block.sectionNumber} label={block.eyebrowLabel} />
            <Text style={{ ...T.display, fontSize: 26, lineHeight: 1.18, marginTop: 20 }}>{block.heading}</Text>
          </View>
          <View>
            <Picture images={images} src={block.plate.src} width={plate.width} height={plate.height} />
            <Caption width={plate.width}>{joinCaption(block.plate)}</Caption>
          </View>
        </View>
      </Body>
      <Footer running={running} />
    </Sheet>
  );
}

// Proportions a drawing frame falls back to when nothing says otherwise —
// the same per-count defaults the site uses.
const PLAN_DEFAULT_RATIO: Record<number, number> = { 1: 1.7, 2: 1.3, 3: 1, 4: 0.95 };
const PLAN_CAPTION_H = 27;

/**
 * Drawings are never cropped: each frame takes its drawing's own proportions.
 * Three or four of them are set in one row or two, whichever draws them larger.
 */
function PlansPage({ block, images, running }: PageProps & { block: PlansBlock }) {
  const plans = block.plans.slice(0, 4);
  const count = plans.length;
  const hasHeader = Boolean(block.sectionNumber || block.eyebrowLabel || block.metaLabel);
  const override = parseRatio(block.aspectRatio);
  const ratios = plans.map(
    (plan) => override ?? plan.aspectRatio ?? images.get(plan.src)?.ratio ?? PLAN_DEFAULT_RATIO[count] ?? 1.3
  );

  const maxW = count === 1 ? CONTENT_W * 0.86 : CONTENT_W;
  const maxH = CONTENT_H - (hasHeader ? HEADER_H : 0);

  const layouts = (count >= 3 ? [1, 2] : [1]).map((rows) => {
    const columns = Math.ceil(count / rows);
    const cellW = (maxW - GAP * (columns - 1)) / columns;
    const cellH = (maxH - GAP * (rows - 1)) / rows - PLAN_CAPTION_H;
    const boxes = ratios.map((ratio) => fitBox(ratio, cellW, cellH));
    return { columns, cellW, boxes, area: boxes.reduce((sum, box) => sum + box.width * box.height, 0) };
  });
  const layout = layouts.reduce((best, next) => (next.area > best.area ? next : best));

  const rows: number[][] = [];
  for (let i = 0; i < count; i += layout.columns) {
    rows.push(plans.slice(i, i + layout.columns).map((_, j) => i + j));
  }

  return (
    <Sheet>
      <Body>
        {hasHeader ? (
          <SectionHeader number={block.sectionNumber} label={block.eyebrowLabel} meta={block.metaLabel} />
        ) : null}
        {rows.map((row, r) => (
          <View
            key={r}
            style={{ flexDirection: "row", justifyContent: "center", alignItems: "flex-end", marginTop: r === 0 ? 0 : GAP }}
          >
            {row.map((index, c) => {
              const plan = plans[index];
              const box = layout.boxes[index];
              return (
                <View key={index} style={{ width: layout.cellW, marginLeft: c === 0 ? 0 : GAP, alignItems: "center" }}>
                  <View style={{ width: box.width, borderWidth: 0.6, borderColor: C.goldFrame }}>
                    <Picture images={images} src={plan.src} width={box.width - 1.2} height={box.height} fit="contain" background={C.bg} />
                    <View
                      style={{
                        height: PLAN_CAPTION_H - 1.2,
                        flexDirection: "row",
                        justifyContent: "space-between",
                        alignItems: "center",
                        paddingHorizontal: 10,
                        borderTopWidth: 0.6,
                        borderTopColor: C.goldFrame,
                      }}
                    >
                      <Text style={{ ...T.meta, fontSize: 6.2, color: C.meta }}>{plan.label}</Text>
                      <Text style={{ ...T.meta, fontSize: 6.2, color: C.gold }}>{plan.fig}</Text>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        ))}
      </Body>
      <Footer running={running} />
    </Sheet>
  );
}

// --- Materials & Furniture ----------------------------------------------------
//
// The site's collages: up to six items on a 3:2 canvas, three columns whose
// baselines are offset a little from their neighbours. Positions are the
// site's own (x / y / w in % of the canvas, r the image's proportions), with
// the second row lowered slightly where the PDF prints a caption the site
// only shows on hover.

interface CollageSlot {
  x: number;
  y: number;
  w: number;
  r: number;
}

const COLLAGE_W = 640;
const COLLAGE_H = COLLAGE_W / 1.5;

const MATERIAL_SLOTS: CollageSlot[] = [
  { x: 4, y: 2, w: 26, r: 1 },
  { x: 37, y: 0, w: 26, r: 0.9 },
  { x: 70, y: 6, w: 26, r: 1.25 },
  { x: 4, y: 54, w: 26, r: 1 },
  { x: 37, y: 57, w: 26, r: 1.25 },
  { x: 70, y: 50, w: 26, r: 1 },
];

const FURNITURE_SLOTS: CollageSlot[] = [
  { x: 4, y: 2, w: 26, r: 0.8 },
  { x: 37, y: 8, w: 26, r: 1 },
  { x: 70, y: 0, w: 26, r: 0.75 },
  { x: 4, y: 62, w: 26, r: 1.25 },
  { x: 37, y: 58, w: 26, r: 1 },
  { x: 70, y: 64, w: 26, r: 1.25 },
];

const COLLAGE_CAPTION_H = 34;

function Collage({
  slots,
  count,
  label,
  running,
  children,
}: {
  slots: CollageSlot[];
  count: number;
  label: string;
  running: Running;
  children: (index: number, box: { width: number; height: number }) => ReactNode;
}) {
  const placed = slots.slice(0, count).map((slot) => {
    const width = (slot.w / 100) * COLLAGE_W;
    return { left: (slot.x / 100) * COLLAGE_W, top: (slot.y / 100) * COLLAGE_H, width, height: width / slot.r };
  });
  // Only as tall as what's on it, so a half-filled collage still sits centred.
  const height = Math.max(...placed.map((box) => box.top + box.height + COLLAGE_CAPTION_H));

  return (
    <Sheet>
      <Body>
        <SectionHeader label={label} />
        <View style={{ width: COLLAGE_W, height, alignSelf: "center" }}>
          {placed.map((box, i) => (
            <View key={i} style={{ position: "absolute", left: box.left, top: box.top, width: box.width }}>
              {children(i, box)}
            </View>
          ))}
        </View>
      </Body>
      <Footer running={running} />
    </Sheet>
  );
}

const CSS_COLOUR = /#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)/i;

/** A flat colour for a swatch. A CSS gradient can't be drawn here, so it gives its first stop. */
function swatchColour(tone: string | undefined): string {
  if (!tone) return C.placeholder;
  if (!tone.includes("gradient")) return tone;
  return tone.match(CSS_COLOUR)?.[0] ?? C.placeholder;
}

function MaterialsPage({ block, images, running }: PageProps & { block: MaterialsBlock }) {
  const items = block.items.slice(0, MATERIAL_SLOTS.length);
  return (
    <Collage slots={MATERIAL_SLOTS} count={items.length} label="Materials" running={running}>
      {(i, box) => {
        const material = items[i];
        const pad = 5;
        const inner = { width: box.width - pad * 2 - 1.2, height: box.height - pad * 2 - 1.2 };
        return (
          <>
            <View style={{ width: box.width, height: box.height, borderWidth: 0.6, borderColor: C.goldFrame, padding: pad }}>
              {material.image ? (
                <Picture images={images} src={material.image.src} background={C.placeholder} {...inner} />
              ) : (
                <View style={{ ...inner, backgroundColor: swatchColour(material.tone) }} />
              )}
            </View>
            <View style={{ flexDirection: "row", alignItems: "flex-end", marginTop: 8 }}>
              {material.code ? (
                <Text style={{ ...T.meta, fontSize: 6, color: C.gold, marginRight: 7, marginBottom: 1 }}>{material.code}</Text>
              ) : null}
              <Text style={{ fontFamily: SANS, fontWeight: 300, fontSize: 8.8, color: C.ink }}>{material.name}</Text>
            </View>
            {material.finish ? (
              <Text style={{ ...T.meta, fontSize: 6, color: C.meta, marginTop: 4 }}>{material.finish}</Text>
            ) : null}
          </>
        );
      }}
    </Collage>
  );
}

function FurniturePage({ block, images, running }: PageProps & { block: FurnitureBlock }) {
  const pieces = block.pieces.slice(0, FURNITURE_SLOTS.length);
  return (
    <Collage slots={FURNITURE_SLOTS} count={pieces.length} label="Furniture" running={running}>
      {(i, box) => {
        const piece = pieces[i];
        // On the site a piece names itself only on hover; print has no hover.
        const credit = [piece.designer, piece.maker].filter(Boolean).join("  ·  ");
        return (
          <>
            <Picture images={images} src={piece.image.src} width={box.width} height={box.height} />
            <Text style={{ fontFamily: SANS, fontWeight: 300, fontSize: 8.8, color: C.ink, marginTop: 8 }}>{piece.name}</Text>
            {credit ? <Text style={{ ...T.meta, fontSize: 6, color: C.meta, marginTop: 4 }}>{credit}</Text> : null}
          </>
        );
      }}
    </Collage>
  );
}

/**
 * Credits close a project, and on their own they are a few short lines, so
 * the page is set as a colophon: the project's name once more, centred, with
 * the credits beneath it.
 */
function CreditsPage({ block, title, running }: PageProps & { block: CreditsBlock; title: TitleLine[] }) {
  return (
    <Sheet>
      <Body>
        <View style={{ alignItems: "center" }}>
          <CentredEyebrow label={block.eyebrowLabel || "Credits"} />
          <View style={{ marginTop: 26 }}>
            <TitleLines lines={title} size={36} color={C.ink} align="center" />
          </View>
          <View style={{ width: 34, height: 0.6, backgroundColor: C.gold, marginTop: 26, marginBottom: 28 }} />
          <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", maxWidth: CONTENT_W * 0.86 }}>
            {block.credits.map((credit, i) => (
              <View key={`${credit.label}-${i}`} style={{ marginHorizontal: 26, maxWidth: 220 }}>
                <FactItem fact={credit} align="center" />
              </View>
            ))}
          </View>
        </View>
      </Body>
      <Footer running={running} />
    </Sheet>
  );
}

// --- Assembly ---------------------------------------------------------------

/** A block's page, or null when it has nothing to print (an emptied draft block, say). */
function blockPage(block: CaseStudyBlock, page: PageProps, title: TitleLine[]): ReactNode {
  switch (block._type) {
    case "fullBleedImage":
      return block.plate.src ? <FullBleedPage block={block} {...page} /> : null;
    case "overviewBlock":
      return block.statement || block.body || block.facts.length > 0 ? <OverviewPage block={block} {...page} /> : null;
    case "beforeAfterBlock":
      return block.before.src && block.after.src ? <BeforeAfterPage block={block} {...page} /> : null;
    case "twoUpImageBlock":
      return block.left.src && block.right.src ? <TwoUpPage block={block} {...page} /> : null;
    case "quotePortraitBlock":
      return block.quote ? <QuotePortraitPage block={block} {...page} /> : null;
    case "textImageBlock":
      return block.plate.src || block.heading ? <TextImagePage block={block} {...page} /> : null;
    case "plansBlock":
      return block.plans.length > 0 ? <PlansPage block={block} {...page} /> : null;
    case "materialsBlock":
      return block.items.length > 0 ? <MaterialsPage block={block} {...page} /> : null;
    case "furnitureBlock":
      return block.pieces.length > 0 ? <FurniturePage block={block} {...page} /> : null;
    case "creditsBlock":
      return block.credits.length > 0 ? <CreditsPage block={block} title={title} {...page} /> : null;
    default:
      // The hero block is consumed by extractHero(); nothing else reaches here.
      return null;
  }
}

/**
 * A project's pages in order: the hero, then one page per case-study block.
 *
 * `number` is the project's place in this document. The site's own number
 * comes from the editor's Order field, which two projects can share; a
 * printed contents page can't.
 */
function projectPages(
  { project, blocks }: PortfolioProject,
  number: string,
  images: PreparedImages,
  wordmark: string
): ReactNode[] {
  const running: Running = { wordmark, label: `${number}  —  ${project.name}` };
  const page: PageProps = { images, running };
  const { hero, rest } = extractHero(project, blocks);

  const pages: ReactNode[] = [<HeroPage key="hero" project={project} number={number} hero={hero} {...page} />];
  for (const block of rest) {
    const node = blockPage(block, page, hero.title);
    if (node) pages.push(<Fragment key={block._key}>{node}</Fragment>);
  }
  return pages;
}

interface PortfolioDocumentProps {
  data: PortfolioExport;
  images: PreparedImages;
  /** Printed on the cover. */
  year: number;
}

export default function PortfolioDocument({ data, images, year }: PortfolioDocumentProps) {
  const { settings, projects } = data;
  const wordmark = settings.wordmark || "Portfolio";

  const sections = projects.map((entry, i) => {
    const number = String(i + 1).padStart(2, "0");
    return { entry, number, pages: projectPages(entry, number, images, wordmark) };
  });

  // Every page is laid out by hand, so the page a project opens on is known
  // before anything is rendered: cover, contents, then the projects in order.
  const contentsPages = Math.max(1, Math.ceil(projects.length / CONTENTS_ROWS_PER_PAGE));
  const firstProjectPage = 1 + contentsPages + 1;
  const entries: ContentsEntry[] = sections.map(({ entry, number }, i) => ({
    project: entry.project,
    number,
    page: firstProjectPage + sections.slice(0, i).reduce((sum, section) => sum + section.pages.length, 0),
  }));

  const contentsRunning: Running = { wordmark, label: "Contents" };

  return (
    <Document title={`${wordmark} — Portfolio`} author={wordmark} subject="Portfolio" creator={wordmark}>
      <CoverPage settings={settings} year={year} />
      {Array.from({ length: contentsPages }, (_, i) => (
        <ContentsPage
          key={i}
          running={contentsRunning}
          entries={entries.slice(i * CONTENTS_ROWS_PER_PAGE, (i + 1) * CONTENTS_ROWS_PER_PAGE)}
        />
      ))}
      {sections.map(({ entry, pages }) => (
        <Fragment key={entry.project.slug}>{pages}</Fragment>
      ))}
      <ClosingPage settings={settings} />
    </Document>
  );
}
