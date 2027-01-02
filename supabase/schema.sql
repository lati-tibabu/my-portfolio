create extension if not exists "pgcrypto";

create table if not exists public.graphics_items (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  description text not null,
  category text not null,
  image_url text not null default 'https://placehold.co/600x400@2x.png',
  image_path text,
  published_at date not null default current_date,
  details_html text not null,
  author_name text not null default 'latitibabu',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.graphics_items
drop constraint if exists graphics_items_image_url_not_blank;

alter table public.graphics_items
alter column image_url set default 'https://placehold.co/600x400@2x.png';

update public.graphics_items
set image_url = 'https://placehold.co/600x400@2x.png'
where btrim(image_url) = '';

alter table public.graphics_items
add constraint graphics_items_image_url_not_blank
check (btrim(image_url) <> '');

create table if not exists public.marketplace_items (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text not null,
  price text not null,
  category text not null,
  cover_image_url text not null default 'https://placehold.co/600x400@2x.png',
  published_at date not null default current_date,
  details_html text not null,
  version text not null,
  license text not null,
  technical_name text not null,
  website text not null,
  compatibility text,
  warning text,
  live_preview text,
  support_url text,
  contact_email text,
  link text not null,
  downloads text,
  upgrade_url text,
  highlights text[] not null default '{}'::text[],
  screenshots text[] not null default '{}'::text[],
  page_mode text not null default 'structured'
    check (page_mode in ('structured', 'html')),
  custom_html text,
  show_site_chrome boolean not null default true,
  is_draft boolean not null default false,
  author_name text not null default 'latitibabu',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.marketplace_items
  add column if not exists page_mode text not null default 'structured',
  add column if not exists custom_html text,
  add column if not exists show_site_chrome boolean not null default true,
  add column if not exists is_draft boolean not null default false;

create index if not exists marketplace_items_is_draft_idx
  on public.marketplace_items (is_draft, published_at desc);

create table if not exists public.product_assets (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.marketplace_items(id) on delete cascade,
  image_url text not null,
  image_path text not null unique,
  original_filename text,
  alt text not null default '',
  content_type text not null,
  size_bytes bigint not null default 0,
  created_at timestamptz not null default now()
);

alter table public.product_assets
  add column if not exists original_filename text;

create index if not exists product_assets_product_idx
  on public.product_assets (product_id, created_at desc);

create table if not exists public.product_files (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.marketplace_items(id) on delete cascade,
  file_url text not null,
  file_path text not null unique,
  original_filename text not null,
  content_type text not null default 'application/octet-stream',
  size_bytes bigint not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists product_files_product_idx
  on public.product_files (product_id, created_at desc);

alter table public.marketplace_items
  drop constraint if exists marketplace_items_page_mode_check;

alter table public.marketplace_items
  add constraint marketplace_items_page_mode_check
  check (page_mode in ('structured', 'html'));

alter table public.marketplace_items
drop constraint if exists marketplace_items_cover_image_url_not_blank;

alter table public.marketplace_items
alter column cover_image_url set default 'https://placehold.co/600x400@2x.png';

update public.marketplace_items
set cover_image_url = 'https://placehold.co/600x400@2x.png'
where btrim(cover_image_url) = '';

alter table public.marketplace_items
add constraint marketplace_items_cover_image_url_not_blank
check (btrim(cover_image_url) <> '');

create table if not exists public.blog_posts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  excerpt text not null,
  cover_image_url text not null default 'https://placehold.co/600x400@2x.png',
  published_at date not null default current_date,
  tags text[] not null default '{}'::text[],
  details_html text not null,
  content_format text not null default 'html'
    check (content_format in ('html', 'md')),
  is_draft boolean not null default false,
  view_count bigint not null default 0,
  author_name text not null default 'latitibabu',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.blog_comments (
  id uuid primary key default gen_random_uuid(),
  blog_post_id uuid not null references public.blog_posts(id) on delete cascade,
  name text not null default 'Anonymous',
  body text not null,
  is_approved boolean not null default true,
  created_at timestamptz not null default now(),
  constraint blog_comments_name_length check (char_length(name) between 1 and 80),
  constraint blog_comments_body_length check (char_length(body) between 1 and 2000)
);

create index if not exists blog_comments_post_created_idx
  on public.blog_comments (blog_post_id, created_at desc);

alter table public.blog_posts
drop constraint if exists blog_posts_cover_image_url_not_blank;

alter table public.blog_posts
alter column cover_image_url set default 'https://placehold.co/600x400@2x.png';

update public.blog_posts
set cover_image_url = 'https://placehold.co/600x400@2x.png'
where btrim(cover_image_url) = '';

alter table public.blog_posts
add constraint blog_posts_cover_image_url_not_blank
check (btrim(cover_image_url) <> '');

alter table public.blog_posts
add column if not exists content_format text not null default 'html';

alter table public.blog_posts
add column if not exists is_draft boolean not null default false;

alter table public.blog_posts
add column if not exists view_count bigint not null default 0;

create index if not exists blog_posts_view_count_idx
  on public.blog_posts (view_count desc, published_at desc)
  where is_draft = false;

create or replace function public.increment_blog_view(post_slug text)
returns bigint as $$
declare
  next_count bigint;
begin
  update public.blog_posts
  set view_count = view_count + 1
  where slug = post_slug and is_draft = false
  returning view_count into next_count;
  return coalesce(next_count, 0);
end;
$$ language plpgsql security definer set search_path = public;

revoke execute on function public.increment_blog_view(text) from public, anon, authenticated;
grant execute on function public.increment_blog_view(text) to service_role;

alter table public.blog_posts
drop constraint if exists blog_posts_content_format_check;

alter table public.blog_posts
add constraint blog_posts_content_format_check
check (content_format in ('html', 'md'));

create table if not exists public.client_testimonials (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  role text,
  photo_url text,
  photo_path text,
  quote_md text not null,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint client_testimonials_name_not_blank check (btrim(name) <> ''),
  constraint client_testimonials_quote_not_blank check (btrim(quote_md) <> '')
);

create table if not exists public.hero_content (
  id uuid primary key default gen_random_uuid(),
  eyebrow text not null,
  headline text not null,
  body_md text not null,
  cta1_label text,
  cta1_href text,
  cta2_label text,
  cta2_href text,
  cta3_label text,
  cta3_href text,
  image_enabled boolean not null default true,
  image_url text,
  image_path text,
  image_alt text,
  layout text not null default 'text-left-image-right'
    check (layout in ('text-left-image-right', 'image-left-text-right', 'centered')),
  availability_label text,
  availability_value text,
  updated_at timestamptz not null default now(),
  constraint hero_content_headline_not_blank check (btrim(headline) <> '')
);

create table if not exists public.dev_journey_items (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null,
  links jsonb not null default '[]'::jsonb,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint dev_journey_items_title_not_blank check (btrim(title) <> ''),
  constraint dev_journey_items_description_not_blank check (btrim(description) <> '')
);

alter table public.dev_journey_items
  add column if not exists is_featured boolean;

-- Carry forward the featured projects from the original homepage.
update public.dev_journey_items
set is_featured = btrim(title) ~* '^(student productivity hub|schoolstream)\y'
where is_featured is null;

alter table public.dev_journey_items
  alter column is_featured set default false,
  alter column is_featured set not null;

create index if not exists dev_journey_items_sort_idx
  on public.dev_journey_items (sort_order asc, created_at asc);

create table if not exists public.certifications (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  issuer text,
  url text,
  issued_at date,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint certifications_title_not_blank check (btrim(title) <> '')
);

create index if not exists certifications_sort_idx
  on public.certifications (sort_order asc, created_at asc);

-- Stats cards shown on the home page. Ordered by sort_order ascending.
create table if not exists public.stats (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  value text not null,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint stats_label_not_blank check (btrim(label) <> ''),
  constraint stats_value_not_blank check (btrim(value) <> '')
);

create index if not exists stats_sort_idx
  on public.stats (sort_order asc, created_at asc);

-- Profiles extend auth.users with a display name and role for the admin CMS.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  role text not null default 'editor'
    check (role in ('admin', 'editor')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_display_name_not_blank check (btrim(display_name) <> '')
);

-- CMS profiles are provisioned by the Users panel or a trusted operator.
alter table public.profiles alter column role set default 'editor';
drop trigger if exists on_auth_user_created on auth.users;
drop function if exists public.handle_new_user();

-- Helper: true for authenticated admins or service_role requests.
create or replace function public.is_admin_or_service_role()
returns boolean as $$
declare
  jwt_role text;
begin
  jwt_role := current_setting('request.jwt.claims', true)::jsonb->>'role';
  if jwt_role = 'service_role' then
    return true;
  end if;
  return exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
end;
$$ language plpgsql stable security definer;

-- Editors and admins can manage editorial content and portfolio media.
create or replace function public.can_manage_portfolio_content()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('admin', 'editor')
  );
$$;

revoke execute on function public.can_manage_portfolio_content() from public, anon;
grant execute on function public.can_manage_portfolio_content() to authenticated, service_role;

-- Prevent editors from escalating their own role.
create or replace function public.prevent_role_self_escalation()
returns trigger as $$
begin
  if new.role <> old.role and not public.is_admin_or_service_role() then
    raise exception 'Only admins can change roles.';
  end if;
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists prevent_role_self_escalation on public.profiles;
create trigger prevent_role_self_escalation
  before update on public.profiles
  for each row execute function public.prevent_role_self_escalation();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'portfolio-media', 'portfolio-media', true, 10485760,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif']
)
on conflict (id) do update
set file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public, file_size_limit)
values ('product-files', 'product-files', true, 52428800)
on conflict (id) do update
set public = true,
    file_size_limit = excluded.file_size_limit;

