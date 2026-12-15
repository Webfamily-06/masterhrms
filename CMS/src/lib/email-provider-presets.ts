export type EmailProviderPresetKey =
  | "manual_imap"
  | "manual_pop"
  | "gmail"
  | "outlook"
  | "godaddy"
  | "hostinger"
  | "titan"
  | "yahoo"
  | "icloud"
  | "zoho";

export type ZohoRegionKey = "com" | "in" | "eu" | "com.au";

export interface ZohoRegionServerSpec {
  key: ZohoRegionKey;
  label: string;
  imapHost: string;
  popHost: string;
  smtpHost: string;
}

export const ZOHO_MAIL_REGIONS: Record<ZohoRegionKey, ZohoRegionServerSpec> = {
  com: {
    key: "com",
    label: "Global (.com)",
    imapHost: "imap.zoho.com",
    popHost: "pop.zoho.com",
    smtpHost: "smtp.zoho.com",
  },
  in: {
    key: "in",
    label: "India (.in)",
    imapHost: "imap.zoho.in",
    popHost: "pop.zoho.in",
    smtpHost: "smtp.zoho.in",
  },
  eu: {
    key: "eu",
    label: "Europe (.eu)",
    imapHost: "imap.zoho.eu",
    popHost: "pop.zoho.eu",
    smtpHost: "smtp.zoho.eu",
  },
  "com.au": {
    key: "com.au",
    label: "Australia (.com.au)",
    imapHost: "imap.zoho.com.au",
    popHost: "pop.zoho.com.au",
    smtpHost: "smtp.zoho.com.au",
  },
};

export interface EmailProviderPresetConfig {
  key: EmailProviderPresetKey;
  orderNumber: number;
  title: string;
  subtitle: string;
  badge: string;
  tier: "free" | "pro";
  addonSlug?:
    | "outlook-mail"
    | "zoho-mail"
    | "godaddy-mail"
    | "hostinger-mail"
    | "titan-mail"
    | "yahoo-mail"
    | "icloud-mail";
  isManual: boolean;
  incomingProtocol: "IMAP" | "POP3";
  incomingHost: string;
  incomingPort: number;
  incomingSecurity: "SSL/TLS" | "STARTTLS" | "None";
  popHost?: string;
  popPort?: number;
  smtpHost: string;
  smtpPort: number;
  smtpSecurity: "SSL/TLS" | "STARTTLS" | "None";
  passwordLabel: string;
  passwordHint: string;
  oauthProvider?: "google" | "zoho" | "microsoft" | "yahoo";
  permissionsRequested: string[];
  dataCollected: string[];
}

export const ORDERED_MAIL_PROVIDER_KEYS: EmailProviderPresetKey[] = [
  "manual_imap",
  "manual_pop",
  "gmail",
  "outlook",
  "zoho",
  "godaddy",
  "hostinger",
  "titan",
  "yahoo",
  "icloud",
];

