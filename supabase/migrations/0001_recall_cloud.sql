-- Run this in Supabase SQL Editor before deploying Recall.
create table if not exists public.student_workspaces (
  user_id uuid primary key references auth.users(id) on delete cascade,
  workspace jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.student_workspaces enable row level security;
drop policy if exists "Students read own workspace" on public.student_workspaces;
create policy "Students read own workspace" on public.student_workspaces for select using (auth.uid() = user_id);
drop policy if exists "Students insert own workspace" on public.student_workspaces;
create policy "Students insert own workspace" on public.student_workspaces for insert with check (auth.uid() = user_id);
drop policy if exists "Students update own workspace" on public.student_workspaces;
create policy "Students update own workspace" on public.student_workspaces for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('student-files','student-files',false,52428800,array['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/msword','application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/vnd.openxmlformats-officedocument.presentationml.presentation','text/plain','text/markdown'])
on conflict (id) do update set public=false,file_size_limit=52428800;
drop policy if exists "Students read own files" on storage.objects;
create policy "Students read own files" on storage.objects for select to authenticated using (bucket_id='student-files' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "Students upload own files" on storage.objects;
create policy "Students upload own files" on storage.objects for insert to authenticated with check (bucket_id='student-files' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "Students update own files" on storage.objects;
create policy "Students update own files" on storage.objects for update to authenticated using (bucket_id='student-files' and (storage.foldername(name))[1]=auth.uid()::text) with check (bucket_id='student-files' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "Students delete own files" on storage.objects;
create policy "Students delete own files" on storage.objects for delete to authenticated using (bucket_id='student-files' and (storage.foldername(name))[1]=auth.uid()::text);
