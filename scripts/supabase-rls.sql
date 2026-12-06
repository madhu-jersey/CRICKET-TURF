-- Supabase only (SEC-32): turn on Row Level Security for every table in "public", with NO policies.
-- Effect: Supabase's auto-generated REST/GraphQL API (anon and authenticated keys) can read or write
-- nothing. The app is unaffected: it connects with the database owner role (DATABASE_URL), and table
-- owners bypass RLS unless it is FORCEd (it isn't here).
-- Idempotent — run it again after every `npm run deploy:migrate` that adds tables.
--   psql "<direct connection URL>" -f scripts/supabase-rls.sql      (or paste into the SQL editor)

do $$
declare t record;
begin
  for t in select schemaname, tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table %I.%I enable row level security', t.schemaname, t.tablename);
  end loop;
end $$;

-- Belt and braces: the API roles get no table privileges at all in "public".
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on all tables in schema public from anon';
    execute 'revoke all on all sequences in schema public from anon';
    execute 'alter default privileges in schema public revoke all on tables from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke all on all tables in schema public from authenticated';
    execute 'revoke all on all sequences in schema public from authenticated';
    execute 'alter default privileges in schema public revoke all on tables from authenticated';
  end if;
end $$;

-- Check: every table should show rowsecurity = true.
select tablename, rowsecurity from pg_tables where schemaname = 'public' order by tablename;
