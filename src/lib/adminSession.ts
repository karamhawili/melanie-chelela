import type { NextRequest } from "next/server";
import { GATE_COOKIE_NAME, parseGateCookie } from "@/lib/siteGate";
import { isMasterFingerprint } from "@/lib/siteAccess";

// "Admin" is the site owner: a visitor whose gate cookie was issued by the
// master password (the /enter form), as opposed to a guest invite link.
// Shared by every /api/admin route so none of them can check it differently.
export async function isAdminRequest(request: NextRequest): Promise<boolean> {
  const cookie = parseGateCookie(
    request.cookies.get(GATE_COOKIE_NAME)?.value,
    process.env.SITE_PASSWORD_SECRET
  );
  if (!cookie) return false;
  return isMasterFingerprint(cookie.passwordFingerprint);
}

// Never cached by a browser or a CDN: the answer depends on the cookie.
export const PRIVATE_NO_STORE = { "Cache-Control": "private, no-store" } as const;
