-- À coller dans Supabase > SQL Editor, une seule fois.
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null default '',
  profile jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  date date not null,
  duration_min int,
  note text not null default '',
  exercises jsonb not null default '[]',
  created_at timestamptz not null default now()
);
create index if not exists workouts_user_date on public.workouts (user_id, date desc);

alter table public.profiles enable row level security;
alter table public.workouts enable row level security;

-- Chacun ne voit et ne modifie que ses propres données.
create policy "own profile" on public.profiles for all using (auth.uid() = id) with check (auth.uid() = id);
create policy "own workouts" on public.workouts for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