alter table public.graphics_items enable row level security;
alter table public.marketplace_items enable row level security;
alter table public.product_assets enable row level security;
alter table public.product_files enable row level security;
alter table public.blog_posts enable row level security;
alter table public.blog_comments enable row level security;
alter table public.client_testimonials enable row level security;
alter table public.hero_content enable row level security;
alter table public.dev_journey_items enable row level security;
alter table public.certifications enable row level security;
alter table public.stats enable row level security;
alter table public.profiles enable row level security;

drop policy if exists "Public can read graphics items" on public.graphics_items;
create policy "Public can read graphics items"
on public.graphics_items
for select
to anon, authenticated
using (true);

drop policy if exists "Authenticated can insert graphics items" on public.graphics_items;
create policy "Authenticated can insert graphics items"
on public.graphics_items
for insert
to authenticated
with check (public.can_manage_portfolio_content());

drop policy if exists "Authenticated can update graphics items" on public.graphics_items;
create policy "Authenticated can update graphics items"
on public.graphics_items
for update
to authenticated
using (public.can_manage_portfolio_content())
with check (public.can_manage_portfolio_content());

drop policy if exists "Authenticated can delete graphics items" on public.graphics_items;
create policy "Authenticated can delete graphics items"
on public.graphics_items
for delete
to authenticated
using (public.can_manage_portfolio_content());

drop policy if exists "Public can read marketplace items" on public.marketplace_items;
drop policy if exists "Public can read published marketplace items" on public.marketplace_items;
create policy "Public can read published marketplace items"
on public.marketplace_items
for select
to anon
using (is_draft = false);

drop policy if exists "Authenticated can read marketplace items" on public.marketplace_items;
create policy "Authenticated can read marketplace items"
on public.marketplace_items
for select
to authenticated
using (is_draft = false or public.can_manage_portfolio_content());

drop policy if exists "CMS users can read product assets" on public.product_assets;
create policy "CMS users can read product assets"
on public.product_assets
for select
to authenticated
using (public.can_manage_portfolio_content());

drop policy if exists "CMS users can insert product assets" on public.product_assets;
create policy "CMS users can insert product assets"
on public.product_assets
for insert
to authenticated
with check (public.can_manage_portfolio_content());

drop policy if exists "CMS users can update product assets" on public.product_assets;
create policy "CMS users can update product assets"
on public.product_assets
for update
to authenticated
using (public.can_manage_portfolio_content())
with check (public.can_manage_portfolio_content());

drop policy if exists "CMS users can delete product assets" on public.product_assets;
create policy "CMS users can delete product assets"
on public.product_assets
for delete
to authenticated
using (public.can_manage_portfolio_content());

drop policy if exists "CMS users can read product files" on public.product_files;
create policy "CMS users can read product files"
on public.product_files
for select
to authenticated
using (public.can_manage_portfolio_content());

drop policy if exists "CMS users can insert product files" on public.product_files;
create policy "CMS users can insert product files"
on public.product_files
for insert
to authenticated
with check (public.can_manage_portfolio_content());

drop policy if exists "CMS users can update product files" on public.product_files;
create policy "CMS users can update product files"
on public.product_files
for update
to authenticated
using (public.can_manage_portfolio_content())
with check (public.can_manage_portfolio_content());

drop policy if exists "CMS users can delete product files" on public.product_files;
create policy "CMS users can delete product files"
on public.product_files
for delete
to authenticated
using (public.can_manage_portfolio_content());

