# MasterHRMS — Designing For Attention (7 Mandatory Engineering Rules)

Every screen built or modified across the **Marketing Website (`CMS`)**, **Enterprise Web App (`CMS` Workspace / Super Admin / Onboarding / Auth)**, **Server HTML/Emails (`server`)**, and **Mobile App (`mobile-app`)** MUST enforce these rules:

0. **Authoritative Default Font: `Public Sans`**
   - **Web / CMS / Dashboards / Marketing:** Load `Public_Sans` via `next/font/google` on `<html>` (`--font-public-sans`) and bind `--font-sans`, `--font-inter-tight`, `--font-sora`, and `--font-ibm-plex-mono` to `var(--font-public-sans), "Public Sans", ...`. Never override `--font-sans` with an unhashed `'Public Sans'` string without `var(--font-public-sans)`.
   - **Mobile App:** Use `@expo-google-fonts/public-sans` (`FontFamily.regular`..`FontFamily.extraBold`, identical to the Login `"Continue with Google"` typography) on every `AppText`, `TextInput`, and root `+html.tsx`.
   - **Server Emails & HTML Error Pages:** Load Google Fonts `Public Sans` (`400;500;600;700;800`) and lead `DESIGN_TOKENS.fontStack` with `'Public Sans'`.

1. **Eased Motion (`0.7s, ease-out`)**
   - Use `--ease-attention: cubic-bezier(0.16, 1, 0.3, 1)` and `0.7s` (`700ms`) for page/section/card reveals (`RevealAnimation`, `TextReveal`, `.page-enter`, Mobile `Motion.revealDuration`).
   - Never use `linear` easing for UI transitions (spinners only).

2. **Tighter Headings (`-2%` to `-4%`)**
   - Display / `h1`: `-0.035em` (`-3.5%`)
   - Section / `h2`: `-0.028em` (`-2.8%`)
   - Card / `h3`: `-0.022em` (`-2.2%`)
   - Never apply positive `tracking-wide` to large headings.

3. **4 Font Sizes, Not 9**
   - **Marketing Website:** Display (`36–52px`), Heading (`26–32px`), Body (`16px`), Meta (`14px`).
   - **Web App & Mobile App:** Display (`28px`), Heading (`20px`), Body (`16px`), Meta (`13px`).
   - Avoid scattered intermediate sizes (`10px`, `11px`, `15px`, `17px`, `19px`, `22px`, `26px`, `30px`).

4. **More Space**
   - Marketing sections: generous vertical rhythm (`py-24 lg:py-32`, `gap-8`, `p-8` cards).
   - Web App workspaces: `space-y-8` between major groups, `gap-6` grids, `p-6` cards, `px-6 lg:px-8` outer rails.
   - Mobile App: `20px` horizontal gutter, `28px` between sections, `18px` card padding.

5. **One Accent Colour, Rarely**
   - Single brand accent: **MasterHRMS Emerald (`#059669` / `#10B981`)** (or tenant-configured `--primary` inside tenant workspaces).
   - Reserved exclusively for primary CTA buttons, active navigation indicators, and focus rings.
   - Keep surfaces, badges, and secondary controls calm monochrome neutrals; never mix purple/cyan/orange/lime rainbow gradients on the same screen.

6. **Show Real Work, Not Stock**
   - Never use stock portraits, stock office photos, or generic template graphics (`ns-img-*.jpg`, `ns-avatar-*.jpg`, Unsplash/Pexels placeholders).
   - Showcase real live captures and authentic interactive UI artifacts of MasterHRMS (Workspace Dashboard, Statutory Payroll, Biometric Attendance, Onboarding, and Mobile ESS).

7. **Put Everything on One Grid**
   - **Website:** `max-w-[1280px] mx-auto px-5 lg:px-8` (`12` columns) across Navbar, Hero, every section, Pricing, CTA, and Footer.
   - **Web App:** `max-w-[1440px] mx-auto px-6 lg:px-8` across WorkspaceShell and SuperShell.
   - **Mobile App:** `LayoutGrid` (`unit: 8`, `gutter: 20`, `sectionGap: 28`, `columnGap: 12`).
