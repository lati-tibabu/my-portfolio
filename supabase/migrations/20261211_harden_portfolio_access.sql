begin;

-- CMS profiles are provisioned by the Users panel or a trusted operator.
alter table public.profiles alter column role set default 'editor';
drop trigger if exists on_auth_user_created on auth.users;
drop function if exists public.handle_new_user();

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

update storage.buckets
set file_size_limit = 10485760,
    allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif']
where id = 'portfolio-media';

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

-- Visitor writes and view increments now use the server route.
drop policy if exists "Anyone can record visitor events" on public.visitor_events;
revoke insert on public.visitor_events from public, anon, authenticated;
grant insert on public.visitor_events to service_role;

revoke execute on function public.increment_blog_view(text) from public, anon, authenticated;
grant execute on function public.increment_blog_view(text) to service_role;

commit;
