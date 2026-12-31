import { Request } from "express";
import { rawPrisma as prisma } from "../prisma";

export interface ParsedUserAgent {
  browser_name: string;
  os_name: string;
  device_type: string;
  referrer_host?: string | null;
  referrer_path?: string | null;
}

export function parseUserAgent(userAgentHeader: string | undefined): { browser_name: string; os_name: string; device_type: string } {
  const ua = userAgentHeader || "";
  let browser_name = "Unknown Browser";
  let os_name = "Unknown OS";
  let device_type = "desktop";

  // Device detection
  if (/mobile/i.test(ua)) {
    device_type = "mobile";
  } else if (/tablet|ipad/i.test(ua)) {
    device_type = "tablet";
  }

  // OS detection
  if (/windows/i.test(ua)) os_name = "Windows";
  else if (/macintosh|mac os x/i.test(ua)) os_name = "macOS";
  else if (/android/i.test(ua)) os_name = "Android";
  else if (/iphone|ipad|ipod/i.test(ua)) os_name = "iOS";
  else if (/linux/i.test(ua)) os_name = "Linux";

  // Browser detection
  if (/edg/i.test(ua)) browser_name = "Microsoft Edge";
  else if (/chrome|crios/i.test(ua) && !/opr|opera/i.test(ua)) browser_name = "Google Chrome";
  else if (/firefox|fxios/i.test(ua)) browser_name = "Mozilla Firefox";
  else if (/safari/i.test(ua) && !/chrome/i.test(ua)) browser_name = "Apple Safari";
  else if (/opr|opera/i.test(ua)) browser_name = "Opera";

  return { browser_name, os_name, device_type };
}

export interface DeviceRiskAssessment {
  isReturningUser: boolean;
  isNewDevice: boolean;
  fingerprint: string;
}

/**
 * Pure detector for suspicious new-device sign-ins on returning accounts.
 * Compares `(browser_name, os_name, country)` against recent login history entries.
 */
export function detectSuspiciousNewDevice(
  priorEntries: Array<{ details?: string | null }>,
  current: { browser_name: string; os_name: string; country: string }
): DeviceRiskAssessment {
  const normalize = (v?: string | null) => String(v || "Unknown").trim().toLowerCase() || "unknown";
  const currentFp = `${normalize(current.browser_name)}|${normalize(current.os_name)}|${normalize(current.country)}`;

  if (!Array.isArray(priorEntries) || priorEntries.length === 0) {
    return { isReturningUser: false, isNewDevice: false, fingerprint: currentFp };
  }

  for (const row of priorEntries) {
    if (!row?.details) continue;
    try {
      const parsed = typeof row.details === "string" ? JSON.parse(row.details) : row.details;
      const priorCountry =
        parsed?.country ||
        (typeof parsed?.location === "string" && parsed.location.includes(",")
          ? parsed.location.split(",").pop()?.trim()
          : parsed?.location) ||
        "Unknown";
      const priorFp = `${normalize(parsed?.browser_name)}|${normalize(parsed?.os_name)}|${normalize(priorCountry)}`;
      if (priorFp === currentFp) {
        return { isReturningUser: true, isNewDevice: false, fingerprint: currentFp };
      }
    } catch {
      continue;
    }
  }

  return { isReturningUser: true, isNewDevice: true, fingerprint: currentFp };
}

export async function recordLoginHistory(req: Request, userId: string, createdBy?: string): Promise<any> {
  try {
    const rawIp =
      (req.headers["cf-connecting-ip"] as string) ||
      (req.headers["x-forwarded-for"] as string) ||
      (req.headers["x-real-ip"] as string) ||
      req.ip ||
      req.socket.remoteAddress ||
      "127.0.0.1";
    const ip = rawIp.split(",")[0].trim().replace(/^::ffff:/, "").replace(/^::1$/, "127.0.0.1");

    const acceptLang = String(req.headers["accept-language"] || "en").split(",")[0].split("-")[0].trim().toLowerCase() || "en";
    const city = String(req.headers["x-vercel-ip-city"] || req.headers["cf-ipcity"] || "").trim();
    const country = String(req.headers["x-vercel-ip-country"] || req.headers["cf-ipcountry"] || "").trim() || "Unknown";
    const location = [city, country !== "Unknown" ? country : ""].filter(Boolean).join(", ") || "Unknown";

    const referrerHeader = (req.headers["referer"] as string) || "";
    let referrer_host: string | null = null;
    let referrer_path: string | null = null;
    if (referrerHeader) {
      try {
        const parsedUrl = new URL(referrerHeader);
        referrer_host = parsedUrl.host;
        referrer_path = parsedUrl.pathname;
      } catch {}
    }

    const { browser_name, os_name, device_type } = parseUserAgent(req.headers["user-agent"]);

    let risk: DeviceRiskAssessment = {
      isReturningUser: false,
      isNewDevice: false,
      fingerprint: `${browser_name}|${os_name}|${country}`.toLowerCase(),
    };
    try {
      if (typeof (prisma as any)?.loginHistory?.findMany === "function") {
        const prior = await prisma.loginHistory.findMany({
          where: { userId },
          orderBy: { date: "desc" },
          take: 25,
          select: { details: true },
        });
        risk = detectSuspiciousNewDevice(prior, { browser_name, os_name, country });
      }
    } catch {
      // Non-blocking fallback when login history query is unavailable
    }

    const details = JSON.stringify({
      browser_name,
      os_name,
      device_type,
      language: acceptLang,
      country,
      location,
      referrer_host,
      referrer_path,
      isNewDevice: risk.isNewDevice,
    });

    const record = await prisma.loginHistory.create({
      data: {
        userId,
        ip,
        date: new Date(),
        details,
        createdBy: createdBy || userId,
      },
    });

    if (risk.isNewDevice) {
      console.warn(
        `[Security][NewDeviceLogin] Unseen device/location detected for userId=${userId} (${browser_name} on ${os_name}, country=${country}, ip=${ip})`
      );
      // Fire-and-forget audit trail when user has a tenant context (never blocks login)
      void (async () => {
        try {
          if (typeof (prisma as any)?.profile?.findUnique === "function" && typeof (prisma as any)?.auditLog?.create === "function") {
            const prof = await prisma.profile.findUnique({
              where: { userId },
              select: { tenantId: true, email: true },
            });
            if (prof?.tenantId) {
              await prisma.auditLog.create({
                data: {
                  tenantId: prof.tenantId,
                  actorId: userId,
                  actorEmail: prof.email || null,
                  action: "auth.new_device_login",
                  entityType: "User",
                  entityId: userId,
                  ipAddress: ip,
                  userAgent: String(req.headers["user-agent"] || "").slice(0, 500) || null,
                  afterJson: {
                    browser_name,
                    os_name,
                    device_type,
                    country,
                    location,
                  } as any,
                },
              });
            }
          }
        } catch {
          // Strictly non-blocking security alert
        }
      })();
    }

    return record;
  } catch (err) {
    console.warn("Failed to record login history:", err);
    return null;
  }
}
