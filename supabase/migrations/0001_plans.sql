-- Saved gardens, one row per garden. Each gardener can only see and change their own rows.
create table if not exists public.plans (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.plans enable row level security;

create policy "Gardeners manage their own plans"
  on public.plans for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create index if not exists plans_user_updated on public.plans (user_id, updated_at desc);