export const EMAIL_PROVIDER_PRESETS: Record<EmailProviderPresetKey, EmailProviderPresetConfig> = {
  manual_imap: {
    key: "manual_imap",
    orderNumber: 1,
    title: "IMAP",
    subtitle: "Custom Domain / cPanel / Private Server",
    badge: "IMAP + SMTP",
    tier: "free",
    isManual: true,
    incomingProtocol: "IMAP",
    incomingHost: "",
    incomingPort: 993,
    incomingSecurity: "SSL/TLS",
    smtpHost: "",
    smtpPort: 465,
    smtpSecurity: "SSL/TLS",
    passwordLabel: "Mailbox Password",
    passwordHint:
      "Enter your custom mail server IMAP (port 993/143) and SMTP (port 465/587) hostnames and credentials.",
    permissionsRequested: [
      "Read folders and sync inbound messages via IMAP",
      "Send outbound messages through your configured SMTP relay",
      "Verify connection health on your mailbox configuration",
    ],
    dataCollected: [
      "Email address, sender display name, and IMAP/SMTP host details",
      "Credentials encrypted at rest with AES-256-GCM",
      "Inbox headers & message bodies synced solely for your workspace user session",
    ],
  },
  manual_pop: {
    key: "manual_pop",
    orderNumber: 2,
    title: "POP",
    subtitle: "POP3 / Legacy Mail Server",
    badge: "POP3 + SMTP",
    tier: "free",
    isManual: true,
    incomingProtocol: "POP3",
    incomingHost: "",
    incomingPort: 995,
    incomingSecurity: "SSL/TLS",
    smtpHost: "",
    smtpPort: 465,
    smtpSecurity: "SSL/TLS",
    passwordLabel: "Mailbox Password",
    passwordHint:
      "Enter your POP3 incoming server (port 995/110) and SMTP outgoing server credentials.",
    permissionsRequested: [
      "Retrieve inbound messages from your POP3 server",
      "Send outbound messages via your configured SMTP server",
    ],
    dataCollected: [
      "Email address, sender display name, and POP3/SMTP host configuration",
      "Mailbox credentials encrypted at rest using AES-256-GCM",
      "Downloaded message content strictly isolated to your account",
    ],
  },
  gmail: {
    key: "gmail",
    orderNumber: 3,
    title: "Gmail",
    subtitle: "Gmail & Google Workspace",
    badge: "OAuth 2.0",
    tier: "free",
    isManual: false,
    incomingProtocol: "IMAP",
    incomingHost: "imap.gmail.com",
    incomingPort: 993,
    incomingSecurity: "SSL/TLS",
    popHost: "pop.gmail.com",
    popPort: 995,
    smtpHost: "smtp.gmail.com",
    smtpPort: 465,
    smtpSecurity: "SSL/TLS",
    passwordLabel: "Google App Password",
    passwordHint:
      "Sign in securely via Google OAuth in an external tab, or use a 16-character Google App Password.",
    oauthProvider: "google",
    permissionsRequested: [
      "Read and sync Gmail inbox, sent, drafts, and labels (https://mail.google.com/)",
      "Send emails directly from your connected Google account",
      "Read your verified Google email address and display profile name",
    ],
    dataCollected: [
      "Verified Google email address and profile display name",
      "OAuth access & refresh tokens encrypted at rest with AES-256-GCM",
      "Email headers & message content strictly isolated to your workspace user",
    ],
  },
  outlook: {
    key: "outlook",
    orderNumber: 4,
    title: "Outlook",
    subtitle: "Microsoft 365, Outlook.com & Live",
    badge: "Pro Add-on • OAuth",
    tier: "pro",
    addonSlug: "outlook-mail",
    isManual: false,
    incomingProtocol: "IMAP",
    incomingHost: "outlook.office365.com",
    incomingPort: 993,
    incomingSecurity: "SSL/TLS",
    popHost: "outlook.office365.com",
    popPort: 995,
    smtpHost: "smtp.office365.com",
    smtpPort: 587,
    smtpSecurity: "STARTTLS",
    passwordLabel: "Account Password / App Password",
    passwordHint:
      "Connect 1-click via Microsoft OAuth 2.0 in an external tab using your Outlook or Microsoft 365 account.",
    oauthProvider: "microsoft",
    permissionsRequested: [
      "Read and manage Outlook / Microsoft 365 mail folders (Mail.Read, Mail.ReadWrite)",
      "Send emails through Microsoft Graph on your behalf (Mail.Send)",
      "Access basic signed-in user profile and email address (User.Read, offline_access)",
    ],
    dataCollected: [
      "Microsoft 365 / Outlook email address and display name",
      "Encrypted OAuth 2.0 tokens stored per user with AES-256-GCM",
      "Folder & message snapshots scoped exclusively to your tenant user account",
    ],
  },
  godaddy: {
    key: "godaddy",
    orderNumber: 6,
    title: "GoDaddy",
    subtitle: "GoDaddy Workspace Email",
    badge: "Pro Add-on",
    tier: "pro",
    addonSlug: "godaddy-mail",
    isManual: false,
    incomingProtocol: "IMAP",
    incomingHost: "imap.secureserver.net",
    incomingPort: 993,
    incomingSecurity: "SSL/TLS",
    popHost: "pop.secureserver.net",
    popPort: 995,
    smtpHost: "smtpout.secureserver.net",
    smtpPort: 465,
    smtpSecurity: "SSL/TLS",
    passwordLabel: "GoDaddy Mailbox Password",
    passwordHint:
      "Uses GoDaddy Workspace SSL/TLS servers (secureserver.net) automatically. If your GoDaddy domain uses Microsoft 365, connect via the Outlook add-on.",
    permissionsRequested: [
      "Sync GoDaddy Workspace mailbox folders over encrypted IMAP (SSL/TLS)",
      "Transmit outbound emails via GoDaddy SMTP (smtpout.secureserver.net)",
    ],
    dataCollected: [
      "GoDaddy business email address and display name",
      "Encrypted mailbox credentials stored with AES-256-GCM",
      "Synchronized folder items isolated strictly to your user session",
    ],
  },
  hostinger: {
    key: "hostinger",
    orderNumber: 7,
    title: "Hostinger",
    subtitle: "Hostinger hPanel Business Mail",
    badge: "Pro Add-on",
    tier: "pro",
    addonSlug: "hostinger-mail",
    isManual: false,
    incomingProtocol: "IMAP",
    incomingHost: "imap.hostinger.com",
    incomingPort: 993,
    incomingSecurity: "SSL/TLS",
    popHost: "pop.hostinger.com",
    popPort: 995,
    smtpHost: "smtp.hostinger.com",
    smtpPort: 465,
    smtpSecurity: "SSL/TLS",
    passwordLabel: "Hostinger Mailbox Password",
    passwordHint:
      "Uses Hostinger SSL/TLS mail servers (imap.hostinger.com & smtp.hostinger.com) automatically.",
    permissionsRequested: [
      "Read Hostinger inbox, sent, and custom folders over encrypted IMAP",
      "Send outbound business emails via Hostinger SMTP",
    ],
    dataCollected: [
      "Hostinger domain email address and sender display name",
      "Encrypted mailbox credentials stored with AES-256-GCM",
      "Mailbox message data strictly isolated per workspace user",
    ],
  },
  titan: {
    key: "titan",
    orderNumber: 8,
    title: "Titan",
    subtitle: "Titan Professional Business Email",
    badge: "Pro Add-on",
    tier: "pro",
    addonSlug: "titan-mail",
    isManual: false,
    incomingProtocol: "IMAP",
    incomingHost: "imap.titan.email",
    incomingPort: 993,
    incomingSecurity: "SSL/TLS",
    popHost: "pop.titan.email",
    popPort: 995,
    smtpHost: "smtp.titan.email",
    smtpPort: 465,
    smtpSecurity: "SSL/TLS",
    passwordLabel: "Titan Email Password",
    passwordHint:
      "Uses Titan Mail SSL/TLS servers (imap.titan.email & smtp.titan.email) automatically.",
    permissionsRequested: [
      "Sync Titan Mail folders and inbound messages via SSL/TLS IMAP",
      "Dispatch outbound emails through Titan SMTP",
    ],
    dataCollected: [
      "Titan Mail address and sender display name",
      "AES-256-GCM encrypted mailbox credentials",
      "Email threads & metadata isolated to your authorized user account",
    ],
  },
  yahoo: {
    key: "yahoo",
    orderNumber: 9,
    title: "Yahoo",
    subtitle: "Yahoo Personal & Business Mail",
    badge: "Pro Add-on • OAuth",
    tier: "pro",
    addonSlug: "yahoo-mail",
    isManual: false,
    incomingProtocol: "IMAP",
    incomingHost: "imap.mail.yahoo.com",
    incomingPort: 993,
    incomingSecurity: "SSL/TLS",
    popHost: "pop.mail.yahoo.com",
    popPort: 995,
    smtpHost: "smtp.mail.yahoo.com",
    smtpPort: 465,
    smtpSecurity: "SSL/TLS",
    passwordLabel: "Yahoo App Password",
    passwordHint:
      "Connect 1-click via Yahoo OAuth in an external tab or authorize with a Yahoo App Password.",
    oauthProvider: "yahoo",
    permissionsRequested: [
      "Read and write Yahoo Mail folders and messages (mail-w, openid)",
      "Read verified Yahoo email address and display profile (email, profile)",
    ],
    dataCollected: [
      "Yahoo Mail email address and profile display name",
      "Encrypted OAuth tokens / App Password secured with AES-256-GCM",
      "Synchronized messages strictly confined to your tenant user account",
    ],
  },
  icloud: {
    key: "icloud",
    orderNumber: 10,
    title: "iCloud",
    subtitle: "@icloud.com & @me.com",
    badge: "Pro Add-on",
    tier: "pro",
    addonSlug: "icloud-mail",
    isManual: false,
    incomingProtocol: "IMAP",
    incomingHost: "imap.mail.me.com",
    incomingPort: 993,
    incomingSecurity: "SSL/TLS",
    smtpHost: "smtp.mail.me.com",
    smtpPort: 587,
    smtpSecurity: "STARTTLS",
    passwordLabel: "Apple App-Specific Password",
    passwordHint:
      "Generate an App-Specific Password at appleid.apple.com -> Sign-In and Security -> App-Specific Passwords.",
    permissionsRequested: [
      "Read @icloud.com / @me.com folders via encrypted IMAP (imap.mail.me.com)",
      "Send mail securely using Apple STARTTLS SMTP (smtp.mail.me.com)",
    ],
    dataCollected: [
      "Apple iCloud email address and sender display name",
      "App-Specific Password encrypted at rest with AES-256-GCM",
      "Synced mail content isolated per user inside your tenant workspace",
    ],
  },
  zoho: {
    key: "zoho",
    orderNumber: 5,
    title: "Zoho Mail",
    subtitle: "Zoho Workplace (.com / .in / .eu)",
    badge: "Pro Add-on • OAuth",
    tier: "pro",
    addonSlug: "zoho-mail",
    isManual: false,
    incomingProtocol: "IMAP",
    incomingHost: "imap.zoho.com",
    incomingPort: 993,
    incomingSecurity: "SSL/TLS",
    popHost: "pop.zoho.com",
    popPort: 995,
    smtpHost: "smtp.zoho.com",
    smtpPort: 465,
    smtpSecurity: "SSL/TLS",
    passwordLabel: "Zoho App Password / Mail Password",
    passwordHint:
      "Connect 1-click via Zoho OAuth 2.0 in an external tab using your Zoho Workplace or Zoho Mail account.",
    oauthProvider: "zoho",
    permissionsRequested: [
      "Read and manage Zoho Mail folders & messages (ZohoMail.messages.ALL, ZohoMail.folders.READ)",
      "Fetch Zoho mailbox accounts and verified email identity (ZohoMail.accounts.READ)",
      "Dispatch outbound emails securely through Zoho Mail API",
    ],
    dataCollected: [
      "Zoho Mail email address, account ID, and selected Zoho data center region",
      "Encrypted OAuth 2.0 tokens stored per user with AES-256-GCM",
      "Synced mail folders & messages isolated to your tenant user account",
    ],
  },
};

