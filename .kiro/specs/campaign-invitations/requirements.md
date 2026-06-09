# Requirements Document

## Introduction

This feature introduces a campaign invitation system for the D&D Campaign Manager. Instead of the Dungeon Master adding players directly to a campaign, the DM sends an invitation to a registered user. The invited user can then accept or reject it. Only upon acceptance is the user added as a player member of the campaign.

The existing `POST /campaigns/:id/members` endpoint that adds players directly will be replaced by this invitation flow. The new module lives at `src/modules/campaign-invitations` and integrates with the existing `campaigns` and `users` modules.

## Glossary

- **Invitation_Service**: The NestJS service responsible for creating, querying, and processing campaign invitations.
- **Invitation**: A pending request sent by a Dungeon Master to a registered user to join a campaign as a player.
- **Dungeon_Master**: The campaign member with the `dungeon_master` role who owns and manages the campaign.
- **Invited_User**: The registered user who is the recipient of an invitation, looked up by their email address.
- **Invitation_Status**: The lifecycle state of an invitation: `pending`, `accepted`, or `rejected`.
- **Campaign**: An existing campaign entity managed by the campaigns module.
- **CampaignMember**: The join entity that records a user's membership and role in a campaign.

---

## Requirements

### Requirement 1: Send Invitation

**User Story:** As a Dungeon Master, I want to send an invitation to a registered user, so that they can choose whether to join my campaign.

#### Acceptance Criteria

1. WHEN a Dungeon Master sends an invitation to a user by their email address for a campaign, THE Invitation_Service SHALL create an invitation record with status `pending` and return the new invitation's ID and status to the caller.
2. IF the provided value is not a valid email format, THEN THE Invitation_Service SHALL reject the request with a `400 Bad Request` error before any lookup is performed.
3. IF the requesting user is not the Dungeon Master of the campaign, THEN THE Invitation_Service SHALL reject the request with a `403 Forbidden` error.
4. IF no registered account exists for the provided email address, THEN THE Invitation_Service SHALL reject the request with a `404 Not Found` error and the message "Cuenta no registrada".
5. IF the target user already has an active membership in the campaign, THEN THE Invitation_Service SHALL reject the request with a `409 Conflict` error.
6. IF a `pending` invitation for the same user and campaign already exists, THEN THE Invitation_Service SHALL reject the request with a `409 Conflict` error.
7. IF the campaign does not exist, THEN THE Invitation_Service SHALL reject the request with a `404 Not Found` error.
8. IF the Dungeon Master's own email address is provided as the target, THEN THE Invitation_Service SHALL reject the request with a `400 Bad Request` error.

---

### Requirement 2: List Invitations Sent by the Dungeon Master

**User Story:** As a Dungeon Master, I want to see all invitations I have sent for a campaign, so that I can track their status.

#### Acceptance Criteria

1. WHEN a Dungeon Master requests the list of invitations for a campaign, THE Invitation_Service SHALL return all invitations for that campaign, or an empty list if none exist.
2. IF the requesting user is not the Dungeon Master of the campaign, THEN THE Invitation_Service SHALL reject the request with a `403 Forbidden` error.
3. THE Invitation_Service SHALL include the invitation ID, invited user's ID and username, invitation status (`pending`, `accepted`, or `rejected`), and creation date in each list entry.
4. IF the campaign does not exist, THEN THE Invitation_Service SHALL reject the request with a `404 Not Found` error.

---

### Requirement 3: List Invitations Received by the Authenticated User

**User Story:** As a player, I want to see all pending invitations I have received, so that I can decide which campaigns to join.

#### Acceptance Criteria

1. WHEN an authenticated user requests their received invitations, THE Invitation_Service SHALL return only invitations with status `pending` that are addressed to that user.
2. THE Invitation_Service SHALL include the invitation ID, campaign name, campaign status, invitation status, and creation date in each list entry.
3. IF the authenticated user has no pending invitations, THE Invitation_Service SHALL return an empty list.

---

### Requirement 4: Accept an Invitation

**User Story:** As an invited user, I want to accept a campaign invitation, so that I can join the campaign as a player.

