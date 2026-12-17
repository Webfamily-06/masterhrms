# MASTERHRMS — Mail Identity and Deduplication

**Date:** 2026-12-17

## 1. Identity separation

| Entity | Purpose | Model |
|---|---|---|
| **Login identity** | Authentication, roles, employee record, invitations, verification, password reset | `User` (+ `UserRoleAssignment`), `Employee` |
| **Mailbox connection** | External mailbox OAuth/credential connection used to read/send email | `UserEmailAccount` (`userId`, `tenantId`, `email`, `authMode`, `provider`, encrypted secrets) |
| **Shared mailbox** | A mailbox backed by an existing connection and accessible to explicitly authorized users/roles | `SharedMailboxConfig` stored in `Setting` key `mail.shared_mailboxes` (TENANT) — references `accountId`, does not create users or accounts |
| **Sender preference** | Preferred sender per user/module | `Setting` key `mail.user_preferences` (USER) |
| **Tenant routing** | Tenant default / module default sender | `Setting` keys `mail.tenant_settings`, `mail.module_routing` (TENANT) |

Connecting a mailbox never creates, merges or modifies an employee/user account.

## 2. Existing guarantees verified

- `UserEmailAccount` is scoped by `(userId, tenantId)` and every mailbox route queries `{ id, userId, tenantId }` under `requireAuth` → `resolveTenantContext`.
- OAuth callbacks (`/api/oauth/mail/:provider/callback`) complete against the state bound to the authenticated user/tenant; the account is tied to that user — no automatic account merging based on email string match.
- Cross-tenant email collisions are allowed (same email can exist in two tenants) because ownership is tenant-scoped (`@@index([userId, tenantId])`, `@@index([tenantId])`).
- Existing prior audit notes: 10-provider connection flow enforces Free/Pro add-on gates on both UI and API, listed-provider manual bypass prevention, SSRF validation, AES-256-GCM credential encryption.
- Shared mailbox data references `accountId`; shared mailbox access is explicit (`authorizedUserIds` or `authorizedRoles`) — `isSharedMailboxAuthorizedForUser`.

## 3. New deduplication guard (implementation)

In `POST /api/user/email-accounts` (`user-email-accounts.routes.ts`):

```ts
const normalizedMailboxEmail = email.trim().toLowerCase();
const duplicateConnection = await prisma.userEmailAccount.findFirst({
  where: { userId, tenantId, email: normalizedMailboxEmail },
});
if (duplicateConnection) {
  return res.status(409).json({
    error: "This mailbox is already connected for your account. Reconnect or update the existing connection instead.",
    code: "MAIL_ACCOUNT_ALREADY_EXISTS",
    accountId: duplicateConnection.id,
  });
}
```

- Normalized comparison: `.trim().toLowerCase()`.
- Scope: same `userId` + `tenantId` (a mailbox connected by another user in the same tenant is not treated as duplicate; shared access is the intended path).
- Display-name/sender display values are sanitized before storage/use (`sanitizeHeaderValue`).

## 4. Shared mailbox authorization model

```ts
interface SharedMailboxConfig {
  id: string;
  accountId: string;          // existing UserEmailAccount.id in same tenant
  email: string;
  displayName?: string;
  provider?: string;
  authorizedUserIds?: string[];
  authorizedRoles?: string[]; // lowercase role keys
  enabled?: boolean;
}
```

Rules:
- Account must exist in the tenant and its provider must be entitled.
- Caller must match `authorizedUserIds` or have a role listed in `authorizedRoles` (or be super admin).
- Shared mailbox appears in `GET /api/mail/senders` as `shared:<id>`, selectable only when connected/entitled.
- Sending uses the backing account's credentials; delivery record records the shared sender id and owner account.

## 5. Sender identity vs credentials

- Platform default: From email is always platform-verified; tenant may set display name / Reply-To / signature only (sanitized; Reply-To validated as email).
- Connected mailbox: From is the connected mailbox (`acc.email`); the mailbox's existing `resolveAlignedSender` behavior applies.
- No API accepts a raw `fromEmail` from clients for business mail. The `requestedSenderId` is validated against the caller's authorized sender list.

## 6. Known gaps / pending

- No dedicated link/ownership-verification workflow when a user wants to "claim" a shared mailbox as their own — shared mailboxes are intended for shared access; personal connection remains per-user.
- No UI yet for admins to look up user IDs by email when building shared mailbox `authorizedUserIds` (admin can type IDs; role authorization is simpler).
- Live OAuth identity linking with real providers remains unverified without test credentials.
