-- google_tokens table for per-user OAuth credentials
create table if not exists public.google_tokens (
  user_id uuid primary key references auth.users(id) on delete cascade,
  access_token text not null,
  refresh_token text not null,
  expiry_ts timestamptz not null,
  scope text not null,
  token_type text not null default 'Bearer',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_google_tokens_user on public.google_tokens(user_id);

-- Row Level Security
alter table public.google_tokens enable row level security;

-- Policies: user can see/update only their row
drop policy if exists "gt_select_own" on public.google_tokens;
create policy "gt_select_own"
  on public.google_tokens for select
  using (auth.uid() = user_id);

drop policy if exists "gt_upsert_own" on public.google_tokens;
create policy "gt_upsert_own"
  on public.google_tokens for insert
  with check (auth.uid() = user_id);

drop policy if exists "gt_update_own" on public.google_tokens;
create policy "gt_update_own"
  on public.google_tokens for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);