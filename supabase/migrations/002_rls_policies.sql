-- Enable Row Level Security on all user-facing and admin tables
alter table public.profiles enable row level security;
alter table public.user_progress enable row level security;
alter table public.achievements enable row level security;
alter table public.user_achievements enable row level security;
alter table public.lesson_categories enable row level security;
alter table public.lessons enable row level security;
alter table public.lesson_quizzes enable row level security;
alter table public.user_lesson_progress enable row level security;
alter table public.puzzles enable row level security;
alter table public.user_puzzle_attempts enable row level security;
alter table public.games enable row level security;
alter table public.game_reviews enable row level security;
alter table public.game_invites enable row level security;
alter table public.matchmaking_queue enable row level security;
alter table public.ratings enable row level security;
alter table public.subscriptions enable row level security;
alter table public.billing_events enable row level security;
alter table public.audit_logs enable row level security;
alter table public.reports enable row level security;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and is_suspended = false
  );
$$;

-- Profiles: own profile + public profiles readable (no private fields exposed in public API projections)
create policy "profiles_select_own_or_public" on public.profiles
  for select using (auth.uid() = id or is_public = true or public.is_admin());

create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id)
  with check (auth.uid() = id);

-- User progress: strictly own rows
create policy "progress_select_own" on public.user_progress
  for select using (auth.uid() = user_id or public.is_admin());
create policy "progress_upsert_own" on public.user_progress
  for insert with check (auth.uid() = user_id);
create policy "progress_update_own" on public.user_progress
  for update using (auth.uid() = user_id);

-- Public published curriculum & puzzles
create policy "lessons_read_published" on public.lessons
  for select using (is_published = true or public.is_admin());
create policy "lessons_admin_write" on public.lessons
  for all using (public.is_admin()) with check (public.is_admin());

create policy "puzzles_read_published" on public.puzzles
  for select using (is_published = true or public.is_admin());
create policy "puzzles_admin_write" on public.puzzles
  for all using (public.is_admin()) with check (public.is_admin());

create policy "achievements_read_all" on public.achievements
  for select using (true);
create policy "achievements_admin_write" on public.achievements
  for all using (public.is_admin()) with check (public.is_admin());

-- User lesson & puzzle progress
create policy "user_lessons_own" on public.user_lesson_progress
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "user_puzzles_own" on public.user_puzzle_attempts
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "user_achievements_own" on public.user_achievements
  for select using (auth.uid() = user_id or public.is_admin());

-- Games: participants only (server service role handles authoritative move writes)
create policy "games_select_participant" on public.games
  for select using (auth.uid() = white_user_id or auth.uid() = black_user_id or public.is_admin());

create policy "game_reviews_own" on public.game_reviews
  for select using (auth.uid() = requested_by_user_id or public.is_admin());

-- Subscriptions: read-only for owner; ONLY server-side Stripe webhook (service role) can write
create policy "subscriptions_select_own" on public.subscriptions
  for select using (auth.uid() = user_id or public.is_admin());

create policy "billing_events_admin_only" on public.billing_events
  for select using (public.is_admin());

create policy "audit_logs_admin_only" on public.audit_logs
  for select using (public.is_admin());

create policy "reports_insert_auth" on public.reports
  for insert with check (auth.uid() = reporter_user_id);
create policy "reports_admin_select" on public.reports
  for select using (public.is_admin());
