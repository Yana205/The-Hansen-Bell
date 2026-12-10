// Loads game data and keeps it live:
//  1) Supabase row (if configured) + realtime subscription
//  2) data/game.json fallback
//  3) BroadcastChannel 'hansen-live' — instant preview from editor.html in the same browser
import { CONFIG } from './config.js';

let sb = null;
export async function supabase() {
  if (!CONFIG.SUPABASE_URL || !CONFIG.SUPABASE_KEY) return null;
  if (sb) return sb;
  const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2');
  sb = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_KEY);
  return sb;
}

export async function loadGame() {
  const client = await supabase().catch(() => null);
  if (client) {
    const { data, error } = await client.from('game_data').select('data').eq('id', CONFIG.GAME_ROW).maybeSingle();
    if (!error && data?.data && Object.keys(data.data).length) return { data: data.data, source: 'supabase' };
    if (error) console.warn('[hansen] supabase load failed, using local json', error);
  }
  const res = await fetch('data/game.json', { cache: 'no-store' });
  return { data: await res.json(), source: 'local' };
}

export async function watchGame(onChange) {
  const bc = new BroadcastChannel('hansen-live');
  bc.onmessage = (e) => { if (e.data?.type === 'data') onChange(e.data.data, 'editor'); };
  const client = await supabase().catch(() => null);
  if (client) {
    client.channel('game_data_live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'game_data', filter: `id=eq.${CONFIG.GAME_ROW}` },
        (payload) => payload.new?.data && onChange(payload.new.data, 'supabase'))
      .subscribe();
  }
  return bc;
}

export async function saveGame(data) {
  const client = await supabase();
  if (!client) throw new Error('Supabase not configured (engine/config.js)');
  const { error } = await client.from('game_data').upsert({ id: CONFIG.GAME_ROW, data, updated_at: new Date().toISOString() });
  if (error) throw error;
}

export async function uploadAsset(file, folder = 'misc') {
  const client = await supabase().catch(() => null);
  if (!client) return uploadToGitHub(file, folder);
  const path = `${folder}/${Date.now()}-${file.name.replace(/[^\w.\-]+/g, '_')}`;
  const { error } = await client.storage.from(CONFIG.ASSET_BUCKET).upload(path, file, { upsert: true, contentType: file.type });
  if (error) throw error;
  return client.storage.from(CONFIG.ASSET_BUCKET).getPublicUrl(path).data.publicUrl;
}

export function githubToken(ask = true) {
  let tok = localStorage.getItem('hansen-gh-pat');
  if (!tok && ask) {
    tok = prompt(`GitHub fine-grained token with Contents: Read and write on ${CONFIG.GITHUB_REPO} only.\nStored in this browser's localStorage.`);
    if (tok) localStorage.setItem('hansen-gh-pat', tok.trim());
  }
  return tok?.trim();
}

// No Supabase: commit the file into the repo (assets/<folder>/name) and return its relative path.
async function uploadToGitHub(file, folder) {
  const token = githubToken(); if (!token) throw new Error('no GitHub token');
  const path = `assets/${folder}/${file.name.replace(/[^\w.\-]+/g, '_')}`;
  const api = `https://api.github.com/repos/${CONFIG.GITHUB_REPO}/contents/${path}`;
  const headers = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' };
  const cur = await fetch(`${api}?ref=${CONFIG.GITHUB_BRANCH}`, { headers });
  const sha = cur.ok ? (await cur.json()).sha : undefined;
  const buf = new Uint8Array(await file.arrayBuffer());
  let bin = ''; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  const res = await fetch(api, { method: 'PUT', headers, body: JSON.stringify({ message: `Add ${path}`, content: btoa(bin), sha, branch: CONFIG.GITHUB_BRANCH }) });
  if (!res.ok) throw new Error(`GitHub ${res.status}: ${(await res.json()).message}`);
  return path;
}

// Commit game.json straight to GitHub with a fine-grained PAT (Contents: read/write on this repo only).
export async function commitToGitHub(data, token, message = 'Update game data from editor') {
  const api = `https://api.github.com/repos/${CONFIG.GITHUB_REPO}/contents/data/game.json`;
  const headers = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' };
  const cur = await fetch(`${api}?ref=${CONFIG.GITHUB_BRANCH}`, { headers });
  const sha = cur.ok ? (await cur.json()).sha : undefined;
  const content = btoa(unescape(encodeURIComponent(JSON.stringify(data, null, 2) + '\n')));
  const res = await fetch(api, { method: 'PUT', headers, body: JSON.stringify({ message, content, sha, branch: CONFIG.GITHUB_BRANCH }) });
  if (!res.ok) throw new Error(`GitHub ${res.status}: ${(await res.json()).message}`);
  return (await res.json()).commit.html_url;
}