#### Acceptance Criteria

1. WHEN an invited user accepts a pending invitation, THE Invitation_Service SHALL update the invitation status to `accepted`, add the user to the campaign as a player, and return the updated invitation record.
2. IF the invitation does not exist, THEN THE Invitation_Service SHALL reject the request with a `404 Not Found` error.
3. IF the invitation does not belong to the authenticated user, THEN THE Invitation_Service SHALL reject the request with a `403 Forbidden` error.
4. IF the invitation status is not `pending`, THEN THE Invitation_Service SHALL reject the request with a `400 Bad Request` error.
5. IF the user is already a member of the campaign at the time of acceptance, THEN THE Invitation_Service SHALL reject the request with a `409 Conflict` error.

---

### Requirement 5: Reject an Invitation

**User Story:** As an invited user, I want to reject a campaign invitation, so that I can decline joining a campaign I am not interested in.

#### Acceptance Criteria

1. WHEN an invited user rejects a pending invitation, THE Invitation_Service SHALL update the invitation status to `rejected` and return the updated invitation record.
2. IF the invitation does not exist, THEN THE Invitation_Service SHALL reject the request with a `404 Not Found` error.
3. IF the invitation does not belong to the authenticated user, THEN THE Invitation_Service SHALL reject the request with a `403 Forbidden` error.
4. IF the invitation status is not `pending`, THEN THE Invitation_Service SHALL reject the request with a `400 Bad Request` error.

---

### Requirement 6: Cancel an Invitation

**User Story:** As a Dungeon Master, I want to cancel a pending invitation I sent, so that I can revoke an invitation before the user acts on it.

#### Acceptance Criteria

1. WHEN a Dungeon Master cancels a pending invitation, THE Invitation_Service SHALL delete the invitation record and return a confirmation to the requester.
2. IF the invitation does not exist, THEN THE Invitation_Service SHALL reject the request with a `404 Not Found` error.
3. IF the requesting user is not the Dungeon Master of the campaign associated with the invitation, THEN THE Invitation_Service SHALL reject the request with a `403 Forbidden` error.
4. IF the invitation status is not `pending`, THEN THE Invitation_Service SHALL reject the request with a `400 Bad Request` error indicating the invitation can no longer be cancelled.

---

### Requirement 7: Invitation Data Model

**User Story:** As a developer, I want a well-defined invitation entity, so that invitation state is reliably persisted and queried.

#### Acceptance Criteria

1. THE Invitation_Service SHALL persist each invitation with the following fields: invitation ID, campaign ID, invited user ID, status (`pending`, `accepted`, `rejected`), and creation date.
2. THE Invitation_Service SHALL enforce a unique constraint on the combination of campaign ID and invited user ID for invitations with status `pending`; IF this constraint is violated, THE Invitation_Service SHALL return a conflict error.
3. WHEN an invitation is accepted or rejected, THE Invitation_Service SHALL retain the invitation record with its final status queryable, rather than deleting it.
4. THE Invitation_Service SHALL only allow the following status transitions: `pending` → `accepted`, `pending` → `rejected`; any other transition SHALL be rejected with a bad-request error.

---

### Requirement 8: Authorization and Access Control

**User Story:** As a system administrator, I want all invitation endpoints to be protected, so that only authenticated and authorized users can manage invitations.

#### Acceptance Criteria

1. THE Invitation_Service SHALL require a valid JWT Bearer token in the `Authorization` header for all invitation endpoints; a token is considered valid when it is present, correctly signed, and not expired.
2. WHEN a request is made to any invitation endpoint with a missing, malformed, or expired JWT token, THE Invitation_Service SHALL reject the request with a `401 Unauthorized` error without processing the request body.
3. IF a user attempts to accept or reject an invitation where the invitation's `invitedUserId` does not match the authenticated user's ID, THEN THE Invitation_Service SHALL reject the request with a `403 Forbidden` error.
4. IF a user attempts to list or cancel invitations for a campaign where that user is not recorded as the Dungeon Master, THEN THE Invitation_Service SHALL reject the request with a `403 Forbidden` error.
