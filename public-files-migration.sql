-- ============================================
-- CopyIt V4 — Public Files & Dual Storage Migration
-- ============================================

-- 1. Create private_auth schema for administrator authorization (not exposed via Data API)
CREATE SCHEMA IF NOT EXISTS private_auth;

-- 2. Administrators allowlist table (non-exposed schema)
CREATE TABLE IF NOT EXISTS private_auth.administrators (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE private_auth.administrators ENABLE ROW LEVEL SECURITY;

-- Seed authorized administrator(s) after creating the user in Authentication -> Users.
-- Do NOT hardcode real production UUIDs or emails in committed migration files.
-- Option A (recommended): Run this manually in the SQL Editor replacing <ADMIN_USER_UUID>:
--   INSERT INTO private_auth.administrators (user_id, email)
--   SELECT id, email
--   FROM auth.users
--   WHERE id = '<ADMIN_USER_UUID>'
--   ON CONFLICT (user_id) DO NOTHING;
-- Option B: Set app_metadata.role = 'admin' on the administrator account in Supabase Auth.

-- 3. Administrator verification helper in non-exposed schema
CREATE OR REPLACE FUNCTION private_auth.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    (SELECT auth.uid()) IS NOT NULL
    AND (
      EXISTS (
        SELECT 1
        FROM private_auth.administrators a
        WHERE a.user_id = (SELECT auth.uid())
      )
      OR COALESCE((SELECT auth.jwt() -> 'app_metadata' ->> 'role'), '') = 'admin'
    );
$$;

REVOKE ALL ON SCHEMA private_auth FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE private_auth.administrators FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private_auth.is_admin() FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA private_auth TO authenticated;
GRANT EXECUTE ON FUNCTION private_auth.is_admin() TO authenticated;

-- 4. Create the public_files table (separate from private_files and documents)
CREATE TABLE IF NOT EXISTS public.public_files (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  file_name TEXT NOT NULL,
  storage_path TEXT NOT NULL UNIQUE,
  file_size BIGINT NOT NULL DEFAULT 0 CHECK (file_size >= 0),
  mime_type TEXT NOT NULL DEFAULT 'application/octet-stream',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid()
);

-- 5. Indexes for fast queries & foreign key coverage
CREATE INDEX IF NOT EXISTS idx_public_files_created_at ON public.public_files(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_public_files_created_by ON public.public_files(created_by);

-- 6. Least-privilege table and column grants
REVOKE ALL ON TABLE public.public_files FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA public TO anon, authenticated;

-- Anonymous visitors can ONLY read public-facing file metadata columns (never created_by or updated_at)
GRANT SELECT (id, file_name, storage_path, file_size, mime_type, created_at)
  ON public.public_files TO anon;

-- Authenticated role receives privileges, strictly gated by RLS administrator policy
GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.public_files TO authenticated;

-- 7. Enable Row Level Security
ALTER TABLE public.public_files ENABLE ROW LEVEL SECURITY;

-- 8. RLS Policies for public.public_files
CREATE POLICY "Public can read public file metadata"
  ON public.public_files
  FOR SELECT
  TO anon
  USING (true);

CREATE POLICY "Admin can select public files"
  ON public.public_files
  FOR SELECT
  TO authenticated
  USING ((SELECT private_auth.is_admin()));

CREATE POLICY "Admin can insert public files"
  ON public.public_files
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private_auth.is_admin())
    AND (created_by = (SELECT auth.uid()) OR created_by IS NULL)
  );

CREATE POLICY "Admin can update public files"
  ON public.public_files
  FOR UPDATE
  TO authenticated
  USING ((SELECT private_auth.is_admin()))
  WITH CHECK (
    (SELECT private_auth.is_admin())
    AND (created_by = (SELECT auth.uid()) OR created_by IS NULL)
  );

CREATE POLICY "Admin can delete public files"
  ON public.public_files
  FOR DELETE
  TO authenticated
  USING ((SELECT private_auth.is_admin()));

-- 9. Updated_at trigger for public_files
CREATE TRIGGER set_updated_at_public_files
  BEFORE UPDATE ON public.public_files
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- 10. Create 'public-files' storage bucket (50 MB limit, arbitrary MIME types)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('public-files', 'public-files', true, 52428800, NULL)
ON CONFLICT (id) DO NOTHING;

-- 11. Storage RLS policies for 'public-files' bucket
-- NOTE: No anon SELECT policy on storage.objects is needed or granted:
-- public bucket object URLs work natively without exposing storage.objects listing or owner metadata.
CREATE POLICY "Admin can read public-files objects"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'public-files'
    AND (SELECT private_auth.is_admin())
  );

CREATE POLICY "Admin can upload to public-files"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'public-files'
    AND (SELECT private_auth.is_admin())
  );

CREATE POLICY "Admin can update in public-files"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'public-files'
    AND (SELECT private_auth.is_admin())
  )
  WITH CHECK (
    bucket_id = 'public-files'
    AND (SELECT private_auth.is_admin())
  );

CREATE POLICY "Admin can delete from public-files"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'public-files'
    AND (SELECT private_auth.is_admin())
  );
