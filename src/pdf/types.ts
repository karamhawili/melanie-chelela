import type { CaseStudyBlock, Project, SiteSettings } from "@/sanity/lib/types";

/** One project as the export carries it: the card fields plus its case study. */
export interface PortfolioProject {
  project: Project;
  blocks: CaseStudyBlock[];
}

/** The payload of GET /api/admin/portfolio. */
export interface PortfolioExport {
  settings: SiteSettings;
  projects: PortfolioProject[];
}

/**
 * How large an image is drawn on the page, which decides how many pixels
 * are worth fetching for it: `full` spans the page, `half` a column,
 * `small` a collage tile, and `plan` is a line drawing that has to stay
 * crisp at any size.
 */
export type ImageSlot = "full" | "half" | "small" | "plan";

/**
 * An image ready for the PDF. `source` is whatever react-pdf can read: a
 * Blob in the browser, a file path in a Node render.
 */
export interface PreparedImage {
  source: Blob | string;
  /** Width ÷ height, when it was measured along the way. */
  ratio?: number;
}

/** Prepared images, keyed by the `src` the content refers to them by. */
export type PreparedImages = ReadonlyMap<string, PreparedImage>;
