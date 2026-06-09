# Design Document — campaign-invitations

## Overview

This feature replaces the direct `POST /campaigns/:id/members` endpoint with a consent-based invitation flow. A Dungeon Master sends an invitation to a registered user by email; the user then actively accepts or rejects it. Only on acceptance is a `CampaignMember` record created with role `PLAYER`.

The implementation lives in `src/modules/campaign-invitations` and integrates with the existing `campaigns` and `users` modules. No existing module internals are changed; the new module depends on exported services from those modules.

### Goals

- Enforce user consent before campaign membership is established.
- Provide audit visibility: accepted and rejected invitation records are retained; only cancelled (pending) records are deleted.
- Maintain the same authorization model already used in the campaigns module (JWT guard + role checks).

---

## Architecture

The feature follows the standard NestJS modular pattern used throughout the project.

```
src/modules/campaign-invitations/
├── campaign-invitations.module.ts
├── campaign-invitations.controller.ts
├── invitations.controller.ts
├── campaign-invitations.service.ts
├── entities/
│   └── campaign-invitation.entity.ts
├── enums/
│   └── invitation-status.enum.ts
└── dto/
    ├── send-invitation.dto.ts
    ├── invitation-response.dto.ts
    └── received-invitation.dto.ts
```

### Module dependency graph

```
CampaignInvitationsModule
  ├── imports: TypeOrmModule.forFeature([CampaignInvitation])
  ├── imports: CampaignsModule   (provides CampaignsService)
  ├── imports: UsersModule       (provides UsersService)
  ├── controllers: CampaignInvitationsController
  ├── controllers: InvitationsController
  └── providers: CampaignInvitationsService
```

`CampaignInvitationsModule` does **not** export anything — no other module needs to depend on it directly.

The module is registered in `AppModule` alongside the existing feature modules.

### Routing

Two controllers handle the routes to keep path prefixes clean:

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/campaigns/:campaignId/invitations` | Send invitation (DM only) |
| `GET` | `/campaigns/:campaignId/invitations` | List invitations for campaign (DM only) |
| `GET` | `/invitations/received` | List pending invitations for current user |
| `PATCH` | `/invitations/:id/accept` | Accept invitation (invited user only) |
| `PATCH` | `/invitations/:id/reject` | Reject invitation (invited user only) |
| `DELETE` | `/invitations/:id` | Cancel invitation (DM only) |

The campaign-scoped routes (`/campaigns/:campaignId/invitations`) can live on a separate controller with prefix `campaigns` or share the same controller. A single controller with two route prefixes handled via `@Controller()` is the cleanest approach here — the NestJS controller prefix only sets a base, so individual routes can start with `/campaigns/...` or `/invitations/...` by omitting the class prefix and using full paths on each handler, or by splitting into two thin controllers in the same module. The preferred approach for this project is **two thin controllers** in the same module:

- `CampaignInvitationsController` — prefix `campaigns/:campaignId/invitations`
- `InvitationsController` — prefix `invitations`

Both are registered in `CampaignInvitationsModule` and delegate entirely to `CampaignInvitationsService`.

---

## Components and Interfaces

### CampaignInvitationsService

The single service that contains all business logic. It depends on:

- `Repository<CampaignInvitation>` — for direct invitation CRUD
- `DataSource` — for the accept transaction (update invitation + create member atomically)
- `CampaignsService` — to verify campaign existence and DM membership
- `UsersService` — to look up users by email

**Public methods:**

```typescript
sendInvitation(campaignId: string, requestingUserId: string, dto: SendInvitationDto): Promise<InvitationResponseDto>

listByCampaign(campaignId: string, requestingUserId: string): Promise<InvitationResponseDto[]>

listReceived(userId: string): Promise<ReceivedInvitationDto[]>

accept(invitationId: string, userId: string): Promise<InvitationResponseDto>

reject(invitationId: string, userId: string): Promise<InvitationResponseDto>

cancel(invitationId: string, userId: string): Promise<void>
```

### CampaignInvitationsController (campaign-scoped routes)

Thin controller. Prefix: `campaigns/:campaignId/invitations`. Both handlers are decorated with `@UseGuards(JwtAuthGuard)`.

```typescript
@Post()
send(@Param('campaignId') campaignId: string, @Req() req: AuthenticatedRequest, @Body() dto: SendInvitationDto)

@Get()
list(@Param('campaignId') campaignId: string, @Req() req: AuthenticatedRequest)
```

### InvitationsController (user-scoped routes)

Thin controller. Prefix: `invitations`. All handlers decorated with `@UseGuards(JwtAuthGuard)`.

```typescript
@Get('received')
getReceived(@Req() req: AuthenticatedRequest)

