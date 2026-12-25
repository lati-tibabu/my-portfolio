-- When true, an HTML note fills the whole window as its own page instead of sitting inside the note layout.
alter table public.notes add column if not exists html_full_page boolean not null default false;
