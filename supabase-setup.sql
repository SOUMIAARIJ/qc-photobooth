-- Run in your Supabase project's SQL Editor to enable real photo uploads + QR links.
-- Public read-only storage bucket for photos (auto-expire old photos after 30 days via optional cron).

insert into storage.buckets (id, name, public)
values ('qc-photos', 'qc-photos', true)
on conflict (id) do nothing;

-- Allow anonymous visitors to upload their own booth photo (JPEG/PNG only, max ~8MB handled client-side).
create policy "Anyone can upload booth photos"
on storage.objects for insert
to anon, authenticated
with check (
  bucket_id = 'qc-photos'
  and (storage.foldername(name))[1] = 'public'
);

create policy "Anyone can view booth photos"
on storage.objects for select
to anon, authenticated
using (bucket_id = 'qc-photos');

-- Optional: metadata table for branded /photo/:id pages
create table if not exists public.photo_shares (
  id uuid primary key default gen_random_uuid(),
  storage_path text not null,
  filter_name text not null default 'none',
  created_at timestamptz not null default now()
);

alter table public.photo_shares enable row level security;

create policy "Anyone can insert their photo share"
on public.photo_shares for insert
to anon, authenticated
with check (true);

create policy "Anyone can read a photo share by link"
on public.photo_shares for select
to anon, authenticated
using (true);
