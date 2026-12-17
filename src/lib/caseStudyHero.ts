import type { CaseStudyBlock, Fact, Plate, Project, TitleLine } from "@/sanity/lib/types";

// Shared by the case study page and the PDF export, so a project opens the
// same way in both.

export interface HeroContent {
  eyebrow: string;
  title: TitleLine[];
  intro: string;
  facts: Fact[];
  plate: Plate;
}

/**
 * The hero is the case study's opening image with its text set over it. The
 * `caseStudyHero` block supplies the text; the `fullBleedImage` that follows
 * it (the opening plate in every case study so far) supplies the image and
 * is consumed, so it isn't drawn a second time below. A project without a
 * case study yet builds the same hero from its card fields.
 *
 * The title is the project's Display title. A hero block from before that
 * field existed may still carry its own two lines; they're used only when
 * the project has no Display title of its own.
 */
export function extractHero(project: Project, blocks: CaseStudyBlock[]): { hero: HeroContent; rest: CaseStudyBlock[] } {
  const heroIndex = blocks.findIndex((b) => b._type === "caseStudyHero");
  const cardPlate: Plate = { src: project.image, alt: project.name, fig: "", label: project.caption };

  if (heroIndex === -1) {
    return {
      hero: {
        eyebrow: project.tag,
        title: project.titleLines,
        intro: project.description,
        facts: [
          { label: "Location", value: project.location },
          { label: "Area", value: project.area },
          { label: "Year", value: project.year, accent: true },
        ],
        plate: cardPlate,
      },
      rest: blocks,
    };
  }

  const heroBlock = blocks[heroIndex];
  if (heroBlock._type !== "caseStudyHero") throw new Error("unreachable");
  const following = blocks[heroIndex + 1];
  const openingPlate = following?._type === "fullBleedImage" ? following : null;

  const rest = blocks.filter((b, i) => i !== heroIndex && (openingPlate === null || i !== heroIndex + 1));

  const legacyTitle: TitleLine[] = [];
  if (heroBlock.titleLine1) legacyTitle.push({ text: heroBlock.titleLine1, style: "regular", size: "regular" });
  if (heroBlock.titleLine2) legacyTitle.push({ text: heroBlock.titleLine2, style: "gold", size: "regular" });

  return {
    hero: {
      eyebrow: heroBlock.eyebrow,
      title: !project.hasDisplayTitle && legacyTitle.length > 0 ? legacyTitle : project.titleLines,
      intro: heroBlock.intro,
      facts: heroBlock.facts,
      plate: openingPlate ? openingPlate.plate : cardPlate,
    },
    rest,
  };
}
