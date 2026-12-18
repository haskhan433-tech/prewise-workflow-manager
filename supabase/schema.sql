-- Run this script in the Supabase SQL Editor before setting SUPABASE_URL and
-- SUPABASE_SERVICE_ROLE_KEY on the server.
create table if not exists public.workflow_requests (
  id text primary key,
  title text not null check (char_length(title) between 3 and 120),
  description text not null check (char_length(description) between 10 and 2000),
  status text not null check (status in ('Draft', 'Submitted', 'Approved', 'Rejected', 'Cancelled')),
  created_by text not null,
  created_by_name text not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  history jsonb not null default '[]'::jsonb
);

create index if not exists workflow_requests_status_updated_idx
  on public.workflow_requests (status, updated_at desc);

create index if not exists workflow_requests_created_by_idx
  on public.workflow_requests (created_by);

alter table public.workflow_requests enable row level security;

-- The app uses a server-only service-role key. Never put that key in the
-- browser bundle; the service role bypasses RLS by design.
