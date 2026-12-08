# AI Assistant — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/ai-assistant-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | AI Assistant – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to generate content and automate tasks with AI in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/ai-assistant-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=AIAssistant |
| **Documented Sections** | 21 |
| **Documentation Word Count** | 855 words |
| **Embedded Workflow Screenshots** | 3 images |
| **Cross-Module References** | HRM, Accounting, Account, CRM, Project, Taskly, Sales, Invoice, Contract, Workflow, Lead, Deal |
| **Detected UI Actions** | Generate, Create, Edit, Approve, Reject |

---

## 2. End-to-End Functional Flow Explanation

Company administrators first open AI Assistant Settings under the company settings panel, choose their AI Provider (OpenAI, Claude/Anthropic, or Gemini), pick a dynamically populated model, and store their API key securely. Once active, the platform automatically injects a 'Generate With AI' button into supported Create and Edit forms across 16+ enabled modules (such as Recruitment Job Postings/Offer Templates, HRM Leave Approvals/Awards/Payslips, Training creation, CRM Lead Emails, Contracts, and Projects). When a user clicks 'Generate With AI', a context-aware modal opens pre-aligned to that form's entity type; the user selects language (15+ options), creativity (Low/Medium/High), character length, and variation count (1–5), previews the generated copy, and inserts the winning draft directly into the target input field with a single click.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Admin Configures Provider (OpenAI/Claude/Gemini), Model & API Key"] --> B["Inject Generate With AI Button Across 16+ Module Forms"]
  B --> C["User Opens Create/Edit Form (e.g., Job Posting, Leave Decision, Training)"]
  C --> D["Click Generate With AI to Launch Context-Aware Modal"]
  D --> E["Select Language (15+), Creativity (Low/Med/High) & 1-5 Variations"]
  E --> F["Call Configured LLM API with Module-Specific Prompt Context"]
  F --> G["Preview Drafts & One-Click Populate Active Form Field"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Provider-Adaptive Settings Configuration | Admin selects OpenAI, Claude, Gemini, or Anthropic in AI Assistant Settings and enters API credentials. | Dynamically updates compatible model list and adapts API key validation/masking to the selected vendor. | Saves company credentials and activates 'Generate With AI' buttons across all installed compatible modules. |
| Contextual Form Modal Launch | Recruiter or HR manager clicks 'Generate With AI' inside a Job Posting, Offer Letter Template, Leave Approve/Reject, or New Training form. | Resolves the active module and entity hook (e.g., Recruitment -> Job Posting or HRM -> Leave Approve/Reject) to pre-load domain-appropriate prompt instructions. | Modal dialog opens over the active form without losing unsaved field inputs, displaying Language, Creativity, Variation count, and prompt context controls. |
| Multi-Variation Generation | User chooses Language, Creativity (Low/Medium/High), character length, and 1–5 variations, then clicks Generate. | Maps creativity tier to temperature parameter, invokes configured LLM endpoint, and parses returned variations. | Displays 1–5 selectable content previews inside the modal with copy/insert actions. |
| One-Click Form Population | User selects a preferred generated variation inside the modal. | Injects chosen text cleanly into the parent form's bound textarea/rich-text input and closes modal. | Active Create/Edit form field populates immediately ready for human review and standard form submission. |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

The AI Assistant Add-On is a comprehensive AI-powered content generation tool designed to help users create professional content across various business Add-Ons with multi-provider AI support. This system integrates with multiple Add-Ons including HRM, Sales, Support Tickets, Accounting, and many others to provide intelligent content generation assistance with contextual understanding. The AI Assistant uses advanced AI technology from multiple providers including OpenAI, Claude, Gemini, and Anthropic to generate customized content based on user preferences for language, creativity level, result variations, and character length requirements. Once configured by company administrators and enabled for users, they can access AI-powered content generation directly within their existing forms and workflows through seamless modal interfaces.

### How To Install The Add-On?

To Set Up the AI Assistant Add-On, you can follow this link: Setup Add-On.

### How To Use The AI Assistant Add-On?


#### Settings Configuration

- To configure the AI Assistant system, company administrators need to set up the AI Assistant Settings first. Navigate to the AI Assistant Settings section in the company settings panel.
- Click on “AI Assistant Settings” to access the configuration page. Select your preferred AI Provider from the dropdown options which include OpenAI for GPT models, Claude for Anthropic’s language models, Gemini for Google’s AI capabilities, and Anthropic for advanced content generation.
- Choose the appropriate AI Model from the dropdown which dynamically updates based on your selected provider. OpenAI offers models like GPT-4o, GPT-4-Turbo, and GPT-3.5-Turbo. Claude provides advanced language processing models. Gemini includes Google’s latest AI models for content generation.
- Enter your API Key in the secure password field with show/hide toggle functionality for enhanced security. The API key field adapts based on your selected provider to ensure proper authentication.
- Save the configuration to enable AI Assistant functionality across all users in your company who have the appropriate permissions to access AI content generation features.

- **UI Screenshot:** `ai-assistant-dash1.webp` — AI Assistant ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/ai-assistant-dash/ai-assistant-dash1.webp))

