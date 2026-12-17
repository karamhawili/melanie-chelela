import type { NextRequest } from "next/server";
import { isAdminRequest, PRIVATE_NO_STORE } from "@/lib/adminSession";

// Tells the page whether to draw owner-only controls (the PDF export
// button). The public pages are static, so they can't decide that on the
// server per visitor; a client component asks here once per page load.
// Purely a UI hint — every owner-only route checks for itself.
export async function GET(request: NextRequest) {
  const admin = await isAdminRequest(request);
  return Response.json({ admin }, { headers: PRIVATE_NO_STORE });
}
