alter table public.notes
  add column if not exists share_reader_options jsonb not null default '{}'::jsonb;
