import { describe, it, expect, beforeEach } from 'vitest';
import {
  ForbiddenError,
  InvalidTransitionError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '@/lib/errors';
import {
  createDraftRequest,
  getRequestById,
  listRequests,
  transitionRequestStatus,
  updateDraftRequest,
} from '@/lib/requestService';
import { requestStore } from '@/lib/store';
import { findUserById, resolveActorFromHeaders } from '@/lib/users';
import { validateStatusTransition } from '@/lib/workflow';

const creator = findUserById('creator-1')!;
const reviewer = findUserById('reviewer-1')!;

describe('Prewise Workflow Engine & Service Validation', () => {
  beforeEach(() => {
    requestStore.resetForTests(false);
  });

  it('US1: allows Creator to create a Draft request and rejects Reviewer or invalid inputs', async () => {
    const created = await createDraftRequest(creator, {
      title: 'Deploy analytics pipeline',
      description: 'Set up nightly ETL job syncing read-only metrics safely.',
    });
    expect(created.status).toBe('Draft');
    expect(created.createdBy).toBe('creator-1');
    expect(created.history).toHaveLength(1);

    await expect(
      createDraftRequest(reviewer, {
        title: 'Reviewer draft attempt',
        description: 'Reviewers must not be permitted to create drafts.',
      })
    ).rejects.toThrow(ForbiddenError);

    await expect(createDraftRequest(creator, { title: 'Hi', description: 'short' })).rejects.toThrow(ValidationError);

    await expect(
      createDraftRequest(creator, {
        title: 'Valid title',
        description: 'Valid long description here.',
        status: 'Approved',
      })
    ).rejects.toThrow(ValidationError);
  });

  it('US2: allows Creator to submit Draft -> Submitted and blocks Reviewer submit', async () => {
    const draft = await createDraftRequest(creator, {
      title: 'Configure SSO callback',
      description: 'Register production redirect URLs cleanly with audit trail.',
    });

    await expect(transitionRequestStatus(draft.id, reviewer, { targetStatus: 'Submitted' })).rejects.toThrow(ForbiddenError);

    const submitted = await transitionRequestStatus(draft.id, creator, {
      targetStatus: 'Submitted',
      note: 'Ready for review',
    });
    expect(submitted.status).toBe('Submitted');
    expect(submitted.history).toHaveLength(2);
  });

  it('US3: allows only Reviewer to approve or reject Submitted requests, blocking Draft review', async () => {
    const draft = await createDraftRequest(creator, {
      title: 'Add audit retention policy',
      description: 'Retain workflow transition records for 365 days safely.',
    });

    // Cannot approve directly from Draft even as Reviewer
    await expect(transitionRequestStatus(draft.id, reviewer, { targetStatus: 'Approved' })).rejects.toThrow(InvalidTransitionError);

    await transitionRequestStatus(draft.id, creator, { targetStatus: 'Submitted' });

    // Creator cannot approve their own Submitted request
    await expect(transitionRequestStatus(draft.id, creator, { targetStatus: 'Approved' })).rejects.toThrow(ForbiddenError);

    const approved = await transitionRequestStatus(draft.id, reviewer, {
      targetStatus: 'Approved',
      note: 'Looks good',
    });
    expect(approved.status).toBe('Approved');

    // Second request can be rejected from Submitted by Reviewer
    const second = await createDraftRequest(creator, {
      title: 'Bypass validation rule',
      description: 'Disable schema checks on staging ingestion endpoints.',
    });
    await transitionRequestStatus(second.id, creator, { targetStatus: 'Submitted' });
    const rejected = await transitionRequestStatus(second.id, reviewer, {
      targetStatus: 'Rejected',
      note: 'Violates security policy',
    });
    expect(rejected.status).toBe('Rejected');
  });

  it('US4: allows Creator to cancel Draft or Submitted requests, but blocks cancelling Approved', async () => {
    const rDraft = await createDraftRequest(creator, {
      title: 'Draft to cancel',
      description: 'No longer required after roadmap update this week.',
    });
    const c1 = await transitionRequestStatus(rDraft.id, creator, {
      targetStatus: 'Cancelled',
    });
    expect(c1.status).toBe('Cancelled');

    const rSub = await createDraftRequest(creator, {
      title: 'Submitted to cancel',
      description: 'Withdrawing submission before reviewer decision arrives.',
    });
    await transitionRequestStatus(rSub.id, creator, { targetStatus: 'Submitted' });

    // Reviewer cannot cancel
    await expect(transitionRequestStatus(rSub.id, reviewer, { targetStatus: 'Cancelled' })).rejects.toThrow(ForbiddenError);

    const c2 = await transitionRequestStatus(rSub.id, creator, {
      targetStatus: 'Cancelled',
    });
    expect(c2.status).toBe('Cancelled');

    // Approved cannot move to Cancelled
    const rApp = await createDraftRequest(creator, {
      title: 'Approved request',
      description: 'Already signed off by manager so must be immutable.',
    });
    await transitionRequestStatus(rApp.id, creator, { targetStatus: 'Submitted' });
    await transitionRequestStatus(rApp.id, reviewer, { targetStatus: 'Approved' });

    await expect(transitionRequestStatus(rApp.id, creator, { targetStatus: 'Cancelled' })).rejects.toThrow(InvalidTransitionError);
  });

  it('enforces header authentication, draft-only edits, filtering, and centralized validator', async () => {
    expect(() => resolveActorFromHeaders(new Headers())).toThrow(UnauthorizedError);
    expect(() =>
      resolveActorFromHeaders(new Headers({ 'x-user-id': 'creator-1', 'x-user-role': 'Reviewer' }))
    ).toThrow(UnauthorizedError);

    expect(() =>
      validateStatusTransition({
        currentStatus: 'Approved',
        targetStatus: 'Rejected',
        actorRole: 'Reviewer',
      })
    ).toThrow(InvalidTransitionError);

    const r = await createDraftRequest(creator, {
      title: 'Initial draft title',
      description: 'Initial valid description before editing in draft.',
    });
    const edited = await updateDraftRequest(r.id, creator, { title: 'Updated draft title' });
    expect(edited.title).toBe('Updated draft title');

    await transitionRequestStatus(r.id, creator, { targetStatus: 'Submitted' });
    await expect(updateDraftRequest(r.id, creator, { title: 'Blocked edit after submit' })).rejects.toThrow(ForbiddenError);

    await expect(getRequestById('REQ-999999')).rejects.toThrow(NotFoundError);
    const filtered = await listRequests({ status: 'Submitted' });
    expect(filtered.requests).toHaveLength(1);
    expect(filtered.counts.Submitted).toBe(1);
  });
});
