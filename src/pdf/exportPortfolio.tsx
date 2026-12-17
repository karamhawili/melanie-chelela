import { pdf } from "@react-pdf/renderer";
import { fitCanvasScale, loadPdfDocument } from "@/lib/pdf";
import PortfolioDocument, { registerPortfolioFonts } from "./PortfolioDocument";
import { collectImageRequests, type ImageRequest } from "./images";
import type { ImageSlot, PortfolioExport, PreparedImage } from "./types";

// The owner's PDF export, start to finish, in the browser: fetch the
// portfolio, fetch every image at the size it will be printed, lay the
// document out and hand the file to the browser as a download.
//
// Only ever loaded on demand (the export button imports it on click), so
// react-pdf's ~500 KB never reaches a visitor.

export type ExportProgress =
  | { phase: "content" }
  | { phase: "images"; done: number; total: number }
  | { phase: "composing" };

export interface ExportResult {
  /** Images that could not be fetched; their frames are left empty. */
  missingImages: number;
}

const SANITY_IMAGE_ORIGIN = "https://cdn.sanity.io/images/";
const PAGE_IVORY = "#f1ebdf";

// Pixels across for each slot. A4 landscape is 11.7in wide, so a full-page
// image at 2000px prints at about 170 dpi — sharp on screen and on paper
// without the file running to hundreds of megabytes.
const SLOT_WIDTH: Record<ImageSlot, number> = { full: 2000, half: 1300, small: 720, plan: 2000 };
// Drawings get a gentler JPEG: compression shows first on thin lines.
const SLOT_QUALITY: Record<ImageSlot, number> = { full: 74, half: 74, small: 72, plan: 86 };

const CONCURRENT_FETCHES = 4;

function sizedUrl(src: string, slot: ImageSlot): string {
  // Anything not on Sanity's image CDN has no transform API; take it as it is.
  if (!src.startsWith(SANITY_IMAGE_ORIGIN)) return src;

  const url = new URL(src);
  url.searchParams.set("w", String(SLOT_WIDTH[slot]));
  url.searchParams.set("fit", "max");
  // react-pdf reads JPEG and PNG only, so the format is forced rather than
  // negotiated; a transparent PNG is flattened onto the page colour.
  url.searchParams.set("fm", "jpg");
  url.searchParams.set("bg", PAGE_IVORY.slice(1));
  url.searchParams.set("q", String(SLOT_QUALITY[slot]));
  return url.href;
}

function canvasToJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Canvas export failed"))), "image/jpeg", quality);
  });
}

/** Re-encodes a format react-pdf can't read (WebP, AVIF) as a JPEG on the page colour. */
async function toJpeg(blob: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(blob);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("No 2D canvas context");
    context.fillStyle = PAGE_IVORY;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0);
    return await canvasToJpeg(canvas, 0.86);
  } finally {
    bitmap.close();
  }
}

async function fetchImage({ src, slot }: ImageRequest): Promise<PreparedImage> {
  const res = await fetch(sizedUrl(src, slot));
  if (!res.ok) throw new Error(`Image request failed: ${res.status}`);
  const blob = await res.blob();
  const readable = blob.type === "image/jpeg" || blob.type === "image/png";
  return { source: readable ? blob : await toJpeg(blob) };
}

/**
 * A plan uploaded as a PDF: page one drawn to a canvas with the same pdf.js
 * setup the site's plan frames use, on the page colour so it sits on the
 * sheet the way a transparent drawing does on the site.
 */
async function rasterisePlan({ src, slot }: ImageRequest): Promise<PreparedImage> {
  const doc = await loadPdfDocument(src);
  const page = await doc.getPage(1);
  const base = page.getViewport({ scale: 1 });
  const scale = fitCanvasScale(SLOT_WIDTH[slot] / Math.max(base.width, base.height), base.width, base.height);
  const viewport = page.getViewport({ scale });

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("No 2D canvas context");

  await page.render({ canvas, canvasContext: context, viewport, background: PAGE_IVORY }).promise;
  return { source: await canvasToJpeg(canvas, 0.9), ratio: base.width / base.height };
}

async function prepareImages(
  requests: ImageRequest[],
  onProgress: (done: number) => void
): Promise<{ images: Map<string, PreparedImage>; missing: number }> {
  const images = new Map<string, PreparedImage>();
  let next = 0;
  let done = 0;
  let missing = 0;

  const worker = async () => {
    while (next < requests.length) {
      const request = requests[next++];
      try {
        images.set(request.src, await (request.kind === "pdf" ? rasterisePlan(request) : fetchImage(request)));
      } catch (error) {
        // One unreachable image shouldn't cost the owner the whole export;
        // its frame prints empty and the button says how many were missed.
        console.error(`Could not prepare ${request.src}`, error);
        missing++;
      }
      onProgress(++done);
    }
  };

  await Promise.all(Array.from({ length: Math.min(CONCURRENT_FETCHES, requests.length) }, worker));
  return { images, missing };
}

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Give the browser time to start reading the blob before it is released.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function fileName(wordmark: string, year: number): string {
  const slug = wordmark.trim().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
  return `${slug || "Portfolio"}-Portfolio-${year}.pdf`;
}

export async function exportPortfolio(onProgress: (progress: ExportProgress) => void): Promise<ExportResult> {
  onProgress({ phase: "content" });
  const res = await fetch("/api/admin/portfolio", { cache: "no-store" });
  // A lapsed session is redirected to the gate, which answers with HTML.
  if (!res.ok || !res.headers.get("content-type")?.includes("application/json")) {
    throw new Error(`Portfolio request failed: ${res.status}`);
  }
  const data = (await res.json()) as PortfolioExport;

  const requests = collectImageRequests(data);
  onProgress({ phase: "images", done: 0, total: requests.length });
  const { images, missing } = await prepareImages(requests, (done) =>
    onProgress({ phase: "images", done, total: requests.length })
  );

  onProgress({ phase: "composing" });
  registerPortfolioFonts("/fonts/pdf");
  const year = new Date().getFullYear();
  const blob = await pdf(<PortfolioDocument data={data} images={images} year={year} />).toBlob();

  download(blob, fileName(data.settings.wordmark, year));
  return { missingImages: missing };
}
