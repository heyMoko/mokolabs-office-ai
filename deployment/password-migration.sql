alter table public.office_profiles add column if not exists must_change_password boolean not null default false;
alter table public.office_profiles add column if not exists sessions_invalid_before timestamptz;
