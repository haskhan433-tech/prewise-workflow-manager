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

  it('US1: allows Creator to create a Draft request and rejects Reviewer or invalid inputs', () => {
    const created = createDraftRequest(creator, {
      title: 'Deploy analytics pipeline',
      description: 'Set up nightly ETL job syncing read-only metrics safely.',
    });
    expect(created.status).toBe('Draft');
    expect(created.createdBy).toBe('creator-1');
    expect(created.history).toHaveLength(1);

    expect(() =>
      createDraftRequest(reviewer, {
        title: 'Reviewer draft attempt',
        description: 'Reviewers must not be permitted to create drafts.',
      })
    ).toThrow(ForbiddenError);

    expect(() =>
      createDraftRequest(creator, { title: 'Hi', description: 'short' })
    ).toThrow(ValidationError);

    expect(() =>
      createDraftRequest(creator, {
        title: 'Valid title',
        description: 'Valid long description here.',
        status: 'Approved',
      })
    ).toThrow(ValidationError);
  });

  it('US2: allows Creator to submit Draft -> Submitted and blocks Reviewer submit', () => {
    const draft = createDraftRequest(creator, {
      title: 'Configure SSO callback',
      description: 'Register production redirect URLs cleanly with audit trail.',
    });

    expect(() =>
      transitionRequestStatus(draft.id, reviewer, { targetStatus: 'Submitted' })
    ).toThrow(ForbiddenError);

    const submitted = transitionRequestStatus(draft.id, creator, {
      targetStatus: 'Submitted',
      note: 'Ready for review',
    });
    expect(submitted.status).toBe('Submitted');
    expect(submitted.history).toHaveLength(2);
  });

  it('US3: allows only Reviewer to approve or reject Submitted requests, blocking Draft review', () => {
    const draft = createDraftRequest(creator, {
      title: 'Add audit retention policy',
      description: 'Retain workflow transition records for 365 days safely.',
    });

    // Cannot approve directly from Draft even as Reviewer
    expect(() =>
      transitionRequestStatus(draft.id, reviewer, { targetStatus: 'Approved' })
    ).toThrow(InvalidTransitionError);

    transitionRequestStatus(draft.id, creator, { targetStatus: 'Submitted' });

    // Creator cannot approve their own Submitted request
    expect(() =>
      transitionRequestStatus(draft.id, creator, { targetStatus: 'Approved' })
    ).toThrow(ForbiddenError);

    const approved = transitionRequestStatus(draft.id, reviewer, {
      targetStatus: 'Approved',
      note: 'Looks good',
    });
    expect(approved.status).toBe('Approved');

    // Second request can be rejected from Submitted by Reviewer
    const second = createDraftRequest(creator, {
      title: 'Bypass validation rule',
      description: 'Disable schema checks on staging ingestion endpoints.',
    });
    transitionRequestStatus(second.id, creator, { targetStatus: 'Submitted' });
    const rejected = transitionRequestStatus(second.id, reviewer, {
      targetStatus: 'Rejected',
      note: 'Violates security policy',
    });
    expect(rejected.status).toBe('Rejected');
  });

  it('US4: allows Creator to cancel Draft or Submitted requests, but blocks cancelling Approved', () => {
    const rDraft = createDraftRequest(creator, {
      title: 'Draft to cancel',
      description: 'No longer required after roadmap update this week.',
    });
    const c1 = transitionRequestStatus(rDraft.id, creator, {
      targetStatus: 'Cancelled',
    });
    expect(c1.status).toBe('Cancelled');

    const rSub = createDraftRequest(creator, {
      title: 'Submitted to cancel',
      description: 'Withdrawing submission before reviewer decision arrives.',
    });
    transitionRequestStatus(rSub.id, creator, { targetStatus: 'Submitted' });

    // Reviewer cannot cancel
    expect(() =>
      transitionRequestStatus(rSub.id, reviewer, { targetStatus: 'Cancelled' })
    ).toThrow(ForbiddenError);

    const c2 = transitionRequestStatus(rSub.id, creator, {
      targetStatus: 'Cancelled',
    });
    expect(c2.status).toBe('Cancelled');

    // Approved cannot move to Cancelled
    const rApp = createDraftRequest(creator, {
      title: 'Approved request',
      description: 'Already signed off by manager so must be immutable.',
    });
    transitionRequestStatus(rApp.id, creator, { targetStatus: 'Submitted' });
    transitionRequestStatus(rApp.id, reviewer, { targetStatus: 'Approved' });

    expect(() =>
      transitionRequestStatus(rApp.id, creator, { targetStatus: 'Cancelled' })
    ).toThrow(InvalidTransitionError);
  });

  it('enforces header authentication, draft-only edits, filtering, and centralized validator', () => {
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

    const r = createDraftRequest(creator, {
      title: 'Initial draft title',
      description: 'Initial valid description before editing in draft.',
    });
    const edited = updateDraftRequest(r.id, creator, { title: 'Updated draft title' });
    expect(edited.title).toBe('Updated draft title');

    transitionRequestStatus(r.id, creator, { targetStatus: 'Submitted' });
    expect(() =>
      updateDraftRequest(r.id, creator, { title: 'Blocked edit after submit' })
    ).toThrow(ForbiddenError);

    expect(() => getRequestById('REQ-999999')).toThrow(NotFoundError);
    const filtered = listRequests({ status: 'Submitted' });
    expect(filtered.requests).toHaveLength(1);
    expect(filtered.counts.Submitted).toBe(1);
  });
});
