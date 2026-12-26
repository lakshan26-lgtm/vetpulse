import type { PGlite } from '@electric-sql/pglite'
import { readFileSync, readdirSync } from 'node:fs'
export async function migrateFixture(db: PGlite, stopBefore?: string) {
  await db.exec(`
create role anon;create role authenticated;create role service_role bypassrls;
create schema auth;create schema storage;create schema extensions;
create table auth.mfa_factors(user_id uuid,status text,factor_type text);
create publication supabase_realtime;
create table auth.users(id uuid primary key,raw_user_meta_data jsonb,email text,invited_at timestamptz,email_confirmed_at timestamptz,deleted_at timestamptz,banned_until timestamptz,is_sso_user boolean default false);
create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz,aal text);
alter table auth.users add column last_sign_in_at timestamptz;
create function auth.jwt() returns jsonb language sql stable as $$select current_setting('request.jwt.claims',true)::jsonb$$;
create function auth.uid() returns uuid language sql stable as $$select (auth.jwt()->>'sub')::uuid$$;
create table storage.buckets(id text primary key,name text,public boolean,allowed_mime_types text[],file_size_limit bigint);
create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text,owner_id text,metadata jsonb,created_at timestamptz);
alter table storage.objects enable row level security;
grant usage on schema auth,storage to authenticated,anon,service_role;
grant select,insert,update,delete on storage.objects to authenticated,anon,service_role;
`)
  const path = 'supabase/migrations/'
  for (const file of readdirSync(path).sort()) {
    if (file === stopBefore) break
    if (!file.endsWith('.sql') || file.includes('notification_cron')) continue
    try {
      await db.exec(readFileSync(path + file, 'utf8'))
    } catch (e) {
      throw new Error(file + ' ' + String(e))
    }
  }
}
