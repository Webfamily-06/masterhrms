export type EmailProviderPresetKey =
  | 'manual_imap'
  | 'manual_pop'
  | 'gmail'
  | 'outlook'
  | 'zoho'
  | 'godaddy'
  | 'hostinger'
  | 'titan'
  | 'yahoo'
  | 'icloud';

export type ZohoRegionKey = 'com' | 'in' | 'eu' | 'com.au';

export interface ZohoRegionServerSpec {
  key: ZohoRegionKey;
  label: string;
  imapHost: string;
  popHost: string;
  smtpHost: string;
}

export const ZOHO_MAIL_REGIONS: Record<ZohoRegionKey, ZohoRegionServerSpec> = {
  com: {
    key: 'com',
    label: 'Global (.com)',
    imapHost: 'imap.zoho.com',
    popHost: 'pop.zoho.com',
    smtpHost: 'smtp.zoho.com',
  },
  in: {
    key: 'in',
    label: 'India (.in)',
    imapHost: 'imap.zoho.in',
    popHost: 'pop.zoho.in',
    smtpHost: 'smtp.zoho.in',
  },
  eu: {
    key: 'eu',
    label: 'Europe (.eu)',
    imapHost: 'imap.zoho.eu',
    popHost: 'pop.zoho.eu',
    smtpHost: 'smtp.zoho.eu',
  },
  'com.au': {
    key: 'com.au',
    label: 'Australia (.com.au)',
    imapHost: 'imap.zoho.com.au',
    popHost: 'pop.zoho.com.au',
    smtpHost: 'smtp.zoho.com.au',
  },
};

export interface EmailProviderPresetConfig {
  key: EmailProviderPresetKey;
  orderNumber: number;
  title: string;
  subtitle: string;
  badge: string;
  tier: 'free' | 'pro';
  comingSoon?: boolean;
  allowProtocolSwitch?: boolean;
  addonSlug?: 'outlook-mail' | 'zoho-mail' | 'icloud-mail' | 'email-box';
  isManual: boolean;
  incomingProtocol: 'IMAP' | 'POP3';
  incomingHost: string;
  incomingPort: number;
  incomingSecurity: 'SSL/TLS' | 'STARTTLS' | 'None';
  popHost?: string;
  popPort?: number;
  smtpHost: string;
  smtpPort: number;
  smtpSecurity: 'SSL/TLS' | 'STARTTLS' | 'None';
  passwordLabel: string;
  passwordHint: string;
  oauthProvider?: 'google' | 'zoho' | 'microsoft' | 'yahoo';
  permissionsRequested: string[];
  dataCollected: string[];
}

export const ORDERED_MAIL_PROVIDER_KEYS: EmailProviderPresetKey[] = [
  'manual_imap',
  'manual_pop',
  'gmail',
  'outlook',
  'zoho',
  'godaddy',
  'hostinger',
  'titan',
  'yahoo',
  'icloud',
];

