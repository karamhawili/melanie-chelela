import type { NextRequest } from "next/server";
import { isAdminRequest, PRIVATE_NO_STORE } from "@/lib/adminSession";
import { client } from "@/sanity/lib/client";
import { PORTFOLIO_EXPORT_QUERY } from "@/sanity/lib/queries";
import {
  toCaseStudyBlocks,
  toProject,
  toSiteSettings,
  type RawProject,
  type RawSiteSettings,
} from "@/sanity/lib/adapters";
import type { PortfolioExport } from "@/pdf/types";

// Everything the PDF export needs, in one request: every published project
// with its full case study, in site order, already in the shapes the pages
// render from. Owner only.
export async function GET(request: NextRequest) {
  if (!(await isAdminRequest(request))) {
    return Response.json({ error: "Forbidden" }, { status: 403, headers: PRIVATE_NO_STORE });
  }

  // Straight from the API rather than the CDN, so an export made right
  // after publishing never carries the previous version.
  const { projects, settings } = await client
    .withConfig({ useCdn: false })
    .fetch<{ projects: RawProject[]; settings: RawSiteSettings | null }>(
      PORTFOLIO_EXPORT_QUERY,
      {},
      { perspective: "published", cache: "no-store" }
    );

  const body: PortfolioExport = {
    settings: toSiteSettings(settings ?? {}),
    projects: projects.map((raw) => ({
      project: toProject(raw),
      blocks: toCaseStudyBlocks(raw.pageBuilder),
    })),
  };

  return Response.json(body, { headers: PRIVATE_NO_STORE });
}