export function resolveProviderPresetSettings(
  presetKey: EmailProviderPresetKey,
  options?: { protocol?: "IMAP" | "POP3"; zohoRegion?: ZohoRegionKey }
) {
  const base = EMAIL_PROVIDER_PRESETS[presetKey];
  const protocol = options?.protocol || base.incomingProtocol;
  if (presetKey === "zoho") {
    const regionSpec = ZOHO_MAIL_REGIONS[options?.zohoRegion || "com"];
    return {
      incomingProtocol: protocol,
      incomingHost: protocol === "POP3" ? regionSpec.popHost : regionSpec.imapHost,
      incomingPort: protocol === "POP3" ? 995 : 993,
      incomingSecurity: "SSL/TLS" as const,
      smtpHost: regionSpec.smtpHost,
      smtpPort: 465,
      smtpSecurity: "SSL/TLS" as const,
    };
  }
  return {
    incomingProtocol: protocol,
    incomingHost: protocol === "POP3" && base.popHost ? base.popHost : base.incomingHost,
    incomingPort: protocol === "POP3" ? base.popPort || 995 : base.incomingPort,
    incomingSecurity: base.incomingSecurity,
    smtpHost: base.smtpHost,
    smtpPort: base.smtpPort,
    smtpSecurity: base.smtpSecurity,
  };
}

