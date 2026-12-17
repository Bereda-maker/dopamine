-- Profile photos are stored in Supabase Storage; the database keeps only the public URL.
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS avatar_url text;