@Patch(':id/accept')
accept(@Param('id') id: string, @Req() req: AuthenticatedRequest)

@Patch(':id/reject')
reject(@Param('id') id: string, @Req() req: AuthenticatedRequest)

@Delete(':id')
cancel(@Param('id') id: string, @Req() req: AuthenticatedRequest)
```

### DTOs

**SendInvitationDto**
```typescript
class SendInvitationDto {
  @IsEmail()
  email: string;
}
```

**InvitationResponseDto** — returned by send, list-by-campaign, accept, reject
```typescript
class InvitationResponseDto {
  id: string;
  campaignId: string;
  invitedUserId: string;
  invitedUsername: string;
  status: InvitationStatus;
  createdAt: Date;
}
```

**ReceivedInvitationDto** — returned by list-received
```typescript
class ReceivedInvitationDto {
  id: string;
  campaignId: string;
  campaignName: string;
  campaignStatus: CampaignStatus;
  status: InvitationStatus;
  createdAt: Date;
}
```

---

## Data Models

### InvitationStatus enum

```typescript
// src/modules/campaign-invitations/enums/invitation-status.enum.ts
export enum InvitationStatus {
  PENDING = 'pending',
  ACCEPTED = 'accepted',
  REJECTED = 'rejected',
}
```

### CampaignInvitation entity

```typescript
@Entity('campaign_invitations')
@Index(['campaignId', 'invitedUserId'])
export class CampaignInvitation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'campaign_id', type: 'uuid' })
  campaignId: string;

  @Column({ name: 'invited_user_id', type: 'uuid' })
  invitedUserId: string;

  @Column({ name: 'status', type: 'enum', enum: InvitationStatus, default: InvitationStatus.PENDING })
  status: InvitationStatus;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ManyToOne(() => Campaign, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'campaign_id' })
  campaign: Campaign;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'invited_user_id' })
  invitedUser: User;
}
```

**Database constraints:**

- Unique index on `(campaign_id, invited_user_id)` filtered to `status = 'pending'` enforces that no two pending invitations can exist for the same pair. This is enforced at the application layer (check before insert) rather than a partial index, because TypeORM does not natively generate filtered unique indexes — the application guard is sufficient and consistent with how `CampaignMember` handles its unique constraint.
- `ON DELETE CASCADE` on both FKs: if a campaign or user is deleted, their invitations are deleted as well.

### Database migration

A new TypeORM migration creates the `campaign_invitations` table with the schema above.

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

The project already includes `fast-check` in devDependencies. Property tests are written with Jest + fast-check, run with a minimum of 100 iterations per property.

### Property 1: Invitation status is always a valid enum value

*For any* invitation record returned by the service (after create, accept, or reject), the status field SHALL be one of `pending`, `accepted`, or `rejected` — never null, undefined, or an arbitrary string.

**Validates: Requirements 7.1, 7.4**

### Property 2: Accepting an invitation always creates exactly one CampaignMember with role PLAYER

*For any* pending invitation, when the invited user accepts it, the system SHALL create exactly one `CampaignMember` record for that `(campaignId, invitedUserId)` pair with `role = PLAYER`, and the invitation status SHALL be `accepted`.

**Validates: Requirements 4.1**

### Property 3: No two pending invitations can exist for the same (campaignId, invitedUserId) pair

*For any* `(campaignId, invitedUserId)` pair, if a pending invitation already exists, a second attempt to send an invitation for the same pair SHALL be rejected with a `409 Conflict` error — regardless of the email used to look up the user.

**Validates: Requirements 1.6, 7.2**

### Property 4: Rejecting an invitation never results in a CampaignMember being created

*For any* pending invitation, when the invited user rejects it, the invitation status SHALL become `rejected` and no `CampaignMember` record SHALL be created or modified for that `(campaignId, invitedUserId)` pair.

**Validates: Requirements 5.1**

### Property 5: Only a pending invitation can transition to accepted or rejected

*For any* invitation that is already in status `accepted` or `rejected`, attempting to accept, reject, or cancel it SHALL be rejected with a `400 Bad Request` error. No state transition is permitted from a terminal status.

**Validates: Requirements 4.4, 5.4, 6.4, 7.4**

### Property 6: DM authorization is enforced on all campaign-scoped operations

*For any* campaign and any user who is not the Dungeon Master of that campaign, attempting to send an invitation or list invitations for that campaign SHALL be rejected with a `403 Forbidden` error.

**Validates: Requirements 1.3, 2.2, 8.4**

### Property 7: Invited user ownership is enforced on accept and reject

*For any* invitation, attempting to accept or reject it with a user ID that does not match `invitedUserId` SHALL be rejected with a `403 Forbidden` error.

**Validates: Requirements 4.3, 5.3, 8.3**

### Property 8: Accepted and rejected invitations are retained and queryable

*For any* invitation that has been accepted or rejected, re-fetching it by ID SHALL return the record with its correct final status — the record SHALL NOT be deleted after a terminal transition.

**Validates: Requirements 7.3**

### Property 9: List-by-campaign returns all invitations for that campaign

*For any* campaign with N invitations (across all statuses), querying the list of invitations for that campaign as the DM SHALL return exactly N entries, each containing the invitation ID, invited user's ID, invited username, status, and creation date.

**Validates: Requirements 2.1, 2.3**

### Property 10: List-received returns only pending invitations for the requesting user

*For any* user who has invitations in multiple statuses (pending, accepted, rejected) across multiple campaigns, `listReceived` SHALL return only the invitations where `status = pending` AND `invitedUserId` matches the requesting user's ID.

**Validates: Requirements 3.1, 3.2, 3.3**

---

## Error Handling

All errors are thrown using NestJS built-in exceptions, consistent with the rest of the codebase.

| Condition | Exception | Message |
|-----------|-----------|---------|
| Invalid email format | `BadRequestException` | Handled by class-validator pipe before service is called |
| DM inviting themselves | `BadRequestException` | `'No puedes invitarte a ti mismo'` |
| Campaign not found | `NotFoundException` | `'Campaña no encontrada'` |
| Email not registered | `NotFoundException` | `'Cuenta no registrada'` |
| Requester is not DM | `ForbiddenException` | `'Solo el Dungeon Master puede gestionar invitaciones'` |
| Target already a member | `ConflictException` | `'El usuario ya es miembro de esta campaña'` |
| Pending invitation already exists | `ConflictException` | `'Ya existe una invitación pendiente para este usuario'` |
| Invitation not found | `NotFoundException` | `'Invitación no encontrada'` |
| Invitation belongs to a different user | `ForbiddenException` | `'No tienes permiso para gestionar esta invitación'` |
| Invitation is not pending (accept/reject) | `BadRequestException` | `'Solo se pueden aceptar o rechazar invitaciones pendientes'` |
| Invitation is not pending (cancel) | `BadRequestException` | `'Solo se pueden cancelar invitaciones pendientes'` |
| Already a member at accept time | `ConflictException` | `'El usuario ya es miembro de esta campaña'` |

**Authorization check order** (fail-fast pattern, consistent with `CampaignsService`):

1. Validate invitation/campaign existence → 404 before any authorization check to avoid information leakage about membership via timing. Exception: for DM operations, checking DM status first can reveal campaign existence — the service checks campaign existence first, then role.
2. Validate requester role / ownership → 403
3. Validate business state (status, membership) → 400 or 409

---

## Testing Strategy

Testing follows the project standards: unit tests for service logic, integration tests for the module wiring, and property-based tests for the universal correctness properties defined above.

### Unit tests — `CampaignInvitationsService`

Each service method gets a dedicated describe block. Dependencies (`CampaignsService`, `UsersService`, `Repository<CampaignInvitation>`, `DataSource`) are mocked with Jest mocks.

Focus areas:
- Happy path for each operation.
- Each guard (existence, authorization, status, membership) is tested in isolation using a single example.
- The accept transaction is tested to confirm both the status update and the member creation happen within the same transaction; if either fails, neither should persist.

### Property-based tests — `CampaignInvitationsService` (fast-check)

One property test per correctness property defined above. Each test:
- Runs a minimum of 100 iterations (`fc.assert(..., { numRuns: 100 })`).
- Uses `fc.record`, `fc.uuid`, `fc.emailAddress`, `fc.constantFrom` to generate inputs.
- Mocks all repository/service dependencies inline to keep tests fast.
- Is tagged with a comment: `// Feature: campaign-invitations, Property N: <title>`

Example shape:

```typescript
// Feature: campaign-invitations, Property 3: No two pending invitations for same pair
it('rejects duplicate pending invitations for any (campaignId, invitedUserId) pair', async () => {
  await fc.assert(
    fc.asyncProperty(fc.uuid(), fc.uuid(), async (campaignId, invitedUserId) => {
      // arrange: mock existing pending invitation
      // act: call sendInvitation
      // assert: ConflictException thrown
    }),
    { numRuns: 100 },
  );
});
```

### Integration tests

A lightweight integration test verifies the module wires correctly: `CampaignInvitationsModule` can be compiled with test doubles for `CampaignsModule` and `UsersModule`. No live database is required.

### Controller tests

Thin controllers are tested with NestJS `supertest` or `@nestjs/testing` to confirm:
- Routes are protected by `JwtAuthGuard` (missing token → 401).
- Request body validation rejects invalid emails (400).
- Correct service methods are called with the right arguments.