export const EMAIL_PROVIDER_PRESETS: Record<EmailProviderPresetKey, EmailProviderPresetConfig> = {
  manual_imap: {
    key: 'manual_imap',
    orderNumber: 1,
    title: 'IMAP',
    subtitle: 'Custom Domain / cPanel / Private Server',
    badge: 'IMAP + SMTP • Add-on',
    tier: 'pro',
    addonSlug: 'email-box',
    isManual: true,
    incomingProtocol: 'IMAP',
    incomingHost: '',
    incomingPort: 993,
    incomingSecurity: 'SSL/TLS',
    smtpHost: '',
    smtpPort: 465,
    smtpSecurity: 'SSL/TLS',
    passwordLabel: 'Mailbox Password',
    passwordHint: 'Enter custom IMAP (993/143) and SMTP (465/587) hostnames and password.',
    permissionsRequested: [
      'Read folders and sync inbound messages via IMAP',
      'Send outbound messages through your configured SMTP relay',
    ],
    dataCollected: [
      'Email address, sender display name, and IMAP/SMTP host details',
      'AES-256-GCM encrypted mailbox credentials isolated per tenant user',
    ],
  },
  manual_pop: {
    key: 'manual_pop',
    orderNumber: 2,
    title: 'POP',
    subtitle: 'Standard POP3 + SMTP Server',
    badge: 'POP3 + SMTP • Add-on',
    tier: 'pro',
    addonSlug: 'email-box',
    isManual: true,
    incomingProtocol: 'POP3',
    incomingHost: '',
    incomingPort: 995,
    incomingSecurity: 'SSL/TLS',
    smtpHost: '',
    smtpPort: 465,
    smtpSecurity: 'SSL/TLS',
    passwordLabel: 'Mailbox Password',
    passwordHint: 'Enter custom POP3 (995/110) and SMTP (465/587) server details.',
    permissionsRequested: [
      'Download inbound messages via POP3',
      'Send outbound messages via authenticated SMTP',
    ],
    dataCollected: [
      'Email address, POP3/SMTP server configuration',
      'AES-256-GCM encrypted credentials',
    ],
  },
  gmail: {
    key: 'gmail',
    orderNumber: 3,
    title: 'Gmail',
    subtitle: 'Google Mail & Workspace',
    badge: 'Add-on • OAuth',
    tier: 'pro',
    addonSlug: 'email-box',
    isManual: false,
    incomingProtocol: 'IMAP',
    incomingHost: 'imap.gmail.com',
    incomingPort: 993,
    incomingSecurity: 'SSL/TLS',
    smtpHost: 'smtp.gmail.com',
    smtpPort: 465,
    smtpSecurity: 'SSL/TLS',
    passwordLabel: 'Google App Password',
    passwordHint: 'Connect 1-tap with Google OAuth 2.0 or use a 16-char Google App Password.',
    oauthProvider: 'google',
    permissionsRequested: [
      'Read and manage Gmail labels & messages via Google API',
      'Send emails securely through your Google account',
    ],
    dataCollected: [
      'Google email address and encrypted OAuth 2.0 tokens',
      'Synced mailbox messages confined to your tenant account',
    ],
  },
  outlook: {
    key: 'outlook',
    orderNumber: 4,
    title: 'Outlook',
    subtitle: 'Microsoft 365 & Outlook.com',
    badge: 'Pro Add-on • OAuth',
    tier: 'pro',
    addonSlug: 'outlook-mail',
    isManual: false,
    incomingProtocol: 'IMAP',
    incomingHost: 'outlook.office365.com',
    incomingPort: 993,
    incomingSecurity: 'SSL/TLS',
    smtpHost: 'smtp.office365.com',
    smtpPort: 587,
    smtpSecurity: 'STARTTLS',
    passwordLabel: 'Microsoft App Password',
    passwordHint: 'Connect in external browser via Microsoft Entra OAuth 2.0 + Graph API.',
    oauthProvider: 'microsoft',
    permissionsRequested: [
      'Read and manage Outlook Mail folders & messages (Mail.ReadWrite)',
      'Send email securely via Microsoft Graph (Mail.Send)',
    ],
    dataCollected: [
      'Microsoft work/personal email address and encrypted OAuth tokens',
      'Synced Microsoft 365 folders & messages',
    ],
  },
  zoho: {
    key: 'zoho',
    orderNumber: 5,
    title: 'Zoho Mail',
    subtitle: 'Zoho Workplace (.com / .in / .eu)',
    badge: 'Pro Add-on • OAuth',
    tier: 'pro',
    addonSlug: 'zoho-mail',
    isManual: false,
    incomingProtocol: 'IMAP',
    incomingHost: 'imap.zoho.in',
    incomingPort: 993,
    incomingSecurity: 'SSL/TLS',
    popHost: 'pop.zoho.in',
    popPort: 995,
    smtpHost: 'smtp.zoho.in',
    smtpPort: 465,
    smtpSecurity: 'SSL/TLS',
    passwordLabel: 'Zoho App Password',
    passwordHint: 'Select your Zoho data center (.com/.in/.eu) and connect via OAuth 2.0.',
    oauthProvider: 'zoho',
    permissionsRequested: [
      'Read & manage Zoho Mail folders and messages',
      'Discover Zoho mailbox account ID & send via Zoho Mail API',
    ],
    dataCollected: [
      'Zoho email address, account ID, and region',
      'AES-256-GCM encrypted OAuth 2.0 tokens',
    ],
  },
  godaddy: {
    key: 'godaddy',
    orderNumber: 6,
    title: 'GoDaddy',
    subtitle: 'GoDaddy Workspace IMAP / POP3',
    badge: 'IMAP / POP3 • Add-on',
    tier: 'pro',
    addonSlug: 'email-box',
    allowProtocolSwitch: true,
    isManual: false,
    incomingProtocol: 'IMAP',
    incomingHost: 'imap.secureserver.net',
    incomingPort: 993,
    incomingSecurity: 'SSL/TLS',
    popHost: 'pop.secureserver.net',
    popPort: 995,
    smtpHost: 'smtpout.secureserver.net',
    smtpPort: 465,
    smtpSecurity: 'SSL/TLS',
    passwordLabel: 'GoDaddy Email Password',
    passwordHint: 'Uses GoDaddy Workspace SecureServer IMAP/POP3 and SMTP.',
    permissionsRequested: ['Read GoDaddy Workspace mailbox folders via SSL', 'Send via GoDaddy SMTP'],
    dataCollected: ['GoDaddy email address and encrypted mailbox password'],
  },
  hostinger: {
    key: 'hostinger',
    orderNumber: 7,
    title: 'Hostinger',
    subtitle: 'Hostinger Business Email',
    badge: 'IMAP / POP3 • Add-on',
    tier: 'pro',
    addonSlug: 'email-box',
    allowProtocolSwitch: true,
    isManual: false,
    incomingProtocol: 'IMAP',
    incomingHost: 'imap.hostinger.com',
    incomingPort: 993,
    incomingSecurity: 'SSL/TLS',
    popHost: 'pop.hostinger.com',
    popPort: 995,
    smtpHost: 'smtp.hostinger.com',
    smtpPort: 465,
    smtpSecurity: 'SSL/TLS',
    passwordLabel: 'Hostinger Email Password',
    passwordHint: 'Uses Hostinger IMAP (993) or POP3 (995) and SMTP (465).',
    permissionsRequested: ['Read Hostinger mailbox folders over SSL/TLS', 'Send via Hostinger SMTP'],
    dataCollected: ['Hostinger email address and encrypted mailbox password'],
  },
  titan: {
    key: 'titan',
    orderNumber: 8,
    title: 'Titan',
    subtitle: 'Titan Business Email',
    badge: 'IMAP / POP3 • Add-on',
    tier: 'pro',
    addonSlug: 'email-box',
    allowProtocolSwitch: true,
    isManual: false,
    incomingProtocol: 'IMAP',
    incomingHost: 'imap.titan.email',
    incomingPort: 993,
    incomingSecurity: 'SSL/TLS',
    popHost: 'pop.titan.email',
    popPort: 995,
    smtpHost: 'smtp.titan.email',
    smtpPort: 465,
    smtpSecurity: 'SSL/TLS',
    passwordLabel: 'Titan Email Password',
    passwordHint: 'Uses Titan IMAP (993) / POP3 (995) and SMTP (465 SSL).',
    permissionsRequested: ['Read Titan Email folders via SSL', 'Send via Titan SMTP'],
    dataCollected: ['Titan email address and encrypted mailbox password'],
  },
  yahoo: {
    key: 'yahoo',
    orderNumber: 9,
    title: 'Yahoo',
    subtitle: 'Yahoo Mail IMAP / POP3',
    badge: 'IMAP / POP3 • Add-on',
    tier: 'pro',
    addonSlug: 'email-box',
    allowProtocolSwitch: true,
    isManual: false,
    incomingProtocol: 'IMAP',
    incomingHost: 'imap.mail.yahoo.com',
    incomingPort: 993,
    incomingSecurity: 'SSL/TLS',
    popHost: 'pop.mail.yahoo.com',
    popPort: 995,
    smtpHost: 'smtp.mail.yahoo.com',
    smtpPort: 465,
    smtpSecurity: 'SSL/TLS',
    passwordLabel: 'Yahoo App Password',
    passwordHint: 'Requires a Yahoo Account App Password over IMAP (993) or POP3 (995).',
    permissionsRequested: ['Read Yahoo Mail over SSL', 'Send via Yahoo SMTP'],
    dataCollected: ['Yahoo email address and encrypted App Password'],
  },
  icloud: {
    key: 'icloud',
    orderNumber: 10,
    title: 'iCloud',
    subtitle: 'Pre-Booking • Coming Soon',
    badge: 'Pre-Booking • Coming Soon',
    tier: 'pro',
    comingSoon: true,
    addonSlug: 'icloud-mail',
    isManual: false,
    incomingProtocol: 'IMAP',
    incomingHost: 'imap.mail.me.com',
    incomingPort: 993,
    incomingSecurity: 'SSL/TLS',
    smtpHost: 'smtp.mail.me.com',
    smtpPort: 587,
    smtpSecurity: 'STARTTLS',
    passwordLabel: 'Apple App-Specific Password',
    passwordHint: 'Pre-Booking is open. Unlocks once Super Admin publishes iCloud Mail for @icloud.com / @me.com.',
    permissionsRequested: ['Pre-Booking — Live @icloud.com & @me.com sync launches soon'],
    dataCollected: ['No credentials collected until iCloud Mail officially launches'],
  },
};

