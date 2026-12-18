'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Edit3,
  FilePlus2,
  Filter,
  History,
  LoaderCircle,
  Send,
  Sparkles,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type { RequestStatus, User, WorkflowRequest } from '@/lib/types';
import type { ExtractedRequest } from '@/lib/extraction';

interface ApiLogEntry {
  id: number;
  method: string;
  endpoint: string;
  status: number;
  ok: boolean;
  summary: string;
  payload: unknown;
  at: string;
}

const STATUS_BADGE: Record<RequestStatus, string> = {
  Draft: 'bg-slate-100 text-slate-700 border-slate-300',
  Submitted: 'bg-amber-50 text-amber-800 border-amber-300',
  Approved: 'bg-emerald-50 text-emerald-800 border-emerald-300',
  Rejected: 'bg-rose-50 text-rose-800 border-rose-300',
  Cancelled: 'bg-zinc-100 text-zinc-600 border-zinc-300',
};

const ALL_FILTERS: Array<'All' | RequestStatus> = [
  'All',
  'Draft',
  'Submitted',
  'Approved',
  'Rejected',
  'Cancelled',
];

export default function WorkflowConsole({
  initialUsers,
  initialRequests,
  initialCounts,
  structuredExtractionEnabled,
  storageMode,
}: {
  initialUsers: readonly User[];
  initialRequests: WorkflowRequest[];
  initialCounts: Record<RequestStatus, number>;
  structuredExtractionEnabled: boolean;
  storageMode: string;
}) {
  const [users] = useState<readonly User[]>(initialUsers);
  const [activeUserId, setActiveUserId] = useState<string>(initialUsers[0]?.id ?? 'creator-1');
  const [requests, setRequests] = useState<WorkflowRequest[]>(initialRequests);
  const [counts, setCounts] = useState<Record<RequestStatus, number>>(initialCounts);
  const [statusFilter, setStatusFilter] = useState<'All' | RequestStatus>('All');
  const [selectedId, setSelectedId] = useState<string | null>(initialRequests[0]?.id ?? null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [roughNotes, setRoughNotes] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [extraction, setExtraction] = useState<ExtractedRequest | null>(null);
  const [editingDraft, setEditingDraft] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [transitionNote, setTransitionNote] = useState('');

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [apiLogs, setApiLogs] = useState<ApiLogEntry[]>([]);

  const activeUser = useMemo(
    () => users.find((u) => u.id === activeUserId) ?? users[0],
    [users, activeUserId]
  );

  const visibleRequests = useMemo(() => {
    if (statusFilter === 'All') return requests;
    return requests.filter((r) => r.status === statusFilter);
  }, [requests, statusFilter]);

  const selectedRequest = useMemo(
    () => requests.find((r) => r.id === selectedId) ?? visibleRequests[0] ?? null,
    [requests, selectedId, visibleRequests]
  );

  const appendLog = useCallback(
    (entry: Omit<ApiLogEntry, 'id' | 'at'>) => {
      setApiLogs((prev) => [
        { ...entry, id: Date.now() + Math.random(), at: new Date().toLocaleTimeString() },
        ...prev.slice(0, 9),
      ]);
    },
    []
  );

  const refreshRequests = useCallback(async () => {
    const res = await fetch('/api/requests', { cache: 'no-store' });
    const data = await res.json();
    if (res.ok) {
      setRequests(data.requests);
      setCounts(data.counts);
    }
  }, []);

  useEffect(() => {
    setEditingDraft(false);
    if (selectedRequest) {
      setEditTitle(selectedRequest.title);
      setEditDescription(selectedRequest.description);
    }
  }, [selectedRequest?.id, selectedRequest?.title, selectedRequest?.description]);

  async function handleCreateDraft(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    try {
      const res = await fetch('/api/requests', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': activeUser.id,
        },
        body: JSON.stringify({ title, description }),
      });
      const data = await res.json();
      appendLog({
        method: 'POST',
        endpoint: '/api/requests',
        status: res.status,
        ok: res.ok,
        summary: res.ok ? `Created ${data.request.id} (Draft)` : data.error?.message ?? 'Validation error',
        payload: data,
      });

      if (!res.ok) {
        setFeedback({ type: 'err', text: `${res.status}: ${data.error?.message}` });
        return;
      }
      setTitle('');
      setDescription('');
      setSelectedId(data.request.id);
      setFeedback({ type: 'ok', text: `Created ${data.request.id} in Draft status.` });
      await refreshRequests();
    } finally {
      setBusy(false);
    }
  }

  async function handleExtract(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setExtraction(null);
    setExtracting(true);
    try {
      const res = await fetch('/api/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: roughNotes }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: `${res.status}: ${data.error?.message ?? 'Extraction failed.'}` });
        return;
      }
      const extracted = data.extracted as ExtractedRequest;
      setTitle(extracted.title);
      setDescription(extracted.description);
      setExtraction(extracted);
      setFeedback({ type: 'ok', text: 'Structured draft prepared. Review every field before creating it.' });
    } catch {
      setFeedback({ type: 'err', text: 'Could not reach the extraction service. You can still fill the form manually.' });
    } finally {
      setExtracting(false);
    }
  }

  async function handleSaveDraftEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedRequest) return;
    setFeedback(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/requests/${selectedRequest.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': activeUser.id,
        },
        body: JSON.stringify({ title: editTitle, description: editDescription }),
      });
      const data = await res.json();
      appendLog({
        method: 'PATCH',
        endpoint: `/api/requests/${selectedRequest.id}`,
        status: res.status,
        ok: res.ok,
        summary: res.ok ? `Updated ${selectedRequest.id}` : data.error?.message ?? 'Update failed',
        payload: data,
      });
      if (!res.ok) {
        setFeedback({ type: 'err', text: `${res.status}: ${data.error?.message}` });
        return;
      }
      setEditingDraft(false);
      setFeedback({ type: 'ok', text: `Updated draft ${selectedRequest.id}.` });
      await refreshRequests();
    } finally {
      setBusy(false);
    }
  }

  async function handleTransition(targetStatus: RequestStatus, overrideNote?: string) {
    if (!selectedRequest) return;
    setFeedback(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/requests/${selectedRequest.id}/transition`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': activeUser.id,
        },
        body: JSON.stringify({
          targetStatus,
          ...(overrideNote || transitionNote.trim()
            ? { note: overrideNote || transitionNote.trim() }
            : {}),
        }),
      });
      const data = await res.json();
      appendLog({
        method: 'POST',
        endpoint: `/api/requests/${selectedRequest.id}/transition`,
        status: res.status,
        ok: res.ok,
        summary: res.ok
          ? `${selectedRequest.id}: ${selectedRequest.status} -> ${targetStatus}`
          : `${data.error?.code}: ${data.error?.message}`,
        payload: data,
      });

      if (!res.ok) {
        setFeedback({
          type: 'err',
          text: `${res.status} ${data.error?.code}: ${data.error?.message}`,
        });
        return;
      }
      setTransitionNote('');
      setFeedback({
        type: 'ok',
        text: `Moved ${selectedRequest.id} to ${targetStatus}.`,
      });
      await refreshRequests();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      {/* Header & Role Switcher */}
      <header className="mb-6 flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-6 w-6 text-indigo-600" />
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              Request Approval Workflow Manager
            </h1>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Server-checked workflow rules for Draft, Submitted, Approved, Rejected, and Cancelled requests.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
            <span>Active Actor:</span>
            <select
              value={activeUserId}
              onChange={(e) => setActiveUserId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-900 shadow-xs focus:border-indigo-500 focus:outline-none"
            >
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.role})
                </option>
              ))}
            </select>
          </label>

          <span
            className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${
              activeUser.role === 'Creator'
                ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
                : 'border-emerald-200 bg-emerald-50 text-emerald-700'
            }`}
          >
            Role: {activeUser.role}
          </span>
        </div>
      </header>

      <div className="mb-6 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 px-4 py-3 text-xs leading-relaxed text-indigo-950">
          <strong>Assessment demo identities:</strong> switching actors is for walkthroughs only; the sample app has no sign-in system. Do not enter real or confidential requests.
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-700">
          <strong>Storage:</strong> {storageMode} <span className="mx-2 text-slate-300">•</span>
          <strong>AI intake:</strong> {structuredExtractionEnabled ? 'Gemini configured' : 'manual entry available'}
        </div>
      </div>

      {/* Alert Banner */}
      {feedback && (
        <div
          role="status"
          className={`mb-5 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs underline opacity-75 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Filter Pills */}
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <span className="mr-1 inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
          <Filter className="h-3.5 w-3.5" /> Status:
        </span>
        {ALL_FILTERS.map((st) => {
          const count = st === 'All' ? requests.length : counts[st] ?? 0;
          const active = statusFilter === st;
          return (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                active
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              {st} ({count})
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Create Draft + Requests List */}
        <div className="space-y-6 lg:col-span-5">
          <section className="rounded-2xl border border-indigo-100 bg-gradient-to-br from-white via-white to-indigo-50/70 p-5 shadow-sm">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <Sparkles className="h-4 w-4 text-indigo-600" /> Structured AI intake
                </h2>
                <p className="mt-1 text-xs text-slate-600">Turn rough business notes into a reviewable request.</p>
              </div>
              <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${structuredExtractionEnabled ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                {structuredExtractionEnabled ? 'READY' : 'KEY REQUIRED'}
              </span>
            </div>
            <form onSubmit={handleExtract} className="space-y-3">
              <label htmlFor="rough-notes" className="block text-xs font-semibold text-slate-700">Paste unstructured notes</label>
              <textarea
                id="rough-notes"
                rows={4}
                value={roughNotes}
                onChange={(e) => setRoughNotes(e.target.value)}
                maxLength={5000}
                placeholder="Example: Finance needs read-only access to weekly sales data before Monday. Keep production tables untouched and include the EU team."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
              <div className="flex items-center justify-between gap-3">
                <span className="text-[11px] text-slate-500">
                  {structuredExtractionEnabled ? 'Notes are sent to Google Gemini; remove personal or confidential data first.' : 'Add GEMINI_API_KEY on the server to enable extraction.'}
                </span>
                <button
                  type="submit"
                  disabled={!structuredExtractionEnabled || extracting || roughNotes.trim().length < 20}
                  className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {extracting ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                  {extracting ? 'Extracting…' : 'Extract fields'}
                </button>
              </div>
            </form>
            {extraction && (
              <div className="mt-3 rounded-xl border border-indigo-100 bg-white p-3">
                <div className="flex flex-wrap gap-2 text-[11px]">
                  <span className="rounded-full bg-indigo-50 px-2 py-1 font-semibold text-indigo-800">{extraction.category}</span>
                  <span className="rounded-full bg-slate-100 px-2 py-1 font-semibold text-slate-700">{extraction.priority} priority</span>
                </div>
                <p className="mt-2 text-xs font-semibold text-slate-700">Key facts detected</p>
                <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-slate-600">
                  {extraction.keyFacts.map((fact, index) => <li key={`${index}-${fact}`}>{fact}</li>)}
                </ul>
                <p className="mt-2 text-[11px] text-slate-500">Title and description were copied into the form below. Review and edit before creating.</p>
              </div>
            )}
          </section>

          {/* Create Form */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <FilePlus2 className="h-4 w-4 text-indigo-600" /> New Draft Request
              </h2>
              {activeUser.role !== 'Creator' && (
                <span className="text-xs font-medium text-amber-700">
                  Switch to Creator or test 403 below
                </span>
              )}
            </div>
            <form onSubmit={handleCreateDraft} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Title (min 3 chars)
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Grant read access to billing warehouse"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Description (min 10 chars)
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Explain business justification and scope..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
              >
                <FilePlus2 className="h-4 w-4" />
                Create Draft ({activeUser.role})
              </button>
            </form>
          </section>

          {/* Request List */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="mb-3 px-1 text-base font-bold text-slate-900">
              Requests ({visibleRequests.length})
            </h2>
            <div className="space-y-2.5">
              {visibleRequests.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-sm text-slate-500">
                  No requests match &ldquo;{statusFilter}&rdquo;.
                </p>
              ) : (
                visibleRequests.map((req) => {
                  const selected = selectedRequest?.id === req.id;
                  return (
                    <button
                      key={req.id}
                      type="button"
                      onClick={() => setSelectedId(req.id)}
                      className={`w-full rounded-xl border p-3.5 text-left transition ${
                        selected
                          ? 'border-indigo-500 bg-indigo-50/40 ring-1 ring-indigo-500'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-mono font-semibold text-slate-500">
                          {req.id}
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_BADGE[req.status]}`}
                        >
                          {req.status}
                        </span>
                      </div>
                      <h3 className="mt-1 font-semibold text-slate-900">{req.title}</h3>
                      <p className="mt-1 line-clamp-2 text-xs text-slate-600">{req.description}</p>
                      <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                        <span>By {req.createdByName}</span>
                        <span>{req.history.length} events</span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </section>
        </div>

        {/* Right Column: Selected Request Controls, Timeline & Live API Log */}
        <div className="space-y-6 lg:col-span-7">
          {selectedRequest ? (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <span className="text-xs font-mono font-semibold text-indigo-600">
                    {selectedRequest.id} • Created by {selectedRequest.createdByName} ({selectedRequest.createdBy})
                  </span>
                  <h2 className="mt-1 text-xl font-bold text-slate-900">
                    {selectedRequest.title}
                  </h2>
                </div>
                <span
                  className={`rounded-full border px-3 py-1 text-xs font-bold ${STATUS_BADGE[selectedRequest.status]}`}
                >
                  {selectedRequest.status}
                </span>
              </div>

              {editingDraft && selectedRequest.status === 'Draft' ? (
                <form onSubmit={handleSaveDraftEdit} className="mt-4 space-y-3 rounded-xl bg-slate-50 p-4">
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                  <textarea
                    rows={3}
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Save Draft
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingDraft(false)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <div className="mt-4">
                  <p className="text-sm leading-relaxed text-slate-700">
                    {selectedRequest.description}
                  </p>
                  {selectedRequest.status === 'Draft' && activeUser.role === 'Creator' && activeUser.id === selectedRequest.createdBy && (
                    <button
                      type="button"
                      onClick={() => setEditingDraft(true)}
                      className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
                    >
                      <Edit3 className="h-3.5 w-3.5" /> Edit Draft
                    </button>
                  )}
                </div>
              )}

              {/* Transition Action Controls */}
              <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">
                  Workflow Actions (Active Role: {activeUser.role})
                </h3>
                <input
                  type="text"
                  value={transitionNote}
                  onChange={(e) => setTransitionNote(e.target.value)}
                  placeholder="Optional transition note / review decision comment..."
                  className="mt-2.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />

                <div className="mt-3 flex flex-wrap gap-2">
                  {activeUser.role === 'Creator' && selectedRequest.status === 'Draft' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleTransition('Submitted')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                    >
                      <Send className="h-3.5 w-3.5" /> Submit for Review
                    </button>
                  )}

                  {activeUser.role === 'Reviewer' && selectedRequest.status === 'Submitted' && (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleTransition('Approved')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Approve Request
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleTransition('Rejected')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                      >
                        <XCircle className="h-3.5 w-3.5" /> Reject Request
                      </button>
                    </>
                  )}

                  {activeUser.role === 'Creator' && activeUser.id === selectedRequest.createdBy &&
                    (selectedRequest.status === 'Draft' || selectedRequest.status === 'Submitted') && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleTransition('Cancelled')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                      >
                        <XCircle className="h-3.5 w-3.5" /> Cancel Request
                      </button>
                    )}
                </div>

                {/* Live Backend Guardrail Verification Buttons */}
                <div className="mt-4 border-t border-slate-200 pt-3">
                  <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    <ShieldAlert className="h-3.5 w-3.5 text-amber-600" />
                    Test Backend Guardrails Directly:
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleTransition('Approved', 'RBAC verification probe')}
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                    >
                      Attempt Approve ({activeUser.role})
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleTransition('Cancelled', 'State verification probe')}
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                    >
                      Attempt Cancel ({activeUser.role})
                    </button>
                  </div>
                </div>
              </div>

              {/* Status Audit History */}
              <div className="mt-6">
                <h3 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-900">
                  <History className="h-4 w-4 text-slate-500" /> Audit Trail ({selectedRequest.history.length})
                </h3>
                <ol className="space-y-2.5">
                  {selectedRequest.history.map((h, idx) => (
                    <li
                      key={`${h.timestamp}-${idx}`}
                      className="flex flex-col gap-0.5 rounded-lg border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between font-semibold text-slate-800">
                        <span>
                          {h.from ? `${h.from} -> ${h.to}` : `Created as ${h.to}`}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] font-normal text-slate-500">
                          <Clock className="h-3 w-3" /> {new Date(h.timestamp).toLocaleString()}
                        </span>
                      </div>
                      <span className="text-slate-600">
                        Actor: {h.actorName} ({h.actorRole})
                      </span>
                      {h.note && <span className="italic text-slate-500">&ldquo;{h.note}&rdquo;</span>}
                    </li>
                  ))}
                </ol>
              </div>
            </section>
          ) : (
            <section className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              Select a request from the list or create a new Draft.
            </section>
          )}

          {/* Live Backend API Inspector */}
          <section className="rounded-2xl border border-slate-200 bg-slate-950 p-5 text-slate-100 shadow-sm">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Live Backend API Inspection Log
            </h3>
            <div className="mt-3 space-y-2 font-mono text-xs">
              {apiLogs.length === 0 ? (
                <p className="text-slate-500">
                  Perform any create, update, transition, or guardrail test to inspect real HTTP responses.
                </p>
              ) : (
                apiLogs.map((log) => (
                  <div
                    key={log.id}
                    className={`rounded-lg border p-2.5 ${
                      log.ok
                        ? 'border-emerald-800/70 bg-emerald-950/30'
                        : 'border-rose-800/70 bg-rose-950/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span>
                        <strong className={log.ok ? 'text-emerald-400' : 'text-rose-400'}>
                          HTTP {log.status}
                        </strong>{' '}
                        {log.method} {log.endpoint}
                      </span>
                      <span className="text-[10px] text-slate-400">{log.at}</span>
                    </div>
                    <div className="mt-1 text-slate-200">{log.summary}</div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