#### AI Assistant Works

- Once the AI Assistant Settings are configured by company administrators and the AI Assistant Add-On is purchased and enabled, users can access AI content generation features directly within their existing Add-On forms across the entire platform.
- The AI Assistant appears as a “Generate With AI” button in both Create and Edit forms across all supported Add-Ons. When you click this button, a comprehensive content generation modal opens with advanced customization options for creating contextually relevant content.

- **UI Screenshot:** `ai-assistant-dash2.webp` — AI Assistant ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/ai-assistant-dash/ai-assistant-dash2.webp))

#### Generate With AI Form

- When you click the “Generate With AI” button in any supported form, a sophisticated modal interface opens with the following options for customizing your AI-generated content with professional-grade controls.
- Select your preferred Language from the comprehensive dropdown which includes English, Arabic, Danish, Spanish, French, German, Hebrew, Italian, Japanese, Dutch, Polish, Portuguese, Russian, Turkish, and Chinese options. This determines the output language for your generated content with proper localization support.
- Choose the AI Creativity level by selecting Low for conservative content, Medium for balanced creativity, or High for maximum creative output from the radio button options. This controls how innovative and varied the generated content will be while maintaining professional quality.
- Set the Number of Results from the dropdown with options from 1 to 5. This determines how many different content variations the AI will generate for you to choose from, allowing you to select the best option for your needs.
- Adjust the Maximum Length using the slider control ranging from 50 to 500 characters to specify the character limit for the generated content output with real-time character counting.
- The modal will also include an Additional Context textarea field where you can provide specific information relevant to the content you want to generate. This helps the AI understand your requirements better and create more targeted content.
- Use the Generate Content button to create AI-powered content using your specified settings. The system will process your request and display multiple result variations based on your configuration.
- Review the generated content results displayed in clickable cards format. Each result shows the content preview with character count information. Click on any result to automatically populate the original form field with the selected content.
- The modal provides seamless integration with one-click content population, eliminating the need for manual copy-paste operations and ensuring efficient workflow integration.

- **UI Screenshot:** `ai-assistant-dash3.webp` — AI Assistant ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/ai-assistant-dash/ai-assistant-dash3.webp))

For example, if you enable the create user setting from General, then the notification via AI Assistant will be sent to that particular user when the user is created.

#### General

- New User
- New Sales Invoice
- Sales Invoice Status Updated
- New Sales Proposal
- Proposal Status Updated
- New Purchase
- New Warehouse

#### Accounting

- New Customer
- New Revenue
- New Vendor

#### CMMS

- Workorder
- Workorder Logtime
- Workorder Invoice
- Component
- Component Logtime
- Preventive Maintenance
- Preventive Maintenance Logtime
- Preventive Maintenance Invoice

#### Contract

- New Contract

#### Lead