export function resolveProviderPresetSettings(
  presetKey: EmailProviderPresetKey,
  options?: { protocol?: 'IMAP' | 'POP3'; zohoRegion?: ZohoRegionKey }
) {
  const base = EMAIL_PROVIDER_PRESETS[presetKey];
  const protocol = options?.protocol || base.incomingProtocol;
  if (presetKey === 'zoho') {
    const regionSpec = ZOHO_MAIL_REGIONS[options?.zohoRegion || 'in'];
    return {
      incomingProtocol: protocol,
      incomingHost: protocol === 'POP3' ? regionSpec.popHost : regionSpec.imapHost,
      incomingPort: protocol === 'POP3' ? 995 : 993,
      incomingSecurity: 'SSL/TLS' as const,
      smtpHost: regionSpec.smtpHost,
      smtpPort: 465,
      smtpSecurity: 'SSL/TLS' as const,
    };
  }
  return {
    incomingProtocol: protocol,
    incomingHost: protocol === 'POP3' && base.popHost ? base.popHost : base.incomingHost,
    incomingPort: protocol === 'POP3' ? base.popPort || 995 : base.incomingPort,
    incomingSecurity: base.incomingSecurity,
    smtpHost: base.smtpHost,
    smtpPort: base.smtpPort,
    smtpSecurity: base.smtpSecurity,
  };
}

