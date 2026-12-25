-- Optional readable name for a shared note, e.g. notes.latitibabu.com/exam-schedule.
-- A note is public only while share_token is set; the name alone never exposes it.
alter table public.notes add column if not exists share_name text unique;
alter table public.notes drop constraint if exists notes_share_name_format;
alter table public.notes add constraint notes_share_name_format check (
  char_length(share_name) between 2 and 60
  and share_name ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
  and share_name !~ '^[a-f0-9]{16,}$'
);
