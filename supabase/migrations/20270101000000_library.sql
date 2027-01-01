create table public.library (
  owner uuid not null references auth.users(id) on delete cascade,
  movie_id integer not null check (movie_id between 1 and 193609),
  saved boolean not null default false,
  rating smallint not null default 0 check (rating between 0 and 5),
  watched bigint not null default 0 check (watched between 0 and 4102444800),
  primary key(owner,movie_id)
);
alter table public.library enable row level security;
revoke all on public.library from anon, authenticated;
grant select,insert,update,delete on public.library to authenticated;
create policy personal_library on public.library for all to authenticated
using (owner=(select auth.uid())) with check (owner=(select auth.uid()));

create table public.signup_limits (
  bucket text primary key, started timestamptz not null, attempts integer not null
);
alter table public.signup_limits enable row level security;
revoke all on public.signup_limits from anon, authenticated;
grant select,insert,update,delete on public.signup_limits to service_role;
create or replace function public.allow_signup(key_hash text) returns boolean
language plpgsql security invoker set search_path='' as $$
declare n integer;
begin
  delete from public.signup_limits where started < now()-interval '1 hour';
  insert into public.signup_limits as s values (key_hash, now(), 1)
  on conflict(bucket) do update set attempts=s.attempts+1 returning attempts into n;
  return n <= 8;
end;
$$;
revoke all on function public.allow_signup(text) from public, anon, authenticated;
grant execute on function public.allow_signup(text) to service_role;
