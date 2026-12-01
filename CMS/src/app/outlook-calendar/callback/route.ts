import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function resolvePublicOrigin(req: NextRequest): string {
  const fwdHost = req.headers.get("x-forwarded-host");
  const fwdProto = req.headers.get("x-forwarded-proto") || "https";
  if (fwdHost) return `${fwdProto}://${fwdHost.split(",")[0].trim()}`;
  return req.nextUrl.origin;
}

export async function GET(req: NextRequest) {
  const origin = resolvePublicOrigin(req);
  const target = new URL(`/api/integrations/productivity/outlook-calendar/oauth/callback${req.nextUrl.search}`, origin);
  return NextResponse.redirect(target, 307);
}
