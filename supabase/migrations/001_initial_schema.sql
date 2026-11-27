-- Chess বাংলা / Phase 3 Initial Database Schema
create extension if not exists "pgcrypto";

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null check (username ~ '^[a-zA-Z0-9_]{3,20}$'),
  display_name text not null check (char_length(display_name) between 1 and 40),
  avatar_url text,
  bio text default '' check (char_length(bio) <= 280),
  role text not null default 'user' check (role in ('user', 'admin')),
  is_suspended boolean not null default false,
  preferred_language text not null default 'bn' check (preferred_language in ('bn', 'en')),
  theme text not null default 'dark' check (theme in ('dark', 'light', 'system')),
  board_theme text not null default 'emerald' check (board_theme in ('classic', 'emerald', 'midnight')),
  piece_theme text not null default 'standard' check (piece_theme in ('standard', 'modern')),
  sound_enabled boolean not null default false,
  is_public boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_progress (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  xp integer not null default 0 check (xp >= 0),
  current_level integer not null default 1 check (current_level >= 1),
  longest_streak integer not null default 0 check (longest_streak >= 0),
  current_streak integer not null default 0 check (current_streak >= 0),
  last_activity_date date,
  puzzles_solved integer not null default 0 check (puzzles_solved >= 0),
  lessons_completed integer not null default 0 check (lessons_completed >= 0),
  games_played integer not null default 0 check (games_played >= 0),
  games_won integer not null default 0 check (games_won >= 0),
  games_lost integer not null default 0 check (games_lost >= 0),
  games_drawn integer not null default 0 check (games_drawn >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists public.achievements (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  title_bn text not null,
  title_en text not null,
  description_bn text not null,
  description_en text not null,
  icon text not null,
  xp_reward integer not null default 20 check (xp_reward >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.user_achievements (
  user_id uuid not null references public.profiles(id) on delete cascade,
  achievement_id uuid not null references public.achievements(id) on delete cascade,
  unlocked_at timestamptz not null default now(),
  primary key (user_id, achievement_id)
);

create table if not exists public.lesson_categories (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  title_bn text not null,
  title_en text not null,
  sort_order integer not null default 0
);

create table if not exists public.lessons (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  category_id uuid references public.lesson_categories(id) on delete set null,
  level text not null check (level in ('new_to_chess', 'beginner', 'intermediate', 'advanced')),
  title_bn text not null,
  title_en text not null,
  summary_bn text not null,
  summary_en text not null,
  content_bn text not null,
  content_en text not null,
  estimated_minutes integer not null default 5 check (estimated_minutes > 0),
  is_premium boolean not null default false,
  is_published boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.lesson_quizzes (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  question_bn text not null,
  question_en text not null,
  options jsonb not null,
  correct_option integer not null check (correct_option >= 0),
  explanation_bn text not null,
  explanation_en text not null
);

create table if not exists public.user_lesson_progress (
  user_id uuid not null references public.profiles(id) on delete cascade,
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  status text not null default 'started' check (status in ('started', 'completed')),
  quiz_score integer,
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);

create table if not exists public.puzzles (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  fen text not null,
  side_to_move text not null check (side_to_move in ('w', 'b')),
  solution jsonb not null,
  title_bn text not null,
  title_en text not null,
  explanation_bn text not null,
  explanation_en text not null,
  hint_bn text not null,
  hint_en text not null,
  theme text not null,
  difficulty text not null check (difficulty in ('beginner', 'intermediate', 'advanced')),
  is_premium boolean not null default false,
  is_daily_eligible boolean not null default true,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_puzzle_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  puzzle_id uuid not null references public.puzzles(id) on delete cascade,
  solved boolean not null default false,
  attempts_count integer not null default 1 check (attempts_count >= 1),
  hints_used integer not null default 0 check (hints_used >= 0),
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.games (
  id uuid primary key default gen_random_uuid(),
  white_user_id uuid references public.profiles(id) on delete set null,
  black_user_id uuid references public.profiles(id) on delete set null,
  game_mode text not null check (game_mode in ('local', 'computer', 'online', 'challenge', 'lan')),
  status text not null default 'active' check (status in ('active', 'completed', 'abandoned')),
  result text not null default '*' check (result in ('1-0', '0-1', '1/2-1/2', '*')),
  result_reason text,
  initial_fen text not null,
  current_fen text not null,
  pgn text not null default '',
  moves jsonb not null default '[]'::jsonb,
  white_time_ms integer,
  black_time_ms integer,
  time_control jsonb not null,
  rated boolean not null default false,
  white_rating_before integer,
  black_rating_before integer,
  white_rating_after integer,
  black_rating_after integer,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.game_reviews (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  requested_by_user_id uuid not null references public.profiles(id) on delete cascade,
  summary_bn text not null,
  summary_en text not null,
  analysis jsonb not null,
  practice_recommendations jsonb not null,
  engine_version text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.game_invites (
  id uuid primary key default gen_random_uuid(),
  sender_user_id uuid not null references public.profiles(id) on delete cascade,
  recipient_user_id uuid references public.profiles(id) on delete set null,
  invite_code text unique not null,
  time_control jsonb not null,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'expired', 'canceled')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists public.matchmaking_queue (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique not null references public.profiles(id) on delete cascade,
  rating integer not null default 1000,
  time_control_key text not null,
  rating_type text not null check (rating_type in ('rapid', 'blitz', 'bullet', 'daily')),
  joined_at timestamptz not null default now()
);

create table if not exists public.ratings (
  user_id uuid not null references public.profiles(id) on delete cascade,
  rating_type text not null check (rating_type in ('rapid', 'blitz', 'bullet', 'daily')),
  rating integer not null default 1000 check (rating >= 100),
  games_played integer not null default 0 check (games_played >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, rating_type)
);

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique not null references public.profiles(id) on delete cascade,
  stripe_customer_id text unique,
  stripe_subscription_id text unique,
  plan text not null default 'free' check (plan in ('free', 'pro', 'master')),
  status text not null default 'free' check (status in ('free', 'trialing', 'active', 'past_due', 'canceled', 'unpaid', 'incomplete')),
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.billing_events (
  id uuid primary key default gen_random_uuid(),
  stripe_event_id text unique not null,
  event_type text not null,
  processed_at timestamptz not null default now(),
  payload_summary jsonb not null default '{}'::jsonb
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_user_id uuid references public.profiles(id) on delete set null,
  target_type text not null check (target_type in ('user', 'game')),
  target_id text not null,
  category text not null,
  reason text not null check (char_length(reason) between 5 and 500),
  status text not null default 'open' check (status in ('open', 'reviewed', 'dismissed')),
  created_at timestamptz not null default now()
);

-- Indexes for frequent queries
create index if not exists idx_games_white_user on public.games(white_user_id);
create index if not exists idx_games_black_user on public.games(black_user_id);
create index if not exists idx_games_status on public.games(status);
create index if not exists idx_matchmaking_queue_tc on public.matchmaking_queue(time_control_key, joined_at);
create index if not exists idx_user_puzzle_attempts_user on public.user_puzzle_attempts(user_id, created_at);
create index if not exists idx_audit_logs_created on public.audit_logs(created_at desc);