- Lead
- Lead Email
- Deal
- Deal Email

#### Product Service

- Item

#### Recruitment

- Job Posting
- Offer Letter Template

#### Sales

- New Quote
- New Sales Order
- Meeting Assigned

#### CRM

- New Lead
- Lead to Deal Conversion
- New Deal
- Lead Moved
- Deal Moved

#### Project

- New Project
- New Task
- New Bug
- New Milestone
- Task Stage Updated
- New Task Comment

#### Taskly

- Project
- Milestone
- Task
- Bug

#### Training

- New Training

#### Account

- Bank Transfer
- Expense
- Revenue

#### HRM

- New Monthly Payslip
- New Award
- New Event
- Leave Approve/Reject
- New Announcement
- New Holidays

#### Restaurant Menu

- Item

So, this is how you can use AI Assistant Add-On very easily.


---

## 4. Visual Flow & Documentation Screenshot Inventory (3 screenshots)

> [!TIP]
> **Visual UX Review:** Backed by 3 documentation images and 7 product screenshots (plus 15 concise module-hook doc sections), AI Assistant keeps a remarkably unobtrusive UX footprint: a single contextual 'Generate With AI' button embedded beside rich-text/description fields in existing module forms, opening a compact configuration modal with language dropdown, Low/Medium/High creativity radios, and variation count selector. Notice a minor provider dropdown redundancy in docs listing both 'Claude' and 'Anthropic' separately.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Settings Configuration | `ai-assistant-dash1.webp` | AI Assistant | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/ai-assistant-dash/ai-assistant-dash1.webp) |
| 2 | AI Assistant Works | `ai-assistant-dash2.webp` | AI Assistant | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/ai-assistant-dash/ai-assistant-dash2.webp) |
| 3 | Generate With AI Form | `ai-assistant-dash3.webp` | AI Assistant | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/ai-assistant-dash/ai-assistant-dash3.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 26 June 2023 | **Last Update:** 13 August 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.0** (August 14th 2026) [Updated]: UI Improvements in AI Assistant Add-on : AI Assistant Updated
- **v7.6** (May 29th 2026) [Updated]: Add-on : AI Assistant Updated
- **v1.4** (Jul 11th 2023) [Added]: Add-on : AI Assistant Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Master HRMS Integration] Read Live Sibling Form Fields Automatically for Truly Context-Aware HR Drafting

Upgrade the modal to read already-typed sibling fields on the active Master HRMS form (e.g., Job Title, Department, Min/Max Experience, Salary Band on a Job Posting, or Employee Name, Leave Type, Dates on Leave Approve/Reject) so users don't have to re-describe form context in the AI prompt.

### 6.2 [Architecture & API] Consolidate Duplicate Claude/Anthropic Config & Share Central AI Key Vault

Deduplicate the 'Claude' vs. 'Anthropic' provider entries, unify API credentials with AI Document/Advisor/Image via one Tenant AI Gateway, and allow per-module prompt template customization by company admins.

### 6.3 [Security & Compliance] HR Tone & Anti-Bias Guardrails Plus Audit Attribution Logs

Add automated inclusive-language and employment-law compliance checks when generating Job Postings, Offer Letters, or Disciplinary/Leave rejection responses, and log which user invoked AI on which module entity for usage accounting and compliance audits.

### 6.4 [UX & UI] Inline Slash-Command Assistant & Text Transformation Actions

Complement the modal button with inline rich-text editor slash commands (`/ai`) and quick selection actions ('Fix Grammar', 'Make More Empathetic', 'Translate to Arabic/Spanish', 'Summarize into Bullet Points') for faster iterative editing.

### 6.5 [Workflow & Automation] Expand Coverage to Performance Appraisals, Candidate Feedback & Support Replies

Extend prompt hooks beyond the documented 16 modules into Performance Conduct Review (synthesizing quarterly employee goals into balanced pros/cons drafts), Recruitment Interview Feedback summaries, and Zendesk/Support Ticket response drafting.
