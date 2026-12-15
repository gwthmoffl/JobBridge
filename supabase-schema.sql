create table if not exists public.jobs (
  id text primary key,
  title text not null,
  company text not null,
  location text not null,
  work_mode text not null check (work_mode in ('remote', 'hybrid', 'onsite')),
  category text not null,
  skills text[] not null default '{}',
  company_initial text,
  is_example boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.saved_roles (
  user_id uuid not null references auth.users (id) on delete cascade,
  job_id text not null references public.jobs (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, job_id)
);

alter table public.jobs enable row level security;
alter table public.saved_roles enable row level security;

drop policy if exists "Anyone can read active jobs" on public.jobs;
create policy "Anyone can read active jobs"
  on public.jobs for select
  to anon, authenticated
  using (is_active = true);

drop policy if exists "Users can read their saved roles" on public.saved_roles;
create policy "Users can read their saved roles"
  on public.saved_roles for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can save roles for themselves" on public.saved_roles;
create policy "Users can save roles for themselves"
  on public.saved_roles for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can remove their saved roles" on public.saved_roles;
create policy "Users can remove their saved roles"
  on public.saved_roles for delete
  to authenticated
  using ((select auth.uid()) = user_id);

grant select on public.jobs to anon, authenticated;
grant select, insert, delete on public.saved_roles to authenticated;

insert into public.jobs (id, title, company, location, work_mode, category, skills, company_initial)
values
  ('product-designer-northstar', 'Product Designer', 'Northstar Studio', 'Remote', 'remote', 'design', array['UX research', 'Prototyping', 'Figma'], 'N'),
  ('junior-data-analyst-brightpath', 'Junior Data Analyst', 'Brightpath Labs', 'Bengaluru', 'hybrid', 'data', array['SQL', 'Data storytelling', 'Excel'], 'D'),
  ('ux-designer-fieldwork', 'UX Designer', 'Fieldwork Creative', 'Mumbai', 'onsite', 'design', array['Interaction design', 'Research'], 'F')
on conflict (id) do update set
  title = excluded.title,
  company = excluded.company,
  location = excluded.location,
  work_mode = excluded.work_mode,
  category = excluded.category,
  skills = excluded.skills,
  company_initial = excluded.company_initial,
  is_example = true,
  is_active = true;
