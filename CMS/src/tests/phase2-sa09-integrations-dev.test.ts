import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("Phase 2 SA-09: CMS Integrations Studio, Digital Wallet & Developer Portal UI Contracts", () => {
  it("P2-SA09-002 & P2-SA09-008: Integrations Studio & Wallet remove hardcoded infra IDs, guard ephemeral secret reveal, use CSPRNG, confirm iCloud publish, and remove broken tenant links", () => {
    const studio = fs.readFileSync(
      path.resolve(__dirname, "../components/super/integrations/PlatformIntegrationsStudio.tsx"),
      "utf8"
    );
    const wallet = fs.readFileSync(
      path.resolve(__dirname, "../components/super/integrations/PlatformDigitalWalletPanel.tsx"),
      "utf8"
    );

    expect(studio).not.toContain("device-streaming-0088b1c6");
    expect(studio).not.toContain("6ee2405f8bca6108f0ce4f9d57058214");
    expect(studio).not.toContain("masterhrms-ab50b");
    expect(studio).not.toContain("Math.random().toString(36)");
    expect(studio).toContain("crypto.getRandomValues");
    expect(studio).toContain("revealedSecrets");
    expect(studio).toContain("isGroupsError");
    expect(studio).not.toContain('href="/hr/communications/whatsapp-bot"');
    expect(studio).not.toContain('href="/me/whatsapp-assistant"');

    expect(wallet).not.toContain("device-streaming-0088b1c6");
    expect(wallet).not.toContain("masterhrms-ab50b");
  });

  it("P2-SA09-003: Developer portal sends credentials:include on both fetches, confirms mutating requests, paginates endpoints, and rejects past expiry", () => {
    const dev = fs.readFileSync(path.resolve(__dirname, "../app/super/developer/page.tsx"), "utf8");
    const credMatches = dev.match(/credentials:\s*"include"/g) || [];
    expect(credMatches.length).toBeGreaterThanOrEqual(2);
    expect(dev).toContain("confirmExecuteMutatingOpen");
    expect(dev).toContain("endpointPage");
    expect(dev).not.toContain("filteredEndpoints.slice(0, 100)");
    expect(dev).toContain("Expiration date must be in the future.");
  });
});