drop policy if exists "CMS users can read product files metadata" on storage.objects;
create policy "CMS users can read product files metadata"
on storage.objects
for select
to authenticated
using (bucket_id = 'product-files' and public.can_manage_portfolio_content());

drop policy if exists "CMS users can upload product files" on storage.objects;
create policy "CMS users can upload product files"
on storage.objects
for insert
to authenticated
with check (bucket_id = 'product-files' and public.can_manage_portfolio_content());

drop policy if exists "CMS users can update product files" on storage.objects;
create policy "CMS users can update product files"
on storage.objects
for update
to authenticated
using (bucket_id = 'product-files' and public.can_manage_portfolio_content())
with check (bucket_id = 'product-files' and public.can_manage_portfolio_content());

drop policy if exists "CMS users can delete product files" on storage.objects;
create policy "CMS users can delete product files"
on storage.objects
for delete
to authenticated
using (bucket_id = 'product-files' and public.can_manage_portfolio_content());

drop policy if exists "Authenticated can insert marketplace items" on public.marketplace_items;
create policy "Authenticated can insert marketplace items"
on public.marketplace_items
for insert
to authenticated
with check (public.can_manage_portfolio_content());

drop policy if exists "Authenticated can update marketplace items" on public.marketplace_items;
create policy "Authenticated can update marketplace items"
on public.marketplace_items
for update
to authenticated
using (public.can_manage_portfolio_content())
with check (public.can_manage_portfolio_content());

drop policy if exists "Authenticated can delete marketplace items" on public.marketplace_items;
create policy "Authenticated can delete marketplace items"
on public.marketplace_items
for delete
to authenticated
using (public.can_manage_portfolio_content());

drop policy if exists "Public can read blog posts" on public.blog_posts;
drop policy if exists "Public can read published blog posts" on public.blog_posts;
create policy "Public can read published blog posts"
on public.blog_posts
for select
to anon
using (is_draft = false);

drop policy if exists "Authenticated can read blog posts" on public.blog_posts;
create policy "Authenticated can read blog posts"
on public.blog_posts
for select
to authenticated
using (is_draft = false or public.can_manage_portfolio_content());

drop policy if exists "Authenticated can insert blog posts" on public.blog_posts;
create policy "Authenticated can insert blog posts"
on public.blog_posts
for insert
to authenticated
with check (public.can_manage_portfolio_content());

drop policy if exists "Authenticated can update blog posts" on public.blog_posts;
create policy "Authenticated can update blog posts"
on public.blog_posts
for update
to authenticated
using (public.can_manage_portfolio_content())
with check (public.can_manage_portfolio_content());

drop policy if exists "Authenticated can delete blog posts" on public.blog_posts;
create policy "Authenticated can delete blog posts"
on public.blog_posts
for delete
to authenticated
using (public.can_manage_portfolio_content());

drop policy if exists "Public can read approved blog comments" on public.blog_comments;
create policy "Public can read approved blog comments"
on public.blog_comments
for select
to anon, authenticated
using (is_approved = true);

drop policy if exists "Anonymous can add blog comments" on public.blog_comments;
create policy "Anonymous can add blog comments"
on public.blog_comments
for insert
to anon, authenticated
with check (is_approved = true);

drop policy if exists "Authenticated can moderate blog comments" on public.blog_comments;
create policy "Authenticated can moderate blog comments"
on public.blog_comments
for update
to authenticated
using (public.can_manage_portfolio_content())
with check (public.can_manage_portfolio_content());

drop policy if exists "Authenticated can delete blog comments" on public.blog_comments;
create policy "Authenticated can delete blog comments"
on public.blog_comments
for delete
to authenticated
using (public.can_manage_portfolio_content());

drop policy if exists "Public can read published testimonials" on public.client_testimonials;
create policy "Public can read published testimonials"
on public.client_testimonials
for select
to anon
using (is_published = true);

drop policy if exists "Authenticated can read testimonials" on public.client_testimonials;
create policy "Authenticated can read testimonials"
on public.client_testimonials
for select
to authenticated
using (is_published = true or public.can_manage_portfolio_content());

drop policy if exists "Authenticated can insert testimonials" on public.client_testimonials;
create policy "Authenticated can insert testimonials"
on public.client_testimonials
for insert
to authenticated
with check (public.can_manage_portfolio_content());

drop policy if exists "Authenticated can update testimonials" on public.client_testimonials;
create policy "Authenticated can update testimonials"
on public.client_testimonials
for update
to authenticated
using (public.can_manage_portfolio_content())
with check (public.can_manage_portfolio_content());

drop policy if exists "Authenticated can delete testimonials" on public.client_testimonials;
create policy "Authenticated can delete testimonials"
on public.client_testimonials
for delete
to authenticated
using (public.can_manage_portfolio_content());

drop policy if exists "Public can read hero content" on public.hero_content;
create policy "Public can read hero content"
on public.hero_content
for select
to anon, authenticated
using (true);

drop policy if exists "Authenticated can insert hero content" on public.hero_content;
create policy "Authenticated can insert hero content"
on public.hero_content
for insert
to authenticated
with check (public.is_admin_or_service_role());

drop policy if exists "Authenticated can update hero content" on public.hero_content;
create policy "Authenticated can update hero content"
on public.hero_content
for update
to authenticated
using (public.is_admin_or_service_role())
with check (public.is_admin_or_service_role());

drop policy if exists "Authenticated can delete hero content" on public.hero_content;
create policy "Authenticated can delete hero content"
on public.hero_content
for delete
to authenticated
using (public.is_admin_or_service_role());

drop policy if exists "Public can read dev journey items" on public.dev_journey_items;
create policy "Public can read dev journey items"
on public.dev_journey_items
for select
to anon, authenticated
using (true);

drop policy if exists "Authenticated can insert dev journey items" on public.dev_journey_items;
create policy "Authenticated can insert dev journey items"
on public.dev_journey_items
for insert
to authenticated
with check (public.is_admin_or_service_role());

drop policy if exists "Authenticated can update dev journey items" on public.dev_journey_items;
create policy "Authenticated can update dev journey items"
on public.dev_journey_items
for update
to authenticated
using (public.is_admin_or_service_role())
with check (public.is_admin_or_service_role());

drop policy if exists "Authenticated can delete dev journey items" on public.dev_journey_items;
create policy "Authenticated can delete dev journey items"
on public.dev_journey_items
for delete
to authenticated
using (public.is_admin_or_service_role());

drop policy if exists "Public can read certifications" on public.certifications;
create policy "Public can read certifications"
on public.certifications
for select
to anon, authenticated
using (true);

