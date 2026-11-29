-- Permanent grants for service_role so import scripts and server jobs don't lose privileges
-- on existing or newly added tables/sequences/functions in public.

grant usage on schema public to service_role;

grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Ensure future tables, sequences, and functions created in public automatically grant to service_role
alter default privileges in schema public
  grant all privileges on tables to service_role;

alter default privileges in schema public
  grant all privileges on sequences to service_role;

alter default privileges in schema public
  grant execute on functions to service_role;