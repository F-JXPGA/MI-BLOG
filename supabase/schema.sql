create table if not exists public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique
    check (username ~ '^[A-Za-z0-9_.-]{3,24}$'),
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.profiles
  add column if not exists is_admin boolean not null default false;

create unique index if not exists profiles_username_lower_uidx
  on public.profiles (lower(username));

create table if not exists public.comment_edit_history (
  id bigint generated always as identity primary key,
  draft_id text not null,
  author_id uuid references auth.users (id) on delete cascade,
  username text not null,
  action text not null check (action in ('escribir', 'eliminar', 'enviar')),
  character text not null default '',
  position integer not null default 0,
  content text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists comment_edit_history_draft_id_idx
  on public.comment_edit_history (draft_id, created_at);

alter table public.comment_edit_history enable row level security;
revoke all on public.comment_edit_history from anon, authenticated;
grant select, insert (draft_id, author_id, username, action, character, position, content)
  on public.comment_edit_history to authenticated;

drop policy if exists "Users can insert their comment history" on public.comment_edit_history;
create policy "Users can insert their comment history"
  on public.comment_edit_history
  for insert
  to authenticated
  with check ((select auth.uid()) = author_id);

drop policy if exists "Admins can read comment history" on public.comment_edit_history;
create policy "Admins can read comment history"
  on public.comment_edit_history
  for select
  to authenticated
  using (
    exists (
      select 1 from public.profiles
      where user_id = (select auth.uid()) and is_admin
    )
  );

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_username text := new.raw_user_meta_data ->> 'username';
begin
  if new_username is null or new_username !~ '^[A-Za-z0-9_.-]{3,24}$' then
    raise exception 'Username must be 3-24 letters, numbers, dots, underscores, or hyphens';
  end if;

  insert into public.profiles (user_id, username)
  values (new.id, new_username);
  return new;
end;
$$;

drop trigger if exists create_profile_after_signup on auth.users;
create trigger create_profile_after_signup
  after insert on auth.users
  for each row execute procedure public.create_profile_for_new_user();

create table if not exists public.comments (
  id bigint generated always as identity primary key,
  parent_id bigint references public.comments (id) on delete cascade,
  username text not null check (char_length(trim(username)) between 1 and 40),
  email text,
  content text not null check (char_length(trim(content)) between 1 and 1000),
  author_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.comments add column if not exists email text;
alter table public.comments add column if not exists author_id uuid references auth.users (id) on delete set null;
alter table public.comments add column if not exists deleted_at timestamptz;
alter table public.comments add column if not exists draft_id text;

create table if not exists public.messages (
  id bigint generated always as identity primary key,
  parent_id bigint references public.messages (id) on delete cascade,
  username text not null check (char_length(trim(username)) between 1 and 40),
  content text not null check (char_length(trim(content)) between 1 and 1000),
  author_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.messages
  add column if not exists parent_id bigint references public.messages (id) on delete cascade;
alter table public.messages add column if not exists deleted_at timestamptz;
alter table public.messages add column if not exists draft_id text;

alter table public.profiles enable row level security;
alter table public.comments enable row level security;
alter table public.messages enable row level security;

revoke all on public.profiles from anon, authenticated;
grant select (user_id, username) on public.profiles to anon;
grant select (user_id, username, is_admin) on public.profiles to authenticated;
drop policy if exists "Anyone can read profiles" on public.profiles;
create policy "Anyone can read profiles"
  on public.profiles
  for select
  to anon
  using (true);
drop policy if exists "Users can read their own profile" on public.profiles;
create policy "Users can read their own profile"
  on public.profiles
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.comments from anon, authenticated;
grant select (id, parent_id, username, content, author_id, created_at)
  on public.comments to anon;
grant select (id, parent_id, username, content, author_id, created_at, deleted_at, draft_id)
  on public.comments to authenticated;
grant insert (parent_id, username, content, author_id, draft_id)
  on public.comments to authenticated;
grant update (deleted_at) on public.comments to authenticated;
grant usage, select on sequence public.comments_id_seq to authenticated;

drop policy if exists "Anyone can read comments" on public.comments;
drop policy if exists "Anyone can add comments" on public.comments;
drop policy if exists "Authenticated users can read comments" on public.comments;
drop policy if exists "Authenticated users can add comments" on public.comments;
drop policy if exists "Admins can read comments" on public.comments;
drop policy if exists "Admins can add comments" on public.comments;
drop policy if exists "Anyone can read active comments" on public.comments;
create policy "Anyone can read active comments"
  on public.comments
  for select
  to anon, authenticated
  using (deleted_at is null);
create policy "Admins can read comments"
  on public.comments
  for select
  to authenticated
  using (
    exists (
      select 1 from public.profiles
      where user_id = (select auth.uid()) and is_admin
    )
  );
create policy "Authenticated users can add comments"
  on public.comments
  for insert
  to authenticated
  with check (
    (select auth.uid()) = author_id
    and username = (
      select profile.username
      from public.profiles as profile
      where profile.user_id = (select auth.uid())
    )
  );
drop policy if exists "Admins can moderate comments" on public.comments;
create policy "Admins can moderate comments"
  on public.comments for update to authenticated
  using (
    exists (
      select 1 from public.profiles
      where user_id = (select auth.uid()) and is_admin
    )
  )
  with check (
    exists (
      select 1 from public.profiles
      where user_id = (select auth.uid()) and is_admin
    )
  );

revoke all on public.messages from anon, authenticated;
grant select (id, parent_id, username, content, author_id, created_at)
  on public.messages to anon;
grant select (id, parent_id, username, content, author_id, created_at, deleted_at, draft_id)
  on public.messages to authenticated;
grant insert (parent_id, username, content, author_id, draft_id)
  on public.messages to authenticated;
grant update (deleted_at) on public.messages to authenticated;
grant usage, select on sequence public.messages_id_seq to authenticated;

drop policy if exists "Anyone can read messages" on public.messages;
drop policy if exists "Authenticated users can read messages" on public.messages;
drop policy if exists "Authenticated users can add messages" on public.messages;
drop policy if exists "Authenticated users can add messages and replies" on public.messages;
drop policy if exists "Anyone can read active messages" on public.messages;
create policy "Anyone can read active messages"
  on public.messages
  for select
  to anon, authenticated
  using (deleted_at is null);
drop policy if exists "Admins can read deleted messages" on public.messages;
create policy "Admins can read deleted messages"
  on public.messages
  for select
  to authenticated
  using (
    deleted_at is not null
    and exists (
      select 1 from public.profiles
      where user_id = (select auth.uid()) and is_admin
    )
  );
drop policy if exists "Admins can moderate messages" on public.messages;
create policy "Admins can moderate messages"
  on public.messages for update to authenticated
  using (
    exists (
      select 1 from public.profiles
      where user_id = (select auth.uid()) and is_admin
    )
  )
  with check (
    exists (
      select 1 from public.profiles
      where user_id = (select auth.uid()) and is_admin
    )
  );
create policy "Authenticated users can add messages and replies"
  on public.messages
  for insert
  to authenticated
  with check (
    (select auth.uid()) = author_id
    and username = (
      select profile.username
      from public.profiles as profile
      where profile.user_id = (select auth.uid())
    )
  );

create table if not exists public.gallery_photos (
  id uuid primary key default gen_random_uuid(),
  image_path text not null,
  alt text not null check (char_length(trim(alt)) between 1 and 200),
  title text not null check (char_length(trim(title)) between 1 and 120),
  description text not null default '',
  display_date text not null default '',
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.gallery_stories (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 1 and 120),
  category text not null check (char_length(trim(category)) between 1 and 40),
  sort_order integer not null default 0,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.gallery_story_photos (
  story_id uuid not null references public.gallery_stories (id) on delete cascade,
  photo_id uuid not null references public.gallery_photos (id) on delete cascade,
  sort_order integer not null default 0,
  primary key (story_id, photo_id)
);

insert into public.gallery_photos (id, image_path, alt, title, description, display_date)
values
  ('00000000-0000-4000-8000-000000000001', 'https://images.unsplash.com/photo-1470770841072-f978cf4d019e?auto=format&fit=crop&w=1400&q=85', 'Lago rodeado de montañas y árboles', 'Entre montañas', 'Un lugar tranquilo para respirar y disfrutar.', 'Fecha de ejemplo · 2024'),
  ('00000000-0000-4000-8000-000000000002', 'https://images.unsplash.com/photo-1490750967868-88aa4486c946?auto=format&fit=crop&w=1400&q=85', 'Flores de colores iluminadas por el sol', 'Flores y primavera', 'Los pequeños detalles también hacen bonito el día.', 'Fecha de ejemplo · 2024'),
  ('00000000-0000-4000-8000-000000000003', 'https://images.unsplash.com/photo-1518837695005-2083093ee35b?auto=format&fit=crop&w=1400&q=85', 'Olas tranquilas junto a la costa', 'Un rato frente al mar', 'Escuchar las olas y dejar pasar el tiempo.', 'Fecha de ejemplo · 2024'),
  ('00000000-0000-4000-8000-000000000004', 'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1000&q=85', 'Sendero verde en medio de la naturaleza', 'Un paseo sin prisa', 'Un paseo sin prisa y un paisaje para recordar.', 'Fecha de ejemplo · 2024'),
  ('00000000-0000-4000-8000-000000000005', 'https://images.unsplash.com/photo-1494972308805-463bc619d34e?auto=format&fit=crop&w=1000&q=85', 'Flores silvestres en un jardín', 'Flores silvestres', 'Me gusta encontrar belleza en las cosas sencillas.', 'Fecha de ejemplo · 2024'),
  ('00000000-0000-4000-8000-000000000006', 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1000&q=85', 'Playa junto al mar en un día soleado', 'Un día de playa', 'De esos lugares a los que siempre dan ganas de volver.', 'Fecha de ejemplo · 2024')
on conflict (id) do nothing;

insert into public.gallery_stories (id, title, category, sort_order)
values
  ('10000000-0000-4000-8000-000000000001', 'Un día en la naturaleza', 'Naturaleza', 0),
  ('10000000-0000-4000-8000-000000000002', 'Flores y detalles', 'Detalles', 1),
  ('10000000-0000-4000-8000-000000000003', 'Escapada al mar', 'Escapadas', 2)
on conflict (id) do nothing;

insert into public.gallery_story_photos (story_id, photo_id, sort_order)
values
  ('10000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', 0),
  ('10000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000004', 1),
  ('10000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000002', 0),
  ('10000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000005', 1),
  ('10000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000003', 0),
  ('10000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000006', 1)
on conflict (story_id, photo_id) do nothing;

alter table public.gallery_photos enable row level security;
alter table public.gallery_stories enable row level security;
alter table public.gallery_story_photos enable row level security;

revoke all on public.gallery_photos, public.gallery_stories, public.gallery_story_photos
  from anon, authenticated;
grant select on public.gallery_photos, public.gallery_stories, public.gallery_story_photos
  to anon, authenticated;
grant insert, update, delete on public.gallery_photos, public.gallery_stories, public.gallery_story_photos
  to authenticated;

drop policy if exists "Anyone can view gallery photos" on public.gallery_photos;
create policy "Anyone can view gallery photos"
  on public.gallery_photos for select to anon, authenticated using (true);
drop policy if exists "Admins can manage gallery photos" on public.gallery_photos;
create policy "Admins can manage gallery photos"
  on public.gallery_photos for all to authenticated
  using (
    exists (
      select 1 from public.profiles
      where user_id = (select auth.uid()) and is_admin
    )
  )
  with check (
    exists (
      select 1 from public.profiles
      where user_id = (select auth.uid()) and is_admin
    )
  );

drop policy if exists "Anyone can view gallery stories" on public.gallery_stories;
create policy "Anyone can view gallery stories"
  on public.gallery_stories for select to anon, authenticated using (true);
drop policy if exists "Admins can manage gallery stories" on public.gallery_stories;
create policy "Admins can manage gallery stories"
  on public.gallery_stories for all to authenticated
  using (
    exists (
      select 1 from public.profiles
      where user_id = (select auth.uid()) and is_admin
    )
  )
  with check (
    exists (
      select 1 from public.profiles
      where user_id = (select auth.uid()) and is_admin
    )
  );

drop policy if exists "Anyone can view story photos" on public.gallery_story_photos;
create policy "Anyone can view story photos"
  on public.gallery_story_photos for select to anon, authenticated using (true);
drop policy if exists "Admins can manage story photos" on public.gallery_story_photos;
create policy "Admins can manage story photos"
  on public.gallery_story_photos for all to authenticated
  using (
    exists (
      select 1 from public.profiles
      where user_id = (select auth.uid()) and is_admin
    )
  )
  with check (
    exists (
      select 1 from public.profiles
      where user_id = (select auth.uid()) and is_admin
    )
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'gallery',
  'gallery',
  true,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Anyone can view gallery images" on storage.objects;
create policy "Anyone can view gallery images"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'gallery');
drop policy if exists "Admins can upload gallery images" on storage.objects;
create policy "Admins can upload gallery images"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'gallery'
    and exists (
      select 1 from public.profiles
      where user_id = (select auth.uid()) and is_admin
    )
  );
drop policy if exists "Admins can update gallery images" on storage.objects;
create policy "Admins can update gallery images"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'gallery'
    and exists (
      select 1 from public.profiles
      where user_id = (select auth.uid()) and is_admin
    )
  )
  with check (
    bucket_id = 'gallery'
    and exists (
      select 1 from public.profiles
      where user_id = (select auth.uid()) and is_admin
    )
  );
drop policy if exists "Admins can delete gallery images" on storage.objects;
create policy "Admins can delete gallery images"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'gallery'
    and exists (
      select 1 from public.profiles
      where user_id = (select auth.uid()) and is_admin
    )
  );
