-- Wyłącznie dla nowej, lokalnej bazy PostgreSQL testów.
create role anon;
create role authenticated;
create schema auth;
create schema mes2;
create function auth.uid() returns uuid language sql stable as $$
 select nullif(current_setting('test.uid',true),'')::uuid
$$;
create table mes2.permission_catalog(permission_key text primary key,module_key text,section text,title text,description text,sort_order integer);
create table mes2.role_permissions(role text,permission_key text references mes2.permission_catalog,allowed boolean,primary key(role,permission_key));
create function mes2.has_permission(p text) returns boolean language sql stable as $$
 select coalesce(current_setting('test.permissions',true),'')='all'
$$;
