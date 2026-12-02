-- ============================================================================
-- Portfolio Items Schema & Row Level Security (Supabase Postgres)
-- Run this in your Supabase SQL Editor.
-- ============================================================================

create table if not exists public.portfolio_items (
  id uuid primary key default gen_random_uuid(),
  section text not null check (section in ('videos', 'websites', 'about')),
  category text not null default '',
  title text not null,
  description text,
  media_url text not null,
  media_type text not null check (media_type in ('image', 'video')),
  public_id text,
  live_url text,
  order_index int not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists portfolio_items_section_order_idx
  on public.portfolio_items (section, order_index asc, created_at desc);

-- Enable Row Level Security
alter table public.portfolio_items enable row level security;

-- Policy 1: Public read access for anon and authenticated users
drop policy if exists "Public can read portfolio items" on public.portfolio_items;
create policy "Public can read portfolio items"
  on public.portfolio_items
  for select
  to anon, authenticated
  using (true);

-- Policy 2: Strict admin-only write access (INSERT, UPDATE, DELETE)
-- IMPORTANT: Replace <ADMIN_USER_ID> below with your actual Supabase Auth User UUID
-- (Authentication -> Users -> copy User UID, which must also match ADMIN_USER_ID in .env.local).
drop policy if exists "Admin can insert portfolio items" on public.portfolio_items;
create policy "Admin can insert portfolio items"
  on public.portfolio_items
  for insert
  to authenticated
  with check (auth.uid()::text = '<ADMIN_USER_ID>');

drop policy if exists "Admin can update portfolio items" on public.portfolio_items;
create policy "Admin can update portfolio items"
  on public.portfolio_items
  for update
  to authenticated
  using (auth.uid()::text = '<ADMIN_USER_ID>')
  with check (auth.uid()::text = '<ADMIN_USER_ID>');

drop policy if exists "Admin can delete portfolio items" on public.portfolio_items;
create policy "Admin can delete portfolio items"
  on public.portfolio_items
  for delete
  to authenticated
  using (auth.uid()::text = '<ADMIN_USER_ID>');
