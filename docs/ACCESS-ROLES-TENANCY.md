# ForgeSync access, roles & tenancy

Michael's rule: **an account is not access.** Nobody joins an organisation by
signing up.

## How people get in (owner decides, owner assigns the role)
1. **Invite (owner adds them):** developer/org_admin sends an invite link with
   the role pre-assigned. Links are bound to the invited email, expire in
   14 days, and can be revoked.
2. **Request + approval queue:** a signed-in person with no organisation sees
   only a request screen (no data). They enter the organisation code the owner
   gave them and the role they are requesting. The owner approves or rejects
   in Workers → Approval queue and assigns the exact role at approval.
3. **New organisations:** platform-owner approved. The first organisation on a
   fresh platform can be created directly by its owner (bootstrap); after
   that, only a platform developer creates directly — everyone else requests,
   a developer approves, and the requester becomes that org's Org Admin.
4. **Suspend/reactivate:** owners can suspend a member; suspended, pending or
   rejected memberships see nothing (RLS requires `status='active'`).

## Roles — different dashboard, different menu, different data
| Role | Home dashboard | Sees |
|---|---|---|
| Developer (platform owner) | Platform control, approval queue, organisations, audit | All tenants they belong to; approves new orgs |
| Org Admin (owner) | Organisation health + approvals | Own organisation only; assigns all roles |
| Coordinator | Cover, clocked-in, follow-ups | Own org operations; cannot approve people or assign roles |
| Support Worker | My shifts, clock, notes | Own shifts + participants they support |
| Participant | My supports, plain language | Only their own shared information |
| Family | Upcoming supports & updates | Only consented information about their loved one |

Participant/family are default-deny: only explicitly shared pages open, even
by direct navigation. Demo mode has a sidebar role preview so Michael can
check every dashboard before assigning roles for real.

## Tenancy enforcement (Supabase)
- Every tenant table is organisation-scoped; RLS helpers `is_member` /
  `has_role` require an **active** membership in that exact organisation.
- No global admin: developer powers exist only inside organisations where the
  developer holds an active developer membership (plus platform-owner
  approval of new organisations).
- Composite foreign keys `(participant_id, organisation_id)` etc. block
  cross-organisation references at the database level.
- Last-owner guard: the final active admin cannot be demoted, suspended or
  removed.
- Apply migrations in order; **0008** adds approval status, access requests,
  owner-only invites, email-bound acceptance and tenant FKs. Expose new
  tables under Integrations → Data API settings after applying.