drop policy if exists "Authenticated can insert certifications" on public.certifications;
create policy "Authenticated can insert certifications"
on public.certifications
for insert
to authenticated
with check (public.is_admin_or_service_role());

drop policy if exists "Authenticated can update certifications" on public.certifications;
create policy "Authenticated can update certifications"
on public.certifications
for update
to authenticated
using (public.is_admin_or_service_role())
with check (public.is_admin_or_service_role());

drop policy if exists "Authenticated can delete certifications" on public.certifications;
create policy "Authenticated can delete certifications"
on public.certifications
for delete
to authenticated
using (public.is_admin_or_service_role());

drop policy if exists "Public can read stats" on public.stats;
create policy "Public can read stats"
on public.stats
for select
to anon, authenticated
using (true);

drop policy if exists "Authenticated can insert stats" on public.stats;
create policy "Authenticated can insert stats"
on public.stats
for insert
to authenticated
with check (public.is_admin_or_service_role());

drop policy if exists "Authenticated can update stats" on public.stats;
create policy "Authenticated can update stats"
on public.stats
for update
to authenticated
using (public.is_admin_or_service_role())
with check (public.is_admin_or_service_role());

drop policy if exists "Authenticated can delete stats" on public.stats;
create policy "Authenticated can delete stats"
on public.stats
for delete
to authenticated
using (public.is_admin_or_service_role());

drop policy if exists "Authenticated can read all profiles" on public.profiles;
drop policy if exists "Authenticated can read own or admin profiles" on public.profiles;
create policy "Authenticated can read own or admin profiles"
on public.profiles
for select
to authenticated
using (id = auth.uid() or public.is_admin_or_service_role());

drop policy if exists "Authenticated can insert own profile" on public.profiles;
drop policy if exists "Authenticated can insert own or admin profiles" on public.profiles;
drop policy if exists "Authenticated can update own profile" on public.profiles;
drop policy if exists "Authenticated can update own or admin profiles" on public.profiles;
create policy "Authenticated can update own or admin profiles"
on public.profiles
for update
to authenticated
using (id = auth.uid() or public.is_admin_or_service_role())
with check (id = auth.uid() or public.is_admin_or_service_role());

-- Public delivery uses the bucket's public URL. Object listing and writes require CMS access.
drop policy if exists "Public can read portfolio media" on storage.objects;
drop policy if exists "CMS users can read portfolio media metadata" on storage.objects;
create policy "CMS users can read portfolio media metadata"
on storage.objects
for select
to authenticated
using (bucket_id = 'portfolio-media' and public.can_manage_portfolio_content());

drop policy if exists "Authenticated can upload portfolio media" on storage.objects;
create policy "Authenticated can upload portfolio media"
on storage.objects
for insert
to authenticated
with check (bucket_id = 'portfolio-media' and public.can_manage_portfolio_content());

drop policy if exists "Authenticated can update portfolio media" on storage.objects;
create policy "Authenticated can update portfolio media"
on storage.objects
for update
to authenticated
using (bucket_id = 'portfolio-media' and public.can_manage_portfolio_content())
with check (bucket_id = 'portfolio-media' and public.can_manage_portfolio_content());

drop policy if exists "Authenticated can delete portfolio media" on storage.objects;
create policy "Authenticated can delete portfolio media"
on storage.objects
for delete
to authenticated
using (bucket_id = 'portfolio-media' and public.can_manage_portfolio_content());

-- OAuth clients, short-lived authorization codes, and revocable MCP tokens.
-- All access is through the service role from the MCP OAuth handlers.
create table if not exists public.mcp_oauth_clients (
  client_id text primary key,
  client_name text not null,
  redirect_uris text[] not null,
  created_at timestamptz not null default now()
);

