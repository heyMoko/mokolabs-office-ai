-- Supabase Auth account deletion removes only its Office AI profile and ACL links.
begin;
alter table public.office_profiles drop constraint if exists office_profiles_id_fkey;
alter table public.office_profiles add constraint office_profiles_id_fkey foreign key (id) references auth.users(id) on delete cascade;
commit;
