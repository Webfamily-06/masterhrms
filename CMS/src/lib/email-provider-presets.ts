export type EmailProviderPresetKey =
  | "gmail"
  | "zoho"
  | "outlook"
  | "godaddy"
  | "hostinger"
  | "yahoo"
  | "icloud"
  | "manual_imap"
  | "manual_pop";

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
  title: string;
  subtitle: string;
  badge: string;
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
}

export const EMAIL_PROVIDER_PRESETS: Record<EmailProviderPresetKey, EmailProviderPresetConfig> = {
  gmail: {
    key: "gmail",
    title: "Google Mail",
    subtitle: "Gmail & Google Workspace",
    badge: "IMAP / POP3",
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
      "Connect 1-click via Google OAuth (if enabled by Super Admin) or enter a 16-character Google App Password (myaccount.google.com/apppasswords).",
    oauthProvider: "google",
  },
  zoho: {
    key: "zoho",
    title: "Zoho Mail",
    subtitle: "Zoho Workplace (.com / .in / .eu)",
    badge: "IMAP / POP3",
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
      "Connect 1-click via Zoho OAuth (when configured in Super Admin) or enable IMAP/POP access in Zoho Mail Settings -> Mail Accounts.",
    oauthProvider: "zoho",
  },
  outlook: {
    key: "outlook",
    title: "Outlook Mail",
    subtitle: "Microsoft 365, Outlook.com & Live",
    badge: "IMAP / POP3",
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
      "Use 1-click Microsoft OAuth (recommended for Outlook & GoDaddy Microsoft 365) or enter your password / App Password.",
    oauthProvider: "microsoft",
  },
  godaddy: {
    key: "godaddy",
    title: "GoDaddy Mail",
    subtitle: "Workspace Email & GoDaddy M365",
    badge: "IMAP / POP3",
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
      "For legacy GoDaddy Workspace Email use secureserver.net below. If your GoDaddy domain uses Microsoft 365, switch to Outlook Mail for 1-click Microsoft OAuth.",
  },
  hostinger: {
    key: "hostinger",
    title: "Hostinger / Titan",
    subtitle: "Hostinger Email & Titan Mail",
    badge: "IMAP / POP3",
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
      "Enter your Hostinger Webmail / hPanel email password (or imap.titan.email if using standalone Titan Mail).",
  },
  yahoo: {
    key: "yahoo",
    title: "Yahoo Mail",
    subtitle: "Yahoo Personal & Business Mail",
    badge: "IMAP / POP3",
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
    passwordHint: "Connect via Yahoo OAuth (when configured) or generate a Yahoo App Password under Account Security settings.",
    oauthProvider: "yahoo",
  },
  icloud: {
    key: "icloud",
    title: "iCloud Mail",
    subtitle: "@icloud.com & @me.com",
    badge: "IMAP + SMTP",
    isManual: false,
    incomingProtocol: "IMAP",
    incomingHost: "imap.mail.me.com",
    incomingPort: 993,
    incomingSecurity: "SSL/TLS",
    smtpHost: "smtp.mail.me.com",
    smtpPort: 587,
    smtpSecurity: "STARTTLS",
    passwordLabel: "Apple App-Specific Password",
    passwordHint: "Generate an App-Specific Password at appleid.apple.com -> Sign-In and Security.",
  },
  manual_imap: {
    key: "manual_imap",
    title: "Manual IMAP",
    subtitle: "Custom Domain / cPanel / Private Server",
    badge: "IMAP + SMTP",
    isManual: true,
    incomingProtocol: "IMAP",
    incomingHost: "",
    incomingPort: 993,
    incomingSecurity: "SSL/TLS",
    smtpHost: "",
    smtpPort: 465,
    smtpSecurity: "SSL/TLS",
    passwordLabel: "Mailbox Password",
    passwordHint: "Enter your custom mail server IMAP (port 993/143) and SMTP (port 465/587) hostnames and credentials.",
  },
  manual_pop: {
    key: "manual_pop",
    title: "Manual POP3",
    subtitle: "Custom POP3 / Legacy Mail Server",
    badge: "POP3 + SMTP",
    isManual: true,
    incomingProtocol: "POP3",
    incomingHost: "",
    incomingPort: 995,
    incomingSecurity: "SSL/TLS",
    smtpHost: "",
    smtpPort: 465,
    smtpSecurity: "SSL/TLS",
    passwordLabel: "Mailbox Password",
    passwordHint: "Enter your POP3 incoming server (port 995/110) and SMTP outgoing server credentials.",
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