create table if not exists public.mcp_oauth_codes (
  code_hash text primary key,
  client_id text not null references public.mcp_oauth_clients(client_id) on delete cascade,
  redirect_uri text not null,
  code_challenge text not null,
  scope text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  resource text not null,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists mcp_oauth_codes_expiry_idx
  on public.mcp_oauth_codes (expires_at);

create table if not exists public.mcp_oauth_tokens (
  access_token_hash text primary key,
  refresh_token_hash text unique,
  client_id text not null references public.mcp_oauth_clients(client_id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  scope text not null,
  resource text not null,
  access_expires_at timestamptz not null,
  refresh_expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists mcp_oauth_tokens_expiry_idx
  on public.mcp_oauth_tokens (access_expires_at)
  where revoked_at is null;

alter table public.mcp_oauth_clients enable row level security;
alter table public.mcp_oauth_codes enable row level security;
alter table public.mcp_oauth_tokens enable row level security;

revoke all on public.mcp_oauth_clients from anon, authenticated;
revoke all on public.mcp_oauth_codes from anon, authenticated;
revoke all on public.mcp_oauth_tokens from anon, authenticated;
grant all on public.mcp_oauth_clients to service_role;
grant all on public.mcp_oauth_codes to service_role;
grant all on public.mcp_oauth_tokens to service_role;

-- Named, revocable API keys for Streamable HTTP MCP clients.
-- Only SHA-256 hashes are stored; all access goes through the service role.
create table if not exists public.mcp_api_keys (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 80),
  key_prefix text not null check (length(key_prefix) between 4 and 24),
  key_hash text not null unique,
  user_id uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz,
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists mcp_api_keys_created_idx
  on public.mcp_api_keys (created_at desc);

create index if not exists mcp_api_keys_active_expiry_idx
  on public.mcp_api_keys (expires_at)
  where revoked_at is null;

alter table public.mcp_api_keys enable row level security;
revoke all on public.mcp_api_keys from anon, authenticated;
grant all on public.mcp_api_keys to service_role;

-- Keep all PDFs in private Supabase Storage. Only the application serves the active file.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('portfolio-resumes', 'portfolio-resumes', false, 10485760, array['application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create table if not exists public.resume_versions (
  id uuid primary key,
  version integer generated always as identity unique,
  filename text not null check (char_length(filename) between 5 and 255),
  storage_path text not null unique check (storage_path ~ '^versions/[0-9a-f-]{36}[.]pdf$'),
  file_size integer not null check (file_size between 1 and 10485760),
  mime_type text not null default 'application/pdf' check (mime_type = 'application/pdf'),
  uploaded_at timestamptz not null default now(),
  active boolean not null default false
);

create unique index if not exists resume_versions_one_active
  on public.resume_versions (active) where active;

alter table public.resume_versions enable row level security;
revoke all on public.resume_versions from public, anon, authenticated;
grant select, insert, update on public.resume_versions to service_role;
grant usage on sequence public.resume_versions_version_seq to service_role;

-- Serialize publication and restore. Keep the previous active version until the
-- replacement object exists and the database transaction can commit.
create or replace function public.activate_resume_version(
  p_id uuid, p_storage_path text default null, p_filename text default null,
  p_file_size integer default null
)
returns public.resume_versions
language plpgsql
set search_path = ''
as $$
declare
  target public.resume_versions;
begin
  perform pg_catalog.pg_advisory_xact_lock(689200764123);
  select * into target from public.resume_versions where id = p_id;

  if p_storage_path is not null and target.id is not null then
    return target;
  end if;

  if p_storage_path is not null then
    insert into public.resume_versions (id, filename, storage_path, file_size)
      values (p_id, p_filename, p_storage_path, p_file_size) returning * into target;
  elsif target.id is null then
    raise no_data_found using message = 'Resume version not found.';
  end if;

  if not exists (
    select 1 from storage.objects
      where bucket_id = 'portfolio-resumes' and name = target.storage_path
        and metadata->>'size' = target.file_size::text
  ) then
    raise no_data_found using message = 'Resume PDF is missing or its size changed.';
  end if;

  update public.resume_versions set active = false where active and id <> target.id;
  update public.resume_versions set active = true where id = target.id returning * into target;
  return target;
end;
$$;

revoke execute on function public.activate_resume_version(uuid, text, text, integer)
  from public, anon, authenticated;
grant execute on function public.activate_resume_version(uuid, text, text, integer) to service_role;

-- Private notes. Only admins (and the service role) can read or write.
create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  content text not null default '',
  tags text[] not null default '{}',
  is_pinned boolean not null default false,
  -- Unguessable token enables a public read-only link; null means private.
  share_token text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.notes add column if not exists share_token text unique;
alter table public.notes add column if not exists cover_image_url text;
alter table public.notes add column if not exists show_cover_on_note boolean not null default true;
alter table public.notes add column if not exists share_show_header boolean not null default true;
alter table public.notes add column if not exists share_reader_options jsonb not null default '{}'::jsonb;
-- When true, an HTML note fills the whole window as its own page instead of sitting inside the note layout.
alter table public.notes add column if not exists html_full_page boolean not null default false;
-- Optional readable name for a shared note, e.g. notes.latitibabu.com/exam-schedule.
-- A note is public only while share_token is set; the name alone never exposes it.
alter table public.notes add column if not exists share_name text unique;
alter table public.notes drop constraint if exists notes_share_name_format;
alter table public.notes add constraint notes_share_name_format check (
  char_length(share_name) between 2 and 60
  and share_name ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
  and share_name !~ '^[a-f0-9]{16,}$'
);

create index if not exists notes_updated_at_idx on public.notes (is_pinned desc, updated_at desc);

create table if not exists public.note_folders (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80 and name = btrim(name))
);

alter table public.note_folders
  add column if not exists parent_id uuid references public.note_folders(id) on delete restrict;

create unique index if not exists note_folders_parent_name_idx
  on public.note_folders (parent_id, lower(name)) nulls not distinct;
drop index if exists public.note_folders_name_idx;

create or replace function public.check_note_folder_parent()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  ancestor_id uuid := new.parent_id;
begin
  while ancestor_id is not null loop
    if ancestor_id = new.id then
      raise check_violation using message = 'A folder cannot be inside itself or one of its subfolders.';
    end if;

    -- Keep each ancestor in place while validating this change.
    select folder.parent_id into ancestor_id
    from public.note_folders folder
    where folder.id = ancestor_id
    for share;

    if not found then
      raise foreign_key_violation using message = 'That parent folder is no longer available.';
    end if;
  end loop;
  return new;
end;
$$;

drop trigger if exists note_folders_check_parent on public.note_folders;
create trigger note_folders_check_parent
  before insert or update of parent_id on public.note_folders
  for each row execute function public.check_note_folder_parent();

alter table public.note_folders enable row level security;
revoke all on public.note_folders from public, anon;
grant select, insert, update, delete on public.note_folders to authenticated, service_role;

drop policy if exists "Admins manage note folders" on public.note_folders;
create policy "Admins manage note folders" on public.note_folders
  for all to authenticated
  using (public.is_admin_or_service_role())
  with check (public.is_admin_or_service_role());

alter table public.notes add column if not exists folder_id uuid references public.note_folders(id) on delete set null;
create index if not exists notes_folder_idx on public.notes (folder_id, is_pinned desc, updated_at desc);

alter table public.note_folders add column if not exists share_token text unique;

-- Resolve the share and its requested member in one database snapshot.
create or replace function public.read_shared_note_folder(
  p_token text,
  p_folder_id uuid default null,
  p_note_id uuid default null,
  p_offset integer default 0
)
returns jsonb
language sql stable
set search_path = ''
as $$
  with recursive
  root as (
    select id from public.note_folders where share_token = p_token
  ),
  requested_note as (
    select id, folder_id, slug, title, content, tags, is_pinned, share_show_header,
           share_reader_options, show_cover_on_note, html_full_page, cover_image_url, created_at, updated_at
    from public.notes
    where id = p_note_id
  ),
  target as (
    select folder.id, folder.name, folder.parent_id
    from public.note_folders folder
    where folder.id = case when p_note_id is not null then (select folder_id from requested_note)
                           else coalesce(p_folder_id, (select id from root)) end
  ),
  ancestors(id, parent_id) as (
    select id, parent_id from target
    union
    select folder.id, folder.parent_id
    from public.note_folders folder join ancestors on folder.id = ancestors.parent_id
  ),
  visible_folder as (
    select target.id, target.name, case when target.id <> root.id then target.parent_id end as parent_id
    from target cross join root
    where exists (select 1 from ancestors where ancestors.id = root.id)
  ),
  entries as (
    select 'folder' as kind, folder.id, folder.name as title
    from public.note_folders folder join visible_folder on folder.parent_id = visible_folder.id
    where p_note_id is null
    union all
    select 'note' as kind, note.id, note.title
    from public.notes note join visible_folder on note.folder_id = visible_folder.id
    where p_note_id is null
  ),
  entry_page as (
    select kind, id, title from entries order by kind, lower(title), id
    limit 31 offset greatest(p_offset, 0)
  )
  select jsonb_build_object(
    'folder', to_jsonb(visible_folder),
    'note', (select to_jsonb(requested_note) - 'folder_id' from requested_note),
    'entries', coalesce((select jsonb_agg(to_jsonb(entry_page) order by kind, lower(title), id) from entry_page), '[]'::jsonb)
  )
  from visible_folder;
$$;

revoke all on function public.read_shared_note_folder(text, uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.read_shared_note_folder(text, uuid, uuid, integer) to service_role;

create or replace function public.touch_notes_updated_at()
returns trigger as $$
begin
  -- Moving a note is a library action. Retain its edit date if only its folder changed.
  if new.folder_id is distinct from old.folder_id
    and (to_jsonb(new) - 'folder_id') = (to_jsonb(old) - 'folder_id') then
    return new;
  end if;
  new.updated_at = now();
  return new;
end;
$$ language plpgsql set search_path = public;

drop trigger if exists notes_touch_updated_at on public.notes;
create trigger notes_touch_updated_at
  before update on public.notes
  for each row execute function public.touch_notes_updated_at();

alter table public.notes enable row level security;

drop policy if exists "Admins can read notes" on public.notes;
create policy "Admins can read notes" on public.notes
for select to authenticated using (public.is_admin_or_service_role());

drop policy if exists "Admins can insert notes" on public.notes;
create policy "Admins can insert notes" on public.notes
for insert to authenticated with check (public.is_admin_or_service_role());

drop policy if exists "Admins can update notes" on public.notes;
create policy "Admins can update notes" on public.notes
for update to authenticated
using (public.is_admin_or_service_role())
with check (public.is_admin_or_service_role());

drop policy if exists "Admins can delete notes" on public.notes;
create policy "Admins can delete notes" on public.notes
for delete to authenticated using (public.is_admin_or_service_role());

revoke all on public.notes from anon;


-- Personal movie library and watch projects.
create table if not exists public.movies (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 1 and 200),
  release_year smallint check (release_year between 1888 and 2200),
  runtime_minutes smallint check (runtime_minutes between 1 and 1440),
  genres text[] not null default '{}',
  synopsis text not null default '',
  notes text not null default '',
  rating smallint check (rating between 1 and 10),
  poster_url text,
  banner_url text,
  trailer_url text,
  created_at timestamptz not null default now()
);

create table if not exists public.movie_projects (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 1 and 200),
  description text not null default '',
  starts_on date not null,
  cadence text not null check (cadence in ('daily', 'weekly')),
  weekdays smallint[] not null default '{5}',
  watch_times time(0)[] not null default '{20:00}',
  timezone text not null default 'Africa/Addis_Ababa',
  archived boolean not null default false,
  queue_revision integer not null default 0,
  created_at timestamptz not null default now(),
  check (cardinality(weekdays) between 1 and 7 and weekdays <@ array[0,1,2,3,4,5,6]::smallint[]),
  check (cardinality(watch_times) between 1 and 12 and array_position(watch_times, null) is null)
);

create table if not exists public.movie_project_items (
  project_id uuid references public.movie_projects(id) on delete cascade,
  movie_id uuid references public.movies(id) on delete cascade,
  position integer not null check (position >= 0),
  primary key (project_id, movie_id)
);

create table if not exists public.movie_viewings (
  id uuid primary key default gen_random_uuid(),
  movie_id uuid not null references public.movies(id) on delete cascade,
  project_id uuid,
  watched_on date,
  created_at timestamptz not null default now(),
  unique (project_id, movie_id),
  foreign key (project_id, movie_id) references public.movie_project_items(project_id, movie_id)
    on delete set null (project_id)
);

create index if not exists movies_created_idx on public.movies (created_at desc, id);
create index if not exists movie_projects_created_idx on public.movie_projects (archived, created_at desc, id);
create index if not exists movie_project_items_movie_idx on public.movie_project_items (movie_id);
create index if not exists movie_viewings_movie_idx on public.movie_viewings (movie_id, watched_on desc);

do $$
declare
  relation text;
begin
  foreach relation in array array['movies', 'movie_projects', 'movie_project_items', 'movie_viewings'] loop
    execute format('alter table public.%I enable row level security', relation);
    execute format('drop policy if exists "Admins manage private movies" on public.%I', relation);
    execute format(
      'create policy "Admins manage private movies" on public.%I for all to authenticated using (public.is_admin_or_service_role()) with check (public.is_admin_or_service_role())',
      relation
    );
    execute format('revoke all on public.%I from public, anon', relation);
    execute format('grant select, insert, update, delete on public.%I to authenticated, service_role', relation);
  end loop;
end;
$$;

alter table public.movies
  add column if not exists top_cast text[] not null default '{}' check (cardinality(top_cast) <= 20);

-- Keep viewing aggregates in the projection so library counts can skip them.
create or replace view public.movie_library with (security_invoker = true) as
select m.id, m.title, m.release_year, m.runtime_minutes, m.genres, m.synopsis, m.notes,
       m.rating, m.poster_url, m.banner_url, m.trailer_url, m.created_at,
       (select count(*)::integer from public.movie_viewings v where v.movie_id = m.id) as watch_count,
       (select max(v.watched_on) from public.movie_viewings v where v.movie_id = m.id) as last_watched_on,
       m.top_cast
from public.movies m;

create or replace view public.movie_project_progress with (security_invoker = true) as
select p.*, summary.movie_count, summary.watched_count
from public.movie_projects p
cross join lateral (
  select count(*)::integer as movie_count, count(v.id)::integer as watched_count
  from public.movie_project_items i
  left join public.movie_viewings v using (project_id, movie_id)
  where i.project_id = p.id
) summary;

create or replace view public.movie_project_queue with (security_invoker = true) as
select i.project_id, i.movie_id, i.position, m.title, m.poster_url, m.runtime_minutes,
       v.id as viewing_id, v.watched_on
from public.movie_project_items i
join public.movies m on m.id = i.movie_id
left join public.movie_viewings v using (project_id, movie_id);

revoke all on public.movie_library, public.movie_project_progress, public.movie_project_queue from public, anon;
grant select on public.movie_library, public.movie_project_progress, public.movie_project_queue to authenticated, service_role;

-- An editor replaces the queue atomically. Reject stale order changes from another tab or MCP client.
create or replace function public.replace_movie_project_queue(p_project_id uuid, p_movie_ids uuid[], p_revision integer)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  next_revision integer;
begin
  if p_movie_ids is null or cardinality(p_movie_ids) > 500
     or cardinality(p_movie_ids) <> (select count(distinct movie_id) from unnest(p_movie_ids) as movies(movie_id)) then
    raise exception 'Provide up to 500 distinct movie IDs.';
  end if;

  update public.movie_projects
  set queue_revision = queue_revision + 1
  where id = p_project_id and queue_revision = p_revision
  returning queue_revision into next_revision;

  if next_revision is null then
    raise exception 'The project was changed or removed. Reload its queue and try again.';
  end if;

  delete from public.movie_project_items
  where project_id = p_project_id and not (movie_id = any(p_movie_ids));

  insert into public.movie_project_items (project_id, movie_id, position)
  select p_project_id, movie_id, (place - 1)::integer
  from unnest(p_movie_ids) with ordinality as movies(movie_id, place)
  on conflict (project_id, movie_id) do update set position = excluded.position;

  return next_revision;
end;
$$;

revoke all on function public.replace_movie_project_queue(uuid, uuid[], integer) from public, anon;
grant execute on function public.replace_movie_project_queue(uuid, uuid[], integer) to authenticated, service_role;


-- ============================================================================
-- Personal Workspace: projects, inbox, tasks, follow-ups, reading, reviews
-- Strictly private: admin-only RLS, revoked from public/anon.
-- ============================================================================

create or replace function public.touch_personal_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.personal_projects (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 1 and 160),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
  kind text not null default 'personal' check (kind in ('client', 'personal', 'internal')),
  client_name text check (client_name is null or length(client_name) <= 120),
  status text not null default 'active' check (status in ('planned', 'active', 'waiting', 'on_hold', 'completed', 'archived')),
  health text not null default 'on_track' check (health in ('on_track', 'at_risk', 'blocked')),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  summary text not null default '' check (length(summary) <= 8000),
  next_action text not null default '' check (length(next_action) <= 500),
  target_date date,
  repo_url text check (repo_url is null or length(repo_url) <= 2048),
  live_url text check (live_url is null or length(live_url) <= 2048),
  docs_url text check (docs_url is null or length(docs_url) <= 2048),
  linked_note_slugs text[] not null default '{}' check (cardinality(linked_note_slugs) <= 30),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists personal_projects_status_idx
  on public.personal_projects (status, updated_at desc);

create table if not exists public.personal_project_milestones (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.personal_projects(id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 200),
  due_date date,
  done boolean not null default false,
  done_at timestamptz,
  position integer not null default 0 check (position >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists personal_project_milestones_project_idx
  on public.personal_project_milestones (project_id, position asc, created_at asc);

create table if not exists public.personal_project_updates (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.personal_projects(id) on delete cascade,
  kind text not null default 'update' check (kind in ('update', 'decision', 'risk', 'milestone', 'client')),
  body text not null check (length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);

create index if not exists personal_project_updates_project_idx
  on public.personal_project_updates (project_id, created_at desc);

create table if not exists public.personal_inbox_items (
  id uuid primary key default gen_random_uuid(),
  title text not null default '' check (length(title) <= 200),
  raw_text text not null check (length(btrim(raw_text)) between 1 and 12000),
  url text check (url is null or length(url) <= 2048),
  source text not null default 'manual' check (length(btrim(source)) between 1 and 80),
  status text not null default 'open' check (status in ('open', 'triaged', 'archived')),
  suggested_destination text check (suggested_destination is null or suggested_destination in ('task', 'follow_up', 'project', 'movie', 'book', 'note')),
  suggested_project_id uuid references public.personal_projects(id) on delete set null,
  suggested_title text check (suggested_title is null or length(suggested_title) <= 200),
  suggested_next_action text check (suggested_next_action is null or length(suggested_next_action) <= 500),
  suggested_due_date date,
  suggested_draft_reply text check (suggested_draft_reply is null or length(suggested_draft_reply) <= 8000),
  triage_rationale text check (triage_rationale is null or length(triage_rationale) <= 2000),
  converted_type text check (converted_type is null or converted_type in ('task', 'follow_up', 'project', 'movie', 'book', 'note')),
  converted_id text check (converted_id is null or length(converted_id) <= 200),
  converted_url text check (converted_url is null or length(converted_url) <= 500),
  triaged_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists personal_inbox_items_status_idx
  on public.personal_inbox_items (status, created_at desc);

create table if not exists public.personal_tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 1 and 200),
  notes text not null default '' check (length(notes) <= 8000),
  status text not null default 'todo' check (status in ('todo', 'doing', 'done', 'snoozed')),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  kind text not null default 'task' check (kind in ('task', 'appointment', 'reminder')),
  due_date date,
  due_time time(0),
  snoozed_until date,
  project_id uuid references public.personal_projects(id) on delete set null,
  inbox_item_id uuid references public.personal_inbox_items(id) on delete set null,
  note_slug text check (note_slug is null or length(note_slug) <= 160),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists personal_tasks_status_due_idx
  on public.personal_tasks (status, due_date asc nulls last, created_at desc);
create index if not exists personal_tasks_project_idx
  on public.personal_tasks (project_id);

create table if not exists public.personal_follow_ups (
  id uuid primary key default gen_random_uuid(),
  contact_name text not null check (length(btrim(contact_name)) between 1 and 160),
  context text not null check (length(btrim(context)) between 1 and 4000),
  topic text not null default 'general' check (length(btrim(topic)) between 1 and 80),
  waiting_on text not null default 'me' check (waiting_on in ('me', 'them')),
  status text not null default 'open' check (status in ('open', 'waiting', 'done')),
  next_follow_up_date date,
  last_contacted_at timestamptz,
  draft_reply text not null default '' check (length(draft_reply) <= 8000),
  related_url text check (related_url is null or length(related_url) <= 2048),
  note_slug text check (note_slug is null or length(note_slug) <= 160),
  project_id uuid references public.personal_projects(id) on delete set null,
  inbox_item_id uuid references public.personal_inbox_items(id) on delete set null,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists personal_follow_ups_status_due_idx
  on public.personal_follow_ups (status, next_follow_up_date asc nulls last, updated_at desc);
create index if not exists personal_follow_ups_project_idx
  on public.personal_follow_ups (project_id);
create index if not exists personal_follow_ups_waiting_idx
  on public.personal_follow_ups (waiting_on, status);

create table if not exists public.personal_reading_items (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 1 and 200),
  author_source text not null default '' check (length(author_source) <= 160),
  kind text not null default 'book' check (kind in ('book', 'article', 'doc')),
  url text check (url is null or length(url) <= 2048),
  status text not null default 'queued' check (status in ('queued', 'reading', 'finished', 'archived')),
  summary text not null default '' check (length(summary) <= 8000),
  practical_takeaway text not null default '' check (length(practical_takeaway) <= 4000),
  project_id uuid references public.personal_projects(id) on delete set null,
  note_slug text check (note_slug is null or length(note_slug) <= 160),
  inbox_item_id uuid references public.personal_inbox_items(id) on delete set null,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists personal_reading_items_status_idx
  on public.personal_reading_items (status, updated_at desc);
create index if not exists personal_reading_items_project_idx
  on public.personal_reading_items (project_id);

create table if not exists public.personal_weekly_reviews (
  id uuid primary key default gen_random_uuid(),
  week_start date not null unique,
  completed_summary text not null default '' check (length(completed_summary) <= 12000),
  open_slipping_summary text not null default '' check (length(open_slipping_summary) <= 12000),
  project_rollup jsonb not null default '[]'::jsonb,
  top_priorities text[] not null default '{}' check (cardinality(top_priorities) <= 5),
  reflection text not null default '' check (length(reflection) <= 12000),
  stats jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists personal_weekly_reviews_week_idx
  on public.personal_weekly_reviews (week_start desc);

do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'personal_projects',
    'personal_project_milestones',
    'personal_inbox_items',
    'personal_tasks',
    'personal_follow_ups',
    'personal_reading_items',
    'personal_weekly_reviews'
  ] loop
    execute format('drop trigger if exists %I_touch_updated_at on public.%I', tbl, tbl);
    execute format(
      'create trigger %I_touch_updated_at before update on public.%I for each row execute function public.touch_personal_updated_at()',
      tbl, tbl
    );
  end loop;

  foreach tbl in array array[
    'personal_projects',
    'personal_project_milestones',
    'personal_project_updates',
    'personal_inbox_items',
    'personal_tasks',
    'personal_follow_ups',
    'personal_reading_items',
    'personal_weekly_reviews'
  ] loop
    execute format('alter table public.%I enable row level security', tbl);
    execute format('drop policy if exists "Admins manage personal workspace" on public.%I', tbl);
    execute format(
      'create policy "Admins manage personal workspace" on public.%I for all to authenticated using (public.is_admin_or_service_role()) with check (public.is_admin_or_service_role())',
      tbl
    );
    execute format('revoke all on public.%I from public, anon', tbl);
    execute format('grant select, insert, update, delete on public.%I to authenticated, service_role', tbl);
  end loop;
end;
$$;


-- Personal YouTube music playlists (private by default, shareable via unguessable token).
create table if not exists public.personal_playlists (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
  name text not null check (length(btrim(name)) between 1 and 160),
  purpose text not null default '' check (length(purpose) <= 120),
  description text not null default '' check (length(description) <= 4000),
  tags text[] not null default '{}' check (cardinality(tags) <= 20),
  cover_image_url text check (cover_image_url is null or length(cover_image_url) <= 2048),
  share_token text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists personal_playlists_updated_idx
  on public.personal_playlists (updated_at desc);

create table if not exists public.personal_playlist_tracks (
  id uuid primary key default gen_random_uuid(),
  playlist_id uuid not null references public.personal_playlists(id) on delete cascade,
  youtube_video_id text not null check (youtube_video_id ~ '^[A-Za-z0-9_-]{11}$'),
  youtube_url text not null check (length(btrim(youtube_url)) between 1 and 2048),
  title text not null check (length(btrim(title)) between 1 and 200),
  artist text not null default '' check (length(artist) <= 160),
  duration_seconds integer check (duration_seconds is null or (duration_seconds >= 1 and duration_seconds <= 86400)),
  notes text not null default '' check (length(notes) <= 2000),
  position integer not null default 0 check (position >= 0),
  created_at timestamptz not null default now()
);

create index if not exists personal_playlist_tracks_playlist_idx
  on public.personal_playlist_tracks (playlist_id, position asc, created_at asc);

drop trigger if exists personal_playlists_touch_updated_at on public.personal_playlists;
create trigger personal_playlists_touch_updated_at
  before update on public.personal_playlists
  for each row execute function public.touch_personal_updated_at();

do $$
declare
  tbl text;
begin
  foreach tbl in array array['personal_playlists', 'personal_playlist_tracks'] loop
    execute format('alter table public.%I enable row level security', tbl);
    execute format('drop policy if exists "Admins manage personal workspace" on public.%I', tbl);
    execute format(
      'create policy "Admins manage personal workspace" on public.%I for all to authenticated using (public.is_admin_or_service_role()) with check (public.is_admin_or_service_role())',
      tbl
    );
    execute format('revoke all on public.%I from public, anon', tbl);
    execute format('grant select, insert, update, delete on public.%I to authenticated, service_role', tbl);
  end loop;
end;
$$;

-- Products shown on the home page: at most six, in a chosen order.
alter table public.marketplace_items
  add column if not exists is_featured boolean not null default false,
  add column if not exists featured_order smallint;

alter table public.marketplace_items
  drop constraint if exists marketplace_items_featured_order_range;
alter table public.marketplace_items
  add constraint marketplace_items_featured_order_range
  check (featured_order between 1 and 6);

create or replace function public.limit_featured_products()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.is_featured and (
    select count(*) from public.marketplace_items where is_featured and id <> new.id
  ) >= 6 then
    raise exception 'Only 6 products can be featured on the home page.';
  end if;
  return new;
end;
$$;

drop trigger if exists marketplace_items_featured_limit on public.marketplace_items;
create trigger marketplace_items_featured_limit
  before insert or update of is_featured on public.marketplace_items
  for each row execute function public.limit_featured_products();

-- Replace the ordered homepage selection in one transaction.
create or replace function public.set_featured_marketplace_items(p_ids uuid[])
returns table (id uuid, slug text, name text, featured_order smallint)
language plpgsql
set search_path = ''
as $$
begin
  if p_ids is null or cardinality(p_ids) > 6 then
    raise invalid_parameter_value using message = 'Provide an ordered list of at most six product IDs.';
  end if;

  if (select count(distinct requested.id) from unnest(p_ids) as requested(id)) <> cardinality(p_ids) then
    raise invalid_parameter_value using message = 'Product IDs must be distinct and non-null.';
  end if;

  lock table public.marketplace_items in share row exclusive mode;

  if (select count(*) from public.marketplace_items as item where item.id = any(p_ids)) <> cardinality(p_ids) then
    raise no_data_found using message = 'One or more marketplace products were not found.';
  end if;

  -- Clear dropped products first so the existing six-product trigger allows swaps.
  update public.marketplace_items as item
    set is_featured = false, featured_order = null
    where item.is_featured and not (item.id = any(p_ids));

  update public.marketplace_items as item
    set is_featured = true, featured_order = requested.position::smallint
    from unnest(p_ids) with ordinality as requested(id, position)
    where item.id = requested.id
      and (not item.is_featured or item.featured_order is distinct from requested.position);

  return query
    select item.id, item.slug, item.name, item.featured_order
    from public.marketplace_items as item
    where item.is_featured
    order by item.featured_order;
end;
$$;

revoke execute on function public.set_featured_marketplace_items(uuid[]) from public, anon, authenticated;
grant execute on function public.set_featured_marketplace_items(uuid[]) to service_role;