/**
 * Detects whether credentials entered into generic manual IMAP/POP belong to one of the
 * dedicated listed providers (#3 Gmail through #10 iCloud) so they cannot bypass
 * dedicated provider flows or Pro Mail Add-on licensing.
 */
export function detectListedProviderForManualConfig(params: {
  email?: string;
  incomingHost?: string;
  smtpHost?: string;
}): EmailProviderPresetConfig | null {
  const hosts = `${String(params.incomingHost || "")} ${String(params.smtpHost || "")}`.toLowerCase();
  const em = String(params.email || "").trim().toLowerCase();
  const at = em.lastIndexOf("@");
  const emailDomain = at >= 0 ? em.slice(at + 1).trim() : "";

  if (
    hosts.includes("gmail.com") ||
    hosts.includes("googlemail.com") ||
    hosts.includes("smtp.google.com") ||
    emailDomain === "gmail.com" ||
    emailDomain === "googlemail.com"
  ) {
    return EMAIL_PROVIDER_PRESETS.gmail;
  }

  if (
    hosts.includes("office365.com") ||
    hosts.includes("outlook.com") ||
    hosts.includes("hotmail.com") ||
    hosts.includes("live.com") ||
    /^(outlook|hotmail|live|msn)\./.test(emailDomain)
  ) {
    return EMAIL_PROVIDER_PRESETS.outlook;
  }

  if (hosts.includes("zoho.") || hosts.includes("zohomail.") || /^(zoho|zohomail)\./.test(emailDomain)) {
    return EMAIL_PROVIDER_PRESETS.zoho;
  }

  if (hosts.includes("secureserver.net") || hosts.includes("godaddy.")) {
    return EMAIL_PROVIDER_PRESETS.godaddy;
  }

  if (hosts.includes("hostinger.")) {
    return EMAIL_PROVIDER_PRESETS.hostinger;
  }

  if (hosts.includes("titan.email")) {
    return EMAIL_PROVIDER_PRESETS.titan;
  }

  if (
    hosts.includes("yahoo.") ||
    hosts.includes("ymail.") ||
    hosts.includes("rocketmail.") ||
    /^(yahoo|ymail|rocketmail)\./.test(emailDomain)
  ) {
    return EMAIL_PROVIDER_PRESETS.yahoo;
  }

  if (
    hosts.includes("mail.me.com") ||
    hosts.includes("icloud.com") ||
    emailDomain === "icloud.com" ||
    emailDomain === "me.com" ||
    emailDomain === "mac.com"
  ) {
    return EMAIL_PROVIDER_PRESETS.icloud;
  }

  return null;
}
