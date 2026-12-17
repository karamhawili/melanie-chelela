import { extractHero } from "@/lib/caseStudyHero";
import type { ImageSlot, PortfolioExport } from "./types";

/** One image the PDF will draw, and how much of the page it gets. */
export interface ImageRequest {
  src: string;
  slot: ImageSlot;
  /** A "pdf" is a plan uploaded as a PDF: it has to be rasterised first. */
  kind: "image" | "pdf";
}

const SLOT_RANK: Record<ImageSlot, number> = { small: 0, half: 1, plan: 2, full: 3 };

/**
 * Every image the export draws, each once. Mirrors what PortfolioDocument
 * renders: the hero plate is taken from the block it consumes, and an image
 * used in two places is fetched at the larger of its two sizes.
 */
export function collectImageRequests(data: PortfolioExport): ImageRequest[] {
  const bySrc = new Map<string, ImageRequest>();

  const add = (src: string | undefined, slot: ImageSlot, kind: ImageRequest["kind"] = "image") => {
    if (!src) return;
    const known = bySrc.get(src);
    if (!known || SLOT_RANK[slot] > SLOT_RANK[known.slot]) bySrc.set(src, { src, slot, kind });
  };

  for (const { project, blocks } of data.projects) {
    const { hero, rest } = extractHero(project, blocks);
    add(hero.plate.src, "full");

    for (const block of rest) {
      switch (block._type) {
        case "fullBleedImage":
          add(block.plate.src, "full");
          break;
        case "beforeAfterBlock":
          add(block.before.src, "half");
          add(block.after.src, "half");
          break;
        case "twoUpImageBlock":
          add(block.left.src, "half");
          add(block.right.src, "half");
          break;
        case "quotePortraitBlock":
          add(block.portrait.src, "half");
          break;
        case "textImageBlock":
          add(block.plate.src, "half");
          break;
        case "plansBlock":
          for (const plan of block.plans) add(plan.src, "plan", plan.kind);
          break;
        case "materialsBlock":
          for (const item of block.items) add(item.image?.src, "small");
          break;
        case "furnitureBlock":
          for (const piece of block.pieces) add(piece.image.src, "small");
          break;
        default:
          // Hero, overview and credits carry no images of their own.
          break;
      }
    }
  }

  return [...bySrc.values()];
}
