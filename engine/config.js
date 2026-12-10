// Live-edit backend. Leave SUPABASE_URL empty to run purely from data/game.json.
// The publishable (anon) key is safe to commit: writes are protected by RLS (see supabase/schema.sql).
export const CONFIG = {
  SUPABASE_URL: '',
  SUPABASE_KEY: '',
  GAME_ROW: 'main',      // row id in public.game_data
  ASSET_BUCKET: 'assets', // public storage bucket for uploaded images/audio
  GITHUB_REPO: 'Yana205/The-Hansen-Bell',
  GITHUB_BRANCH: 'main',
};
