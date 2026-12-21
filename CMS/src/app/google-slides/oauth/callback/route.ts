import { NextRequest, NextResponse } from "next/server";
import { resolveSafePublicOrigin } from "@/lib/oauth-origin";

export const dynamic = "force-dynamic";


export async function GET(req: NextRequest) {
  const origin = resolveSafePublicOrigin(req);
  const target = new URL(`/api/integrations/productivity/google-slides/oauth/callback${req.nextUrl.search}`, origin);
  return NextResponse.redirect(target, 307);
}