export function detectListedProviderForManualConfig(params: {
  email?: string;
  incomingHost?: string;
  smtpHost?: string;
}): EmailProviderPresetConfig | null {
  const hosts = `${String(params.incomingHost || '')} ${String(params.smtpHost || '')}`.toLowerCase();
  const em = String(params.email || '').trim().toLowerCase();
  const at = em.lastIndexOf('@');
  const emailDomain = at >= 0 ? em.slice(at + 1).trim() : '';

  if (
    hosts.includes('gmail.com') ||
    hosts.includes('googlemail.com') ||
    hosts.includes('smtp.google.com') ||
    emailDomain === 'gmail.com' ||
    emailDomain === 'googlemail.com'
  ) {
    return EMAIL_PROVIDER_PRESETS.gmail;
  }
  if (
    hosts.includes('office365.com') ||
    hosts.includes('outlook.com') ||
    hosts.includes('hotmail.com') ||
    hosts.includes('live.com') ||
    /^(outlook|hotmail|live|msn)\./.test(emailDomain)
  ) {
    return EMAIL_PROVIDER_PRESETS.outlook;
  }
  if (hosts.includes('zoho.') || hosts.includes('zohomail.') || /^(zoho|zohomail)\./.test(emailDomain)) {
    return EMAIL_PROVIDER_PRESETS.zoho;
  }
  if (
    hosts.includes('mail.me.com') ||
    hosts.includes('icloud.com') ||
    emailDomain === 'icloud.com' ||
    emailDomain === 'me.com' ||
    emailDomain === 'mac.com'
  ) {
    return EMAIL_PROVIDER_PRESETS.icloud;
  }
  return null;
}
