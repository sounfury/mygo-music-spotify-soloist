// Independent MyGo Music integration: Spotify Web API catalog + official Soloist playback.
// --- Auth & Spotify Web API ---
const API = "https://api.spotify.com/v1";
const AUTH = "https://accounts.spotify.com";
const REDIRECT = "http://127.0.0.1:43110/callback";
const SCOPES = "user-read-private user-read-email user-read-playback-state user-modify-playback-state user-read-recently-played user-top-read user-library-read user-library-modify user-follow-read user-follow-modify playlist-read-private playlist-read-collaborative playlist-modify-private playlist-modify-public";
const t = text => host.t(text);
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
function problem(code, message) { return Object.assign(new Error(t(message)), { code }); }

// Pure JS PKCE (RFC 7636) with FIPS 180-4 SHA-256 so signIn needs no child process.
const B64URL_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);
function utf8Bytes(text) {
  const s = String(text || "");
  const out = [];
  for (let i = 0; i < s.length; i++) {
    let cp = s.charCodeAt(i);
    if (cp >= 0xd800 && cp <= 0xdbff && i + 1 < s.length) {
      const next = s.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) { cp = 0x10000 + ((cp - 0xd800) << 10) + (next - 0xdc00); i++; }
    }
    if (cp < 0x80) out.push(cp);
    else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
    else if (cp < 0x10000) out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    else out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
  }
  return new Uint8Array(out);
}
function sha256Bytes(input) {
  const src = input instanceof Uint8Array ? input : utf8Bytes(input);
  const len = src.length;
  const total = ((len + 9 + 63) >> 6) << 6;
  const msg = new Uint8Array(total);
  msg.set(src);
  msg[len] = 0x80;
  const bitLen = len * 8;
  const hi = Math.floor(bitLen / 0x100000000) >>> 0;
  const lo = bitLen >>> 0;
  msg[total - 8] = (hi >>> 24) & 0xff; msg[total - 7] = (hi >>> 16) & 0xff;
  msg[total - 6] = (hi >>> 8) & 0xff; msg[total - 5] = hi & 0xff;
  msg[total - 4] = (lo >>> 24) & 0xff; msg[total - 3] = (lo >>> 16) & 0xff;
  msg[total - 2] = (lo >>> 8) & 0xff; msg[total - 1] = lo & 0xff;
  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
  let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
  const w = new Uint32Array(64);
  for (let off = 0; off < total; off += 64) {
    for (let i = 0; i < 16; i++) {
      const j = off + i * 4;
      w[i] = ((msg[j] << 24) | (msg[j + 1] << 16) | (msg[j + 2] << 8) | msg[j + 3]) >>> 0;
    }
    for (let i = 16; i < 64; i++) {
      const s0 = (((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >>> 3)) >>> 0;
      const s1 = (((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >>> 10)) >>> 0;
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = (((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))) >>> 0;
      const ch = ((e & f) ^ (~e & g)) >>> 0;
      const t1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = (((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))) >>> 0;
      const maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
      const t2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0;
      d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }
  const digest = new Uint8Array(32);
  const words = [h0, h1, h2, h3, h4, h5, h6, h7];
  for (let i = 0; i < 8; i++) {
    digest[i * 4] = (words[i] >>> 24) & 0xff;
    digest[i * 4 + 1] = (words[i] >>> 16) & 0xff;
    digest[i * 4 + 2] = (words[i] >>> 8) & 0xff;
    digest[i * 4 + 3] = words[i] & 0xff;
  }
  return digest;
}
function toBase64Url(bytes) {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const has1 = i + 1 < bytes.length;
    const has2 = i + 2 < bytes.length;
    const b1 = has1 ? bytes[i + 1] : 0;
    const b2 = has2 ? bytes[i + 2] : 0;
    out += B64URL_ALPHABET[b0 >> 2];
    out += B64URL_ALPHABET[((b0 & 3) << 4) | (b1 >> 4)];
    if (has1) out += B64URL_ALPHABET[((b1 & 15) << 2) | (b2 >> 6)];
    if (has2) out += B64URL_ALPHABET[b2 & 63];
  }
  return out;
}
let entropyCounter = 0;
function randomBytes(size) {
  const out = new Uint8Array(size);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    return crypto.getRandomValues(out);
  }
  for (let off = 0; off < size; off += 32) {
    const seed = `${Date.now()}:${++entropyCounter}:${Math.random()}:${Math.random()}:${Math.random()}`;
    const block = sha256Bytes(seed);
    out.set(block.subarray(0, Math.min(32, size - off)), off);
  }
  return out;
}
function createPkce() {
  const verifier = toBase64Url(randomBytes(48));
  const state = toBase64Url(randomBytes(32));
  const challenge = toBase64Url(sha256Bytes(verifier));
  return { verifier, state, challenge };
}

function spawnProcess(program, args) {
  try { return host.spawn(program, args); }
  catch (e) {
    const msg = String(e?.message || "");
    if (/allowed|permission|grant/i.test(msg)) throw problem("setup", "Allow Spotify Soloist to start programs in its plugin settings.");
    if (/soloist(?:\.exe)?$/i.test(String(program || "")) && /no such file|cannot find|not found|enoent|executable file not found/i.test(msg)) {
      const missingMsg = (typeof host !== "undefined" && host.platform === "darwin") || !/\.exe$/i.test(String(program || ""))
        ? "bin/soloist was not found. Download Spotify Soloist and place it in the plugin's bin folder."
        : "bin/soloist.exe was not found. Download Spotify Soloist and place it in the plugin's bin folder.";
      throw Object.assign(problem("setup", missingMsg), { missingBinary: true });
    }
    throw problem("setup", "Could not start the Soloist helper. Reinstall this plugin and its local Soloist executable.");
  }
}
function killProcess(p) { try { p?.kill?.(); } catch {} }
function timeoutError() { return new Error(t("Soloist command timed out.")); }
async function within(task, ms) {
  let timer;
  try {
    return await Promise.race([task, new Promise((_, reject) => {
      timer = setTimeout(() => reject(timeoutError()), Math.max(0, ms));
    })]);
  } finally { clearTimeout(timer); }
}
async function processResult(program, args, timeout = 15000) {
  const p = spawnProcess(program, args);
  try {
    p.closeStdin();
    return await within((async () => {
      const lines = [];
      for (let line; (line = await p.readLine()) !== null;) lines.push(line);
      const code = await p.wait();
      return { code, output: lines.join("\n"), error: code && (args[0] === "ctl" || program === "powershell.exe" || program === "/bin/sh") ? (p.errorOutput?.() || "") : "" };
    })(), timeout);
  } catch (e) { killProcess(p); throw e; }
}
async function helper(action) {
  const isMac = typeof host !== "undefined" && host.platform === "darwin";
  const r = isMac
    ? await processResult("/bin/sh", [`${host.dir}/scripts/soloist-host.sh`, action])
    : await processResult("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", `${host.dir}/scripts/soloist-host.ps1`, "-Action", action]);
  if (r.code !== 0) {
    throw problem("setup", isMac
      ? "Enter your Soloist API Key in the plugin settings, or save it with scripts/soloist-host.sh."
      : "Enter your Soloist API Key in the plugin settings, or save it with scripts/soloist-host.ps1.");
  }
  try { return JSON.parse(r.output); } catch { throw new Error(t("The Soloist helper returned an invalid response.")); }
}
function clientId() {
  const id = (host.setting("clientId") || "").trim();
  if (!id) throw problem("setup", "Enter your Spotify Client ID in the plugin settings.");
  return id;
}
async function timedFetch(url, options, deadline = Date.now() + 8000) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), Math.max(1, deadline - Date.now()));
  try {
    const response = await fetch(url, { ...options, signal: abort.signal });
    const text = await response.text();
    return { response, text };
  } catch (e) {
    if (abort.signal.aborted || e?.name === "AbortError") throw Object.assign(new Error(t("Spotify request timed out. Try again.")), { code: "timeout" });
    throw e;
  } finally { clearTimeout(timer); }
}
const TOKEN_REFRESH_TIMEOUT = 20000;
const AUTH_FATAL_ERRORS = new Set(["invalid_grant", "invalid_client", "unauthorized_client"]);
let authGeneration = 0;
let refreshing = null;
async function tokens(params, generation = authGeneration) {
  const isRefresh = params.grant_type === "refresh_token";
  const body = new URLSearchParams({ client_id: clientId(), ...params }).toString();
  let r, text;
  for (let attempt = 0; attempt < 2; attempt++) {
    ({ response: r, text } = await timedFetch(
      `${AUTH}/api/token`,
      { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body },
      Date.now() + TOKEN_REFRESH_TIMEOUT,
    ));
    if (r.status < 500 || !isRefresh || attempt > 0) break;
    await delay(400);
    if (generation !== authGeneration) throw problem("signIn", "Sign in to Spotify to load your music library.");
  }
  let value = null;
  try { value = text ? JSON.parse(text) : null; } catch { value = null; }
  if (!r.ok) {
    if (r.status === 429) throw new Error(t("Spotify is limiting requests. Try again later."));
    const errCode = value?.error || "";
    if (!isRefresh || AUTH_FATAL_ERRORS.has(errCode)) {
      if (isRefresh && generation === authGeneration) {
        host.storage.remove("session");
        host.storage.remove("accountProfile");
      }
      throw problem("signIn", "Spotify authorization expired or was refused. Sign in again.");
    }
    throw new Error(t("Spotify authorization is temporarily unavailable. Try again."));
  }
  if (!value?.access_token) {
    throw new Error(t(isRefresh ? "Spotify authorization is temporarily unavailable. Try again." : "Invalid Spotify authorization response. Sign in again."));
  }
  return value;
}
function saveTokens(value, previous = {}, generation = authGeneration) {
  if (generation !== authGeneration) throw problem("signIn", "Sign in to Spotify to load your music library.");
  if (!value?.access_token) throw new Error(t("Spotify authorization is temporarily unavailable. Try again."));
  const ttlSec = Number(value.expires_in);
  const expiresInMs = Number.isFinite(ttlSec) && ttlSec > 0 ? ttlSec * 1000 : 3600 * 1000;
  const session = {
    access: value.access_token,
    refresh: value.refresh_token || previous.refresh || "",
    expiresAt: Date.now() + expiresInMs,
  };
  host.storage.set("session", session);
  return session;
}
async function access(force = false, failedAccess = "") {
  const generation = authGeneration;
  let s = host.storage.get("session");
  if (!s) throw problem("signIn", "Sign in to Spotify to load your music library.");
  if (force && failedAccess && s.access && s.access !== failedAccess && Number.isFinite(s.expiresAt) && s.expiresAt >= Date.now() + 60000) {
    return s.access;
  }
  if (force || !s.access || !Number.isFinite(s.expiresAt) || s.expiresAt < Date.now() + 60000) {
    if (!s.refresh) {
      if (generation === authGeneration) {
        host.storage.remove("session");
        host.storage.remove("accountProfile");
      }
      throw problem("signIn", "Spotify authorization expired or was refused. Sign in again.");
    }
    if (!refreshing || refreshing.generation !== generation) {
      const snapshot = s;
      const pending = tokens({ grant_type: "refresh_token", refresh_token: snapshot.refresh }, generation)
        .then(v => saveTokens(v, snapshot, generation))
        .finally(() => { if (refreshing?.promise === pending) refreshing = null; });
      refreshing = { generation, promise: pending };
    }
    s = await refreshing.promise;
    if (generation !== authGeneration) throw problem("signIn", "Sign in to Spotify to load your music library.");
  }
  return s.access;
}
async function api(method, path, body, query, deadline = Date.now() + 12000) {
  const url = new URL(path.startsWith("https://") ? path : API + path);
  if (url.origin !== "https://api.spotify.com") throw new Error("Unexpected Spotify API origin");
  for (const [key, value] of Object.entries(query || {})) if (value !== undefined) url.searchParams.set(key, String(value));
  let r, text, lastToken = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const token = await access(attempt > 0, lastToken);
    lastToken = token;
    if (Date.now() >= deadline) throw new Error(t("Spotify request timed out. Try again."));
    const result = await timedFetch(url.href, { method, headers: { authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }, deadline);
    r = result.response; text = result.text;
    if (r.status !== 401) break;
  }
  let data; try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (!r.ok) {
    if (r.status === 401) {
      const e = new Error(data?.error?.message || t("Spotify rejected this request. Try again."));
      e.status = 401;
      e.reason = data?.error?.reason || "";
      throw e;
    }
    if (r.status === 403 && data?.error?.reason === "PREMIUM_REQUIRED") throw new Error(t("A Spotify Premium account is required for playback control."));
    if (r.status === 429) throw new Error(t("Spotify is limiting requests. Try again later."));
    const e = new Error(data?.error?.message || `Spotify HTTP ${r.status}`); e.status = r.status; e.reason = data?.error?.reason || ""; throw e;
  }
  return data;
}
export async function signIn() {
  const id = clientId();
  const pkce = createPkce();
  const back = host.waitForRedirect({ port: 43110, path: "/callback", timeout: 180000, page: "Signed in to Spotify Soloist. You can close this page." });
  host.signInPrompt({ text: t("Approve Spotify library access in your browser. Soloist pairing is separate.") });
  host.openURL(`${AUTH}/authorize?${new URLSearchParams({ client_id: id, response_type: "code", redirect_uri: REDIRECT, scope: SCOPES, state: pkce.state, code_challenge_method: "S256", code_challenge: pkce.challenge })}`);
  const answer = await back;
  if (answer.state !== pkce.state || !answer.code) throw new Error(t("Spotify sign-in was cancelled or could not be verified."));
  const generation = ++authGeneration;
  refreshing = null;
  saveTokens(await tokens({ grant_type: "authorization_code", code: answer.code, redirect_uri: REDIRECT, code_verifier: pkce.verifier }, generation), {}, generation);
  warmupSoloist();
  return account();
}
export function signOut() {
  ++authGeneration;
  ++playGeneration;
  refreshing = null;
  host.storage.remove("session");
  host.storage.remove("me");
  host.storage.remove("accountProfile");
  if (typeof suggestCache !== "undefined") suggestCache.clear();
  if (typeof resetConnectTarget === "function") resetConnectTarget();
}
export function setSetting({ key, value }) {
  if (key === "clientId") signOut();
  if (key === "soloistApiKey") {
    stopSoloist();
    warmupSoloist();
  }
  if (key === "disableLrclibLyrics" || key === "disableNeteaseLyrics" || key === "disableQqLyrics") {
    if (typeof lyricsCache !== "undefined") lyricsCache.clear();
  }
}
export async function account() {
  if (!host.storage.get("session")) return null;
  try {
    const me = await api("GET", "/me");
    host.storage.set("me", me.id);
    const profile = { id: me.id, name: me.display_name || me.id, imageUrl: image(me.images), page: "soloist" };
    host.storage.set("accountProfile", profile);
    return profile;
  } catch (e) {
    if (e?.code === "signIn" || e?.code === "setup" || !host.storage.get("session")) throw e;
    const cached = host.storage.get("accountProfile");
    if (cached?.id) return cached;
    const meId = host.storage.get("me");
    if (meId) return { id: meId, name: meId, page: "soloist" };
    throw e;
  }
}
// --- Catalog Mapping & Library Endpoints ---
const image = items => items?.[0]?.url;
const artistMap = a => a && ({ id: a.id, name: a.name, imageUrl: image(a.images) });
const albumMap = a => a && ({ id: a.id, name: a.name, imageUrl: image(a.images), artists: (a.artists || []).map(artistMap), released: a.release_date });
function track(v, parent) {
  if (!v?.id || v.type === "episode") return null;
  return { id: v.id, name: v.name, artists: (v.artists || []).map(artistMap), album: albumMap(parent || v.album) || { id: "", name: "" }, duration: v.duration_ms || 0, url: v.external_urls?.spotify, unavailable: v.is_playable === false };
}
function playlistMap(p, inUserLibrary = false) {
  if (!p) return null;
  const mine = p.owner?.id === host.storage.get("me") || !!p.collaborative;
  return { id: p.id, name: p.name, imageUrl: image(p.images), description: p.description, owner: p.owner?.display_name, trackCount: (p.items || p.tracks)?.total || 0, mine, saved: !mine && !!inUserLibrary };
}
async function inLibrary(uri) {
  try {
    const saved = await api("GET", "/me/library/contains", undefined, { uris: uri });
    return !!saved?.[0];
  } catch { return false; }
}
async function all(path, query, pick, maxPages = 30) {
  const out = [];
  for (let count = 0; path && count < maxPages; count++) {
    const page = await api("GET", path, undefined, count ? undefined : query);
    out.push(...(page.items || []).map(pick).filter(Boolean)); path = page.next;
  }
  return out;
}
export async function search({ query, kind, offset = 0 }) {
  const map = { tracks: track, albums: albumMap, artists: artistMap, playlists: p => playlistMap(p, false) };
  if (!map[kind]) return { more: false };
  const result = await api("GET", "/search", undefined, { q: query, type: kind.slice(0, -1), limit: 10, offset });
  const page = result[kind]; return { [kind]: (page?.items || []).map(v => map[kind](v)).filter(Boolean), more: !!page?.next };
}
const SUGGEST_CACHE_TTL = 60000;
const SUGGEST_CACHE_MAX = 50;
const SUGGEST_TIMEOUT = 3500;
const SUGGEST_MAX = 8;
const suggestCache = new Map();
function rankByQuery(items, qNorm, getName) {
  const score = item => {
    const name = String(getName(item) || "").trim().toLowerCase();
    if (!name) return 3;
    if (name.startsWith(qNorm)) return 0;
    if (name.includes(qNorm)) return 1;
    return 2;
  };
  return (items || []).map((item, idx) => ({ item, idx, s: score(item) }))
    .sort((a, b) => a.s - b.s || a.idx - b.idx)
    .map(x => x.item);
}
function buildSuggestions(query, payload) {
  const qNorm = String(query || "").trim().toLowerCase();
  const seen = new Set([qNorm]);
  const out = [];
  const add = text => {
    if (out.length >= SUGGEST_MAX) return false;
    const label = String(text || "").trim();
    const key = label.toLowerCase();
    if (!label || seen.has(key)) return false;
    seen.add(key);
    out.push(label);
    return true;
  };
  let artistCount = 0;
  for (const a of rankByQuery(payload?.artists?.items, qNorm, x => x?.name)) {
    if (artistCount >= 3 || out.length >= SUGGEST_MAX) break;
    if (add(a?.name)) artistCount++;
  }
  let trackCount = 0;
  for (const tr of rankByQuery(payload?.tracks?.items, qNorm, x => x?.name)) {
    if (trackCount >= 5 || out.length >= SUGGEST_MAX) break;
    const title = String(tr?.name || "").trim();
    const artist = String(tr?.artists?.[0]?.name || "").trim();
    if (!title) continue;
    const label = artist && !title.toLowerCase().includes(artist.toLowerCase()) ? `${title} - ${artist}` : title;
    if (add(label)) trackCount++;
  }
  for (const al of rankByQuery(payload?.albums?.items, qNorm, x => x?.name)) {
    if (out.length >= SUGGEST_MAX) break;
    const title = String(al?.name || "").trim();
    const artist = String(al?.artists?.[0]?.name || "").trim();
    if (!title) continue;
    if (!add(title) && artist && !title.toLowerCase().includes(artist.toLowerCase())) {
      add(`${title} - ${artist}`);
    }
  }
  return out;
}
export async function suggest({ query } = {}) {
  const q = String(query || "").trim();
  if (!q || /^[A-Za-z0-9]$/.test(q) || !host.storage.get("session")) return [];
  const key = q.toLowerCase();
  const cached = suggestCache.get(key);
  if (cached && Date.now() - cached.at < SUGGEST_CACHE_TTL) return cached.items.slice();
  try {
    const result = await api("GET", "/search", undefined, { q, type: "artist,track,album", limit: 5 }, Date.now() + SUGGEST_TIMEOUT);
    const items = buildSuggestions(q, result);
    if (suggestCache.size >= SUGGEST_CACHE_MAX) suggestCache.delete(suggestCache.keys().next().value);
    suggestCache.set(key, { at: Date.now(), items });
    return items.slice();
  } catch {
    return [];
  }
}
export async function recent() {
  if (!host.storage.get("session")) return [];
  const page = await api("GET", "/me/player/recently-played", undefined, { limit: 30 });
  return [...new Map(page.items.map(v => track(v.track)).filter(Boolean).map(v => [v.id, v])).values()];
}
export async function home() {
  const [played, top, saved] = await Promise.all([recent(), api("GET", "/me/top/tracks", undefined, { limit: 20 }), savedAlbums({ offset: 0 })]);
  return { title: "Spotify Soloist", sections: [{ title: t("Recently Played"), tracks: played }, { title: t("Your Top Tracks"), tracks: top.items.map(v => track(v)).filter(Boolean) }, { title: t("Saved Albums"), albums: saved.albums }] };
}
export async function playlists() {
  if (!host.storage.get("session")) return [];
  return all("/me/playlists", { limit: 50 }, p => playlistMap(p, true));
}
export async function playlist({ id }) {
  const encodedId = encodeURIComponent(id);
  const [meta, tracks] = await Promise.all([
    api("GET", `/playlists/${encodedId}`),
    all(`/playlists/${encodedId}/items`, { limit: 50 }, v => track(v.item || v.track)),
  ]);
  const mapped = playlistMap(meta, false);
  const saved = mapped && !mapped.mine ? await inLibrary(`spotify:playlist:${id}`) : false;
  return { ...mapped, saved, tracks, trackCount: tracks.length };
}
export async function createPlaylist({ name }) {
  const title = String(name || "").trim();
  if (!title) throw new Error(t("Enter a playlist name."));
  const created = await api("POST", "/me/playlists", { name: title });
  return { ...playlistMap(created, false), mine: true, saved: false };
}
export async function renamePlaylist({ id, name }) {
  const title = String(name || "").trim();
  if (!title) throw new Error(t("Enter a playlist name."));
  await api("PUT", `/playlists/${encodeURIComponent(id)}`, { name: title });
}
export async function deletePlaylist({ id }) {
  await api("DELETE", "/me/library", undefined, { uris: `spotify:playlist:${id}` });
}
export async function savePlaylist({ id, on }) {
  await api(on ? "PUT" : "DELETE", "/me/library", undefined, { uris: `spotify:playlist:${id}` });
}
export async function addToPlaylist({ id, trackIds = [] }) {
  const uris = trackIds.filter(Boolean).map(tid => `spotify:track:${tid}`);
  for (let i = 0; i < uris.length; i += 100) {
    await api("POST", `/playlists/${encodeURIComponent(id)}/items`, { uris: uris.slice(i, i + 100) });
  }
}
export async function removeFromPlaylist({ id, trackIds = [] }) {
  const items = trackIds.filter(Boolean).map(tid => ({ uri: `spotify:track:${tid}` }));
  for (let i = 0; i < items.length; i += 100) {
    await api("DELETE", `/playlists/${encodeURIComponent(id)}/items`, { items: items.slice(i, i + 100) });
  }
}
export async function movePlaylistTrack({ id, from, to }) {
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < 0 || from === to) return;
  await api("PUT", `/playlists/${encodeURIComponent(id)}/items`, {
    range_start: from,
    insert_before: from < to ? to + 1 : to,
    range_length: 1,
  });
}
export async function album({ id }) {
  const [a, saved] = await Promise.all([api("GET", `/albums/${encodeURIComponent(id)}`), inLibrary(`spotify:album:${id}`)]);
  const rest = a.tracks.next ? await all(a.tracks.next, undefined, v => track(v, a)) : [];
  return { album: { ...albumMap(a), saved }, tracks: [...a.tracks.items.map(v => track(v, a)).filter(Boolean), ...rest] };
}
export async function artist({ id }) {
  const encodedId = encodeURIComponent(id);
  const fetchAlbums = async () => {
    try {
      return await all(`/artists/${encodedId}/albums`, { limit: 10, include_groups: "album,single" }, albumMap, 10);
    } catch (e) {
      if (e.status !== 400) throw e;
      return all(`/artists/${encodedId}/albums`, { limit: 10 }, albumMap, 10);
    }
  };
  const [a, records, following] = await Promise.all([api("GET", `/artists/${encodedId}`), fetchAlbums(), inLibrary(`spotify:artist:${id}`)]);
  const safeName = String(a.name || "").replace(/"/g, "").trim();
  const tracks = new Map();
  if (safeName) {
    for (const offset of [0, 10]) {
      const found = await api("GET", "/search", undefined, { q: `artist:"${safeName}"`, type: "track", limit: 10, offset });
      for (const item of found?.tracks?.items || []) {
        if (item?.id && item.artists?.some(x => x.id === id)) {
          const mapped = track(item);
          if (mapped) tracks.set(mapped.id, mapped);
        }
      }
      if (!found?.tracks?.next) break;
    }
  }
  return { artist: { ...artistMap(a), following }, albums: records, tracks: [...tracks.values()] };
}
export async function followArtist({ id, on }) { await api(on ? "PUT" : "DELETE", "/me/library", undefined, { uris: `spotify:artist:${id}` }); }
export async function liked({ offset = 0 }) {
  const page = await api("GET", "/me/tracks", undefined, { offset, limit: 50 });
  return { tracks: page.items.map(v => track(v.track)).filter(Boolean), more: !!page.next };
}
export async function isLiked({ ids }) {
  const result = {};
  for (let i = 0; i < ids.length; i += 40) {
    const batch = ids.slice(i, i + 40);
    const saved = await api("GET", "/me/library/contains", undefined, { uris: batch.map(id => `spotify:track:${id}`).join(",") });
    batch.forEach((id, n) => { result[id] = !!saved[n]; });
  }
  return result;
}
export async function like({ id, on }) { await api(on ? "PUT" : "DELETE", "/me/library", undefined, { uris: `spotify:track:${id}` }); }
export async function savedAlbums({ offset = 0 }) {
  const page = await api("GET", "/me/albums", undefined, { limit: 30, offset });
  return { albums: page.items.map(v => ({ ...albumMap(v.album), saved: true })), more: !!page.next };
}
export async function saveAlbum({ id, on }) { await api(on ? "PUT" : "DELETE", "/me/library", undefined, { uris: `spotify:album:${id}` }); }
// --- Synchronized Bilingual Lyrics (LRCLIB + NetEase + QQ Music) ---
const LYRIC_TIMEOUT = 6000;
const LYRIC_DURATION_SLACK = 3000;
const LYRIC_CACHE_MAX = 100;
const LYRIC_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const B64_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const HTML_ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const VARIANT_TAG = /\b(live|remix|cover|dj|instrumental|karaoke)\b|伴奏|纯音乐|翻唱/i;
const lyricsCache = new Map();

function hasTimestamps(lrc) { return /\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/.test(String(lrc || "")); }
function cleanTrackTitle(name) {
  const raw = String(name || "").trim();
  const stripped = raw.replace(/\s+-\s+.*$/, "").replace(/\s*[([（【].*?[)\]）】]\s*/g, " ").replace(/\s+/g, " ").trim();
  return stripped || raw;
}
function normalizeMatchText(text) {
  return String(text || "").toLowerCase().replace(/[\s\-_.,!?'":;()[\]{}（）【】《》「」『』、。，！？·/\\]+/g, "");
}
function decodeBase64Utf8(input) {
  if (!input || typeof input !== "string") return "";
  const cleaned = input.replace(/[^A-Za-z0-9+/=]/g, "");
  const bytes = [];
  for (let i = 0; i < cleaned.length; i += 4) {
    const c1 = B64_ALPHABET.indexOf(cleaned[i]);
    const c2 = B64_ALPHABET.indexOf(cleaned[i + 1]);
    if (c1 < 0 || c2 < 0) break;
    const c3 = cleaned[i + 2] === "=" ? -1 : B64_ALPHABET.indexOf(cleaned[i + 2]);
    const c4 = cleaned[i + 3] === "=" ? -1 : B64_ALPHABET.indexOf(cleaned[i + 3]);
    bytes.push((c1 << 2) | (c2 >> 4));
    if (c3 >= 0) bytes.push(((c2 & 15) << 4) | (c3 >> 2));
    if (c4 >= 0) bytes.push(((c3 & 3) << 6) | c4);
  }
  let out = "";
  for (let i = 0; i < bytes.length;) {
    const b0 = bytes[i++];
    if (b0 < 0x80) out += String.fromCharCode(b0);
    else if ((b0 & 0xe0) === 0xc0 && i < bytes.length) out += String.fromCharCode(((b0 & 0x1f) << 6) | (bytes[i++] & 0x3f));
    else if ((b0 & 0xf0) === 0xe0 && i + 1 < bytes.length) {
      const b1 = bytes[i++], b2 = bytes[i++];
      out += String.fromCharCode(((b0 & 0x0f) << 12) | ((b1 & 0x3f) << 6) | (b2 & 0x3f));
    } else if ((b0 & 0xf8) === 0xf0 && i + 2 < bytes.length) {
      const b1 = bytes[i++], b2 = bytes[i++], b3 = bytes[i++];
      const cp = (((b0 & 0x07) << 18) | ((b1 & 0x3f) << 12) | ((b2 & 0x3f) << 6) | (b3 & 0x3f)) - 0x10000;
      if (cp >= 0) out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
    }
  }
  return out;
}
function decodeHtmlEntities(text) {
  return String(text || "").replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, body) => {
    if (body[0] === "#") {
      const cp = body[1] === "x" || body[1] === "X" ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : match;
    }
    return HTML_ENTITIES[body.toLowerCase()] ?? match;
  });
}
function cleanQqTranslation(raw) {
  return decodeHtmlEntities(raw)
    .split(/\r?\n/)
    .filter(line => !/^\[kana:[^\]]*\]\s*$/i.test(line))
    .filter(line => !/^(?:\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\])+\s*\/\/\s*$/.test(line.trim()))
    .join("\n")
    .trim();
}
function pickBestSong(candidates, meta) {
  const wantedTitle = normalizeMatchText(cleanTrackTitle(meta.name));
  const wantedArtists = (meta.artists || []).map(normalizeMatchText).filter(Boolean);
  const targetIsVariant = VARIANT_TAG.test(meta.name || "");
  let best = null, bestScore = -Infinity;
  for (const item of candidates || []) {
    if (!item?.id) continue;
    const diff = meta.durationMs > 0 && item.durationMs > 0 ? Math.abs(item.durationMs - meta.durationMs) : 0;
    if (meta.durationMs > 0 && item.durationMs > 0 && diff > LYRIC_DURATION_SLACK) continue;
    let score = 1000 - diff / 10;
    const candTitle = normalizeMatchText(cleanTrackTitle(item.name));
    if (wantedTitle && candTitle) {
      if (candTitle === wantedTitle) score += 150;
      else if (candTitle.includes(wantedTitle) || wantedTitle.includes(candTitle)) score += 75;
    }
    const candArtists = (item.artists || []).map(normalizeMatchText).filter(Boolean);
    if (wantedArtists.some(wa => candArtists.some(ca => ca === wa || ca.includes(wa) || wa.includes(ca)))) score += 200;
    if (!targetIsVariant && VARIANT_TAG.test(item.name || "")) score -= 250;
    if (score > bestScore) { bestScore = score; best = item; }
  }
  return best;
}
function pickBestLyrics({ lrclib, netease, qq }) {
  for (const candidate of [netease, qq]) {
    if (candidate?.lrc && candidate?.translation) return candidate;
  }
  for (const candidate of [lrclib, netease, qq]) {
    if (candidate?.lrc) return candidate;
  }
  return null;
}
async function fetchJson(url, options, deadline = Date.now() + LYRIC_TIMEOUT) {
  const { response: r, text } = await timedFetch(url, options, deadline);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return text ? JSON.parse(text) : null;
}
async function fetchLrclibLyrics(meta) {
  const deadline = Date.now() + LYRIC_TIMEOUT;
  const headers = { "User-Agent": "mygo-music-spotify-soloist" };
  let entry = await fetchJson(`https://lrclib.net/api/get?${new URLSearchParams({
    track_name: meta.name,
    artist_name: meta.artists[0] || "",
    album_name: meta.album,
    duration: String(Math.round(meta.durationMs / 1000)),
  })}`, { headers }, deadline);
  if (!entry || !hasTimestamps(entry.syncedLyrics)) {
    const found = await fetchJson(`https://lrclib.net/api/search?${new URLSearchParams({
      track_name: cleanTrackTitle(meta.name),
      artist_name: meta.artists[0] || "",
    })}`, { headers }, deadline);
    const list = (Array.isArray(found) ? found : []).map(item => ({
      id: item?.id,
      name: item?.trackName || "",
      artists: item?.artistName ? [item.artistName] : [],
      durationMs: Number(item?.duration || 0) * 1000,
      raw: item,
    })).filter(item => hasTimestamps(item.raw?.syncedLyrics));
    entry = pickBestSong(list, meta)?.raw || entry;
  }
  const lrc = hasTimestamps(entry?.syncedLyrics) ? entry.syncedLyrics : "";
  return lrc ? { lrc, translation: "" } : null;
}
async function fetchNeteaseLyrics(meta) {
  const deadline = Date.now() + LYRIC_TIMEOUT;
  const headers = { Referer: "https://music.163.com/", "User-Agent": LYRIC_UA };
  const query = `${cleanTrackTitle(meta.name)} ${meta.artists[0] || ""}`.trim();
  const search = await fetchJson(`https://music.163.com/api/cloudsearch/pc?${new URLSearchParams({ s: query, type: "1", limit: "10" })}`, { headers }, deadline);
  const candidates = (search?.result?.songs || []).map(item => ({
    id: item?.id,
    name: item?.name || "",
    artists: (item?.ar || []).map(a => a?.name).filter(Boolean),
    durationMs: Number(item?.dt || 0),
  }));
  const matched = pickBestSong(candidates, meta);
  if (!matched) return null;
  const data = await fetchJson(`https://music.163.com/api/song/lyric?${new URLSearchParams({ id: String(matched.id), lv: "1", tv: "-1" })}`, { headers }, deadline);
  if (!data || Number(data.code) !== 200) return null;
  const lrc = hasTimestamps(data.lrc?.lyric) ? data.lrc.lyric : "";
  const translation = hasTimestamps(data.tlyric?.lyric) ? data.tlyric.lyric : "";
  return lrc ? { lrc, translation } : null;
}
async function fetchQqLyrics(meta) {
  const deadline = Date.now() + LYRIC_TIMEOUT;
  const headers = { Referer: "https://y.qq.com/", "User-Agent": LYRIC_UA };
  const query = `${cleanTrackTitle(meta.name)} ${meta.artists[0] || ""}`.trim();
  const search = await fetchJson(`https://c.y.qq.com/soso/fcgi-bin/client_search_cp?${new URLSearchParams({ w: query, p: "1", n: "10", format: "json", cr: "1", new_json: "1" })}`, { headers }, deadline);
  const candidates = (search?.data?.song?.list || []).map(item => ({
    id: item?.mid,
    songId: item?.id,
    name: item?.name || item?.title || "",
    artists: (item?.singer || []).map(s => s?.name).filter(Boolean),
    durationMs: Number(item?.interval || 0) * 1000,
  }));
  const matched = pickBestSong(candidates, meta);
  if (!matched) return null;
  const data = await fetchJson("https://u.y.qq.com/cgi-bin/musicu.fcg", {
    method: "POST",
    headers: { ...headers, "content-type": "application/json" },
    body: JSON.stringify({
      comm: { ct: 19, cv: 1859, uin: "0" },
      req: {
        module: "music.musichallSong.PlayLyricInfo",
        method: "GetPlayLyricInfo",
        param: { songID: matched.songId || 0, songMID: matched.id, trans: 1, roma: 0, lrc_t: 0, crypt: 0 },
      },
    }),
  }, deadline);
  const info = data?.req?.data;
  if (!info) return null;
  const rawLrc = decodeHtmlEntities(decodeBase64Utf8(info.lyric || "")).trim();
  const rawTrans = cleanQqTranslation(decodeBase64Utf8(info.trans || ""));
  const lrc = hasTimestamps(rawLrc) ? rawLrc : "";
  const translation = hasTimestamps(rawTrans) ? rawTrans : "";
  return lrc ? { lrc, translation } : null;
}
function lyricSourceDisabled(key) {
  return typeof host !== "undefined" && host.setting?.(key) === "true";
}
export async function lyrics({ id }) {
  const key = String(id || "");
  if (!key) return { lrc: "", translation: "" };
  const useLrclib = !lyricSourceDisabled("disableLrclibLyrics");
  const useNetease = !lyricSourceDisabled("disableNeteaseLyrics");
  const useQq = !lyricSourceDisabled("disableQqLyrics");
  if (!useLrclib && !useNetease && !useQq) return { lrc: "", translation: "" };
  if (lyricsCache.has(key)) return lyricsCache.get(key);
  const v = await api("GET", `/tracks/${encodeURIComponent(key)}`);
  if (!v) return { lrc: "", translation: "" };
  const meta = {
    name: v.name || "",
    artists: (v.artists || []).map(a => a?.name).filter(Boolean),
    album: v.album?.name || "",
    durationMs: Number(v.duration_ms || 0),
  };
  const [lrclib, netease, qq] = await Promise.allSettled([
    useLrclib ? fetchLrclibLyrics(meta) : Promise.resolve(null),
    useNetease ? fetchNeteaseLyrics(meta) : Promise.resolve(null),
    useQq ? fetchQqLyrics(meta) : Promise.resolve(null),
  ]);
  const chosen = pickBestLyrics({
    lrclib: lrclib.status === "fulfilled" ? lrclib.value : null,
    netease: netease.status === "fulfilled" ? netease.value : null,
    qq: qq.status === "fulfilled" ? qq.value : null,
  });
  const result = chosen ? { lrc: chosen.lrc, translation: chosen.translation || "" } : { lrc: "", translation: "" };
  if (chosen || (lrclib.status === "fulfilled" && netease.status === "fulfilled" && qq.status === "fulfilled")) {
    lyricsCache.set(key, result);
    while (lyricsCache.size > LYRIC_CACHE_MAX) lyricsCache.delete(lyricsCache.keys().next().value);
  }
  return result;
}

// The desktop app owns these child processes; MyGo hides their Windows consoles.
const EXE = typeof host !== "undefined" && host.platform === "darwin" ? "bin/soloist" : "bin/soloist.exe";
const SOLOIST_TARGETS = {
  windows: {
    exe: "bin/soloist.exe",
    deviceName: "MyGo Soloist (Windows)",
    downloadUrl: "https://soloist-builds.spotifycdn.com/soloist_release_windows_x86_64.zip",
    versionPlatform: /windows\/x86_64/i,
  },
  darwin: {
    exe: "bin/soloist",
    deviceName: "MyGo Soloist (macOS)",
    downloadUrl: "https://soloist-builds.spotifycdn.com/soloist_release_osx_arm64.tar.gz",
    versionPlatform: /(?:macos|darwin|osx)\/(?:arm64|aarch64)/i,
  },
};
const DEVICE_NAME = typeof host !== "undefined" && host.platform === "darwin" ? "MyGo Soloist (macOS)" : "MyGo Soloist (Windows)";
const SOLOIST_UPDATE_INTERVAL_MS = 24 * 60 * 60 * 1000;
const SOLOIST_EXPIRY_DAYS = 90;
const SOLOIST_EXPIRY_WARN_DAYS = 14;
function soloistTarget() {
  if (typeof host === "undefined") return null;
  if (host.platform === "windows") {
    if (host.arch && host.arch !== "amd64" && host.arch !== "x86_64") return null;
    return SOLOIST_TARGETS.windows;
  }
  if (host.platform === "darwin") {
    if (host.arch && host.arch !== "arm64" && host.arch !== "aarch64") return null;
    return SOLOIST_TARGETS.darwin;
  }
  return null;
}
function soloistUnsupportedError() {
  if (typeof host !== "undefined" && host.platform === "darwin") {
    return problem("setup", "Spotify Soloist on macOS currently supports Apple Silicon (arm64) only.");
  }
  return problem("setup", "This plugin currently supports Windows x64 and Apple Silicon macOS only.");
}
let configPromise = null, startPromise = null, startGeneration = 0, daemon = null, watcher = null;
let soloistUpdatePromise = null, soloistUpdateState = "";
let authState = null, playback = null, anchoredAt = 0, backendError = null;
let reconnectTimer = null, reconnectDelay = 250;
let managed = { id: "", seen: false, replacement: "", pause: null };
let transitionPending = false, playbackRevision = 0, eventRevision = 0, failedPlay = null;
let sessionRevision = 0, detachedTrackId = "", signedOutAt = 0;
let startupVolumeHandled = false;
let lastPlaybackError = host.storage?.get("lastPlaybackError") || "";
function normalizeEtag(value) { return String(value || "").trim().replace(/^W\//i, "").replace(/^"+|"+$/g, ""); }
function formatBuildDate(ts) {
  if (!Number.isFinite(ts) || ts <= 0) return "";
  const d = new Date(ts * 1000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}
function parseSoloistVersion(raw, platform = typeof host !== "undefined" ? host.platform : "windows") {
  const target = SOLOIST_TARGETS[platform] || SOLOIST_TARGETS.windows;
  const text = String(raw || "").trim();
  const m = text.match(/^soloist\s+([0-9][^\s]*)\s+build\s+(\d+)\b/i);
  if (!m || !target.versionPlatform.test(text)) return null;
  const buildTimestamp = Number(m[2]);
  return { version: m[1], buildTimestamp, buildDate: formatBuildDate(buildTimestamp) };
}
function soloistDaysRemaining(buildTimestamp, now = Date.now()) {
  if (!Number.isFinite(buildTimestamp) || buildTimestamp <= 0) return null;
  return Math.ceil((buildTimestamp * 1000 + SOLOIST_EXPIRY_DAYS * 86400000 - now) / 86400000);
}
function getSoloistBuild() {
  try {
    const v = host.storage?.get("soloistBuild");
    return v && typeof v === "object" ? v : {};
  } catch { return {}; }
}
function saveSoloistBuild(patch) {
  const next = { ...getSoloistBuild(), ...patch };
  try { host.storage?.set("soloistBuild", next); } catch {}
  return next;
}
function isSoloistPlaying() {
  return !!(playback?.is_active && (playback.status === "playing" || playback.status === "buffering")) || !!managed.id;
}
function shouldUpdateSoloist(saved, remote, now = Date.now()) {
  if (saved?.staged?.etag && remote?.etag && saved.staged.etag === remote.etag) return false;
  const daysLeft = soloistDaysRemaining(saved?.buildTimestamp, now);
  if (daysLeft !== null && daysLeft <= 0) return true;
  if (remote?.etag && saved?.etag && remote.etag !== saved.etag) return true;
  if (remote?.lastModifiedMs && saved?.buildTimestamp && remote.lastModifiedMs > saved.buildTimestamp * 1000 + 3600000) return true;
  return false;
}
async function runSoloistUpdater(action, force = false) {
  const isMac = typeof host !== "undefined" && host.platform === "darwin";
  const failMsg = isMac
    ? "Automatic download of Soloist failed. Check your network or place bin/soloist manually."
    : "Automatic download of Soloist failed. Check your network or place bin/soloist.exe manually.";
  if (typeof host === "undefined" || !host.dir) throw new Error(t(failMsg));
  let r;
  if (isMac) {
    const args = [`${host.dir}/scripts/soloist-host.sh`, action];
    if (action === "install") {
      args.push("--plugin-dir", host.dir);
      if (force) args.push("--force-download");
    }
    r = await processResult("/bin/sh", args, 120000);
  } else {
    const args = ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", `${host.dir}/scripts/soloist-host.ps1`, "-Action", action];
    if (action === "install") {
      args.push("-PluginDir", host.dir);
      if (force) args.push("-ForceDownload");
    }
    r = await processResult("powershell.exe", args, 120000);
  }
  if (r.code !== 0) throw new Error(t(failMsg));
  try { return JSON.parse(r.output); }
  catch { throw new Error(t("The Soloist helper returned an invalid response.")); }
}
async function inspectInstalledSoloist() {
  const r = await processResult(EXE, ["--version"], 4000);
  if (r.code !== 0) return null;
  const parsed = parseSoloistVersion(r.output);
  if (!parsed) return null;
  const prev = getSoloistBuild();
  const changed = prev.buildTimestamp && prev.buildTimestamp !== parsed.buildTimestamp;
  return saveSoloistBuild({
    version: parsed.version,
    buildTimestamp: parsed.buildTimestamp,
    ...(changed ? { etag: "", lastModified: "" } : {}),
  });
}
function installSoloist({ force = false, stopRunning = false } = {}) {
  if (soloistUpdatePromise) return soloistUpdatePromise;
  const promise = (async () => {
    soloistUpdateState = "installing";
    if (stopRunning) stopSoloist();
    const res = await runSoloistUpdater("install", force);
    saveSoloistBuild({
      version: res.version || "",
      buildTimestamp: Number(res.buildTimestamp) || 0,
      etag: normalizeEtag(res.etag),
      lastModified: res.lastModified || "",
      checkedAt: Date.now(),
      staged: null,
    });
    return res;
  })().finally(() => {
    soloistUpdateState = "";
    if (soloistUpdatePromise === promise) soloistUpdatePromise = null;
  });
  soloistUpdatePromise = promise;
  return promise;
}
function stageSoloistUpdate() {
  if (soloistUpdatePromise) return soloistUpdatePromise;
  const promise = (async () => {
    soloistUpdateState = "staging";
    const res = await runSoloistUpdater("stage", false);
    const staged = {
      version: res.version || "",
      buildTimestamp: Number(res.buildTimestamp) || 0,
      etag: normalizeEtag(res.etag),
      lastModified: res.lastModified || "",
    };
    saveSoloistBuild({ checkedAt: Date.now(), staged });
    return staged;
  })().finally(() => {
    soloistUpdateState = "";
    if (soloistUpdatePromise === promise) soloistUpdatePromise = null;
  });
  soloistUpdatePromise = promise;
  return promise;
}
async function checkForSoloistUpdate({ force = false } = {}) {
  const target = soloistTarget();
  if (!target || !host.dir || typeof fetch !== "function") return { checked: false };
  if (soloistUpdatePromise) return { checked: false };
  let saved = getSoloistBuild();
  if (saved.staged && !isSoloistPlaying() && !startPromise) {
    await installSoloist({ force: false, stopRunning: true });
    warmupSoloist();
    return { checked: true, updated: true, version: saved.staged.version || "" };
  }
  if (!saved.buildTimestamp) {
    saved = (await inspectInstalledSoloist().catch(() => null)) || saved;
  }
  const now = Date.now();
  const daysLeft = soloistDaysRemaining(saved.buildTimestamp, now);
  if (!force && saved.checkedAt && now - saved.checkedAt < SOLOIST_UPDATE_INTERVAL_MS && (daysLeft === null || daysLeft > SOLOIST_EXPIRY_WARN_DAYS)) {
    return { checked: false };
  }
  const abort = typeof AbortController === "function" ? new AbortController() : null;
  const timer = abort ? setTimeout(() => abort.abort(), 8000) : null;
  let res;
  try {
    res = await fetch(target.downloadUrl, abort ? { method: "HEAD", signal: abort.signal } : { method: "HEAD" });
  } catch {
    return { checked: false };
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
  if (!res?.ok) return { checked: false };
  const remoteEtag = normalizeEtag(res.headers?.get?.("etag"));
  const remoteLastModified = res.headers?.get?.("last-modified") || "";
  const remoteLastModifiedMs = Date.parse(remoteLastModified) || 0;
  const remote = { etag: remoteEtag, lastModified: remoteLastModified, lastModifiedMs: remoteLastModifiedMs };
  if (!shouldUpdateSoloist(saved, remote, now)) {
    saveSoloistBuild({
      checkedAt: now,
      ...(!saved.etag && remoteEtag ? { etag: remoteEtag, lastModified: remoteLastModified } : {}),
    });
    return { checked: true, updated: false };
  }
  const staged = await stageSoloistUpdate();
  if (!isSoloistPlaying() && !startPromise) {
    await installSoloist({ force: false, stopRunning: true });
    warmupSoloist();
    return { checked: true, updated: true, version: staged.version };
  }
  return { checked: true, staged: true, version: staged.version };
}
function playbackError(message) {
  if (message === lastPlaybackError) return;
  lastPlaybackError = message;
  try {
    if (message) host.storage?.set("lastPlaybackError", message);
    else host.storage?.remove("lastPlaybackError");
  } catch {} // A storage failure must not turn an accepted play into a failed load.
}
async function resolveConfig() {
  const directKey = (host.setting?.("soloistApiKey") || "").trim();
  if (directKey) return { key: directKey, source: "setting" };
  return { ...(await helper("config")), source: typeof host !== "undefined" && host.platform === "darwin" ? "keychain" : "dpapi" };
}
const dataArgs = c => (c?.dataDir ? ["-D", c.dataDir] : []);
function config() {
  if (!configPromise) {
    const pending = resolveConfig().catch(e => {
      if (configPromise === pending) configPromise = null;
      throw e;
    });
    configPromise = pending;
  }
  return configPromise;
}
function manage(trackId = "") {
  managed = { id: trackId, seen: false, replacement: "", pause: null };
  transitionPending = false;
}
function forgetSnapshot() {
  authState = null;
  playback = null;
  anchoredAt = 0;
  transitionPending = false;
  ++playbackRevision;
}
function disconnect() {
  if (reconnectTimer !== null) clearTimeout(reconnectTimer);
  reconnectTimer = null;
  reconnectDelay = 250;
  const old = watcher;
  watcher = null;
  killProcess(old);
  forgetSnapshot();
  startupVolumeHandled = false;
  detachedTrackId = "";
  manage();
  failedPlay = null;
}
function stopSoloist() {
  ++startGeneration;
  startPromise = null;
  configPromise = null;
  backendError = null;
  disconnect();
  const old = daemon;
  daemon = null;
  killProcess(old);
}
function onEvent(e) {
  switch (e.type) {
    case "auth_state":
      if (!e.logged_in && (!authState || authState.logged_in)) {
        ++sessionRevision;
        startupVolumeHandled = false;
        failedPlay = null;
        detachedTrackId = "";
        signedOutAt = Date.now();
      }
      authState = e;
      if (!e.logged_in || !e.is_active) {
        if (!e.logged_in) playback = null;
        else if (playback) playback.is_active = false;
        if (managed.seen && e.logged_in && !e.is_active) detachedTrackId = managed.id;
        if (managed.seen || !e.logged_in) manage();
      }
      break;
    case "playback_state": {
      const id = trackIdOf(e.item);
      playback = e;
      ++playbackRevision;
      anchoredAt = Date.now();
      transitionPending = false;
      if (authState && typeof e.is_active === "boolean") authState.is_active = e.is_active;
      if (!e.is_active || authState?.logged_in === false) {
        if (managed.seen) { detachedTrackId = managed.id; manage(); }
      } else if (managed.id && id === managed.id) {
        managed.seen = true;
        managed.replacement = "";
        managed.pause = null;
      } else if (managed.seen && id) {
        // The direct track context survives Spotify autoplay. A different context can be
        // a phone selection even in the last second of the managed track.
        if (e.context?.uri === `spotify:track:${managed.id}` || (!e.context?.uri && managed.replacement === id)) {
          if (managed.replacement !== id) {
            managed.replacement = id;
            managed.pause = null;
          }
        } else manage();
      }
      break;
    }
    case "track_changed":
      if (playback) {
        // This delta has no new context/actions. Request a full snapshot before
        // returning a different track to MyGo or pausing a possible replacement.
        transitionPending ||= !!managed.id && trackIdOf(e.item) !== trackIdOf(playback.item);
        playback.item = e.item;
        playback.available_actions = {};
        playback.position = { position_ms: 0, speed: playback.status === "playing" ? 1 : 0 };
        anchoredAt = Date.now();
      }
      break;
    case "playback_changed":
      if (playback) { anchorPosition(); playback.status = e.status; playback.position.speed = e.status === "playing" ? 1 : 0; }
      break;
    case "position_sync": if (playback) { playback.position = e.position; anchoredAt = Date.now(); } break;
    case "volume_changed": if (playback) playback.volume = e.volume; break;
    case "device_changed":
      if (authState) Object.assign(authState, { is_active: e.is_active, device_name: e.device_name });
      if (playback) playback.is_active = e.is_active;
      if (e.is_active === false) {
        if (managed.seen) detachedTrackId = managed.id;
        manage();
        failedPlay = null;
      }
      break;
  }
  ++eventRevision;
  if (managed.replacement && !managed.pause && targetPlaying(managed.replacement)) {
    pauseReplacement(managed.id, managed.replacement).catch(() => {});
  }
  if (failedPlay) {
    const delta = (e.type === "track_changed" && trackIdOf(e.item) === failedPlay.id) ||
      (e.type === "playback_changed" && e.status === "playing");
    if (delta || (targetPlaying(failedPlay.id) && playbackRevision > failedPlay.revision)) silenceFailedPlay(delta);
  }
}
function trackIdOf(item) { return item?.uri?.replace(/^spotify:track:/, "") || ""; }
function targetPlaying(id) {
  return !transitionPending && playback?.is_active && authState?.logged_in && trackIdOf(playback.item) === id &&
    (playback.status === "playing" || playback.status === "buffering");
}
function pauseReplacement(trackId, replacement) {
  if (managed.pause) return managed.pause;
  if (!targetPlaying(replacement)) return Promise.resolve();
  const task = enqueue(async (current, deadline) => {
    if (current() && managed.id === trackId && managed.replacement === replacement && targetPlaying(replacement)) {
      await ctl(["pause"], budget(deadline, 3000));
    }
  }).catch(e => {
    if (managed.pause === task) managed.pause = null;
    throw e;
  });
  managed.pause = task;
  return task;
}
function silenceFailedPlay(probe) {
  const failed = failedPlay;
  if (failed.pending || Date.now() > failed.until) return;
  failed.pending = true;
  enqueue(async (current, deadline) => {
    try {
      if (probe && current() && failedPlay === failed) await readSnapshot(current, deadline);
      if (current() && failedPlay === failed && Date.now() <= failed.until && targetPlaying(failed.id)) {
        try { await ctl(["pause"], budget(deadline, 3000)); }
        catch (e) {
          await readSnapshot(current, deadline);
          if (current() && failedPlay === failed && targetPlaying(failed.id)) await ctl(["pause"], budget(deadline, 3000));
        }
        if (failedPlay === failed) failedPlay = null;
      }
    } finally { failed.pending = false; }
  }, false).catch(() => {
    failed.pending = false;
    if (failedPlay !== failed) return;
    const warning = t("Soloist could not confirm that late playback was paused.");
    if (!lastPlaybackError.includes(warning)) playbackError([lastPlaybackError, warning].filter(Boolean).join(" "));
  });
}
function positionNow() {
  if (!playback) return 0;
  const p = playback.position || {};
  const duration = playback.item?.decorations?.playback?.duration_ms || Number.MAX_SAFE_INTEGER;
  const elapsed = playback.status === "playing" ? Math.max(0, Date.now() - anchoredAt) * (p.speed || 0) : 0;
  return Math.max(0, Math.min(duration, (p.position_ms || 0) + elapsed));
}
function anchorPosition() { if (playback) { playback.position = { ...playback.position, position_ms: positionNow() }; anchoredAt = Date.now(); } }
async function watch(c) {
  if (watcher) return;
  const runId = startGeneration;
  const p = spawnProcess(EXE, ["ctl", "trace", ...dataArgs(c)]);
  watcher = p;
  const connectedAt = Date.now();
  (async () => {
    try {
      p.closeStdin();
      for (let line; (line = await p.readLine()) !== null && watcher === p;) {
        const at = line.indexOf("{");
        if (at < 0) continue;
        let e;
        try { e = JSON.parse(line.slice(at)); } catch { continue; }
        onEvent(e);
      }
    } finally {
      if (watcher === p) {
        watcher = null;
        killProcess(p);
        forgetSnapshot();
        if (Date.now() - connectedAt >= 5000) reconnectDelay = 250;
        reconnect();
      }
    }
  })().catch(() => {});
  function reconnect() {
    if (runId !== startGeneration || backendError || reconnectTimer !== null) return;
    const timer = setTimeout(() => {
      if (reconnectTimer !== timer || runId !== startGeneration) return;
      reconnectTimer = null;
      if (!backendError && !watcher) watch(c).catch(reconnect);
    }, reconnectDelay);
    reconnectTimer = timer;
    reconnectDelay = Math.min(5000, reconnectDelay * 2);
  }
}
async function ctl(args, timeout = 5000) {
  const runId = startGeneration;
  const c = await config();
  if (runId !== startGeneration) throw configurationChanged();
  let r;
  try { r = await processResult(EXE, ["ctl", ...args, ...dataArgs(c)], timeout); }
  catch (e) {
    if (e.code) throw e;
    const reason = e.message === t("Soloist command timed out.") ? e.message : t("Soloist command failed.");
    throw new Error(`${reason} (${args[0]})`);
  }
  if (r.code) {
    if (r.code === 3 && !authState?.logged_in) {
      throw new Error(t(typeof host !== "undefined" && host.platform === "darwin"
        ? "Not paired: select MyGo Soloist (macOS) in Spotify."
        : "Not paired: select MyGo Soloist (Windows) in Spotify."));
    }
    // Classify locally. The raw CLI output can contain connection details.
    const detail = String(r.error || r.output || "");
    const inactive = /not active|inactive device/i.test(detail);
    const unavailable = /not ready|unavailable action|not available/i.test(detail);
    let reason = t("Soloist command failed.");
    if (inactive) reason = t("Soloist is not the active device.");
    else if (unavailable) reason = t("This playback action is not available yet.");
    else if (/disconnect|connection refused|connection closed|could not connect/i.test(detail)) reason = t("Soloist's local connection was interrupted.");
    const err = new Error(`${reason} (${args[0]}, ${r.code})`);
    err.inactive = inactive;
    err.actionUnavailable = inactive || unavailable;
    throw err;
  }
  return r.output;
}
function configurationChanged() { return new Error(t("Soloist configuration changed. Try again.")); }
async function ensureSoloist() {
  if (watcher && authState) return authState;
  if (startPromise) return startPromise;
  const runId = startGeneration;
  const promise = (async () => {
    backendError = null;
    if (!soloistTarget()) throw soloistUnsupportedError();
    const c = await config();
    if (runId !== startGeneration) throw new Error(t("Soloist configuration changed. Try again."));
    const statusArgs = ["ctl", "status", ...dataArgs(c)];
    let status;
    try { status = await processResult(EXE, statusArgs, 6000); }
    catch (e) {
      if (!e?.missingBinary || !host.dir) throw e;
      await installSoloist({ force: false, stopRunning: false });
      if (runId !== startGeneration) throw new Error(t("Soloist configuration changed. Try again."));
      status = await processResult(EXE, statusArgs, 6000);
    }
    if (runId !== startGeneration) throw new Error(t("Soloist configuration changed. Try again."));
    if (!daemon && (status.code !== 0 || !/running \(pid/.test(status.output))) {
      if (getSoloistBuild().staged && host.dir) {
        try { await installSoloist({ force: false, stopRunning: false }); } catch {}
        if (runId !== startGeneration) throw new Error(t("Soloist configuration changed. Try again."));
      }
      const daemonArgs = [
        "--device-name", DEVICE_NAME,
        "--api-key", c.key,
        ...(c.dataDir ? ["--data-dir", c.dataDir] : []),
        ...(c.cacheDir ? ["--cache-dir", c.cacheDir] : []),
        "--cache-size", "512",
        "--ws", "127.0.0.1:0",
      ];
      for (let attempt = 0; attempt < 2; ++attempt) {
        disconnect();
        backendError = null;
        const p = spawnProcess(EXE, daemonArgs);
        daemon = p;
        try { p.closeStdin(); } catch (e) { daemon = null; killProcess(p); throw e; }
        // Drain stdout so the host's reader never blocks. Do not log credentials.
        (async () => { while (await p.readLine() !== null) {} })().catch(() => {});
        p.wait().catch(() => -1).then(code => {
          if (daemon !== p) return;
          daemon = null; ++sessionRevision; disconnect();
          backendError = code === 10
            ? Object.assign(problem("setup", "Soloist expired. Download a new build from Spotify."), { expired: true })
            : new Error(t("Soloist stopped. Check its installation, API key and pairing."));
          if (code === 10 && !startPromise && host.dir) {
            installSoloist({ force: true, stopRunning: false }).then(() => warmupSoloist()).catch(() => {});
          }
        });
        let started = false;
        const until = Date.now() + 10000;
        while (Date.now() < until) {
          if (runId !== startGeneration) { try { p.kill?.(); } catch {} throw new Error(t("Soloist configuration changed. Try again.")); }
          if (backendError) break;
          let r;
          try { r = await processResult(EXE, statusArgs, 3000); } catch (e) {
            if (daemon === p) { daemon = null; killProcess(p); }
            throw backendError || e;
          }
          if (r.code === 0 && /running \(pid/.test(r.output)) { started = true; break; }
          await delay(250);
        }
        if (started) break;
        if (backendError?.expired && attempt === 0 && host.dir) {
          const expiredErr = backendError;
          try {
            await installSoloist({ force: true, stopRunning: false });
          } catch {
            throw expiredErr;
          }
          if (runId !== startGeneration) throw new Error(t("Soloist configuration changed. Try again."));
          continue;
        }
        if (backendError) throw backendError;
        if (daemon === p) daemon = null;
        try { p.kill?.(); } catch {}
        throw new Error(t("Soloist started but did not respond in time. Check your API key and local firewall."));
      }
    }
    const until = Date.now() + 10000;
    while (!authState && Date.now() < until && !backendError) {
      if (runId !== startGeneration) throw new Error(t("Soloist configuration changed. Try again."));
      if (!watcher && reconnectTimer === null) await watch(c);
      await delay(200);
    }
    if (runId !== startGeneration) throw new Error(t("Soloist configuration changed. Try again."));
    if (backendError) throw backendError;
    if (!authState) {
      const stalled = watcher;
      watcher = null;
      killProcess(stalled);
      throw new Error(t("Soloist did not provide its local connection state."));
    }
    return authState;
  })().finally(() => { if (startPromise === promise) startPromise = null; });
  startPromise = promise;
  return promise;
}
function warmupSoloist() {
  if (!soloistTarget()) return;
  ensureSoloist().then(() => checkForSoloistUpdate()).catch(() => {});
}
async function ready() {
  const epoch = startGeneration;
  await ensureSoloist();
  while (authState && !authState.logged_in && Date.now() - signedOutAt < 1500) await delay(100);
  if (epoch !== startGeneration) throw configurationChanged();
  if (!authState) throw backendError || new Error(t("Soloist did not provide its local connection state."));
  if (!authState.logged_in) {
    throw new Error(t(typeof host !== "undefined" && host.platform === "darwin"
      ? "Not paired: select MyGo Soloist (macOS) in Spotify."
      : "Not paired: select MyGo Soloist (Windows) in Spotify."));
  }
}
const LOCAL_DEVICE_ID = "soloist";
const EXTERNAL_STATE_TTL = 2500;
let activeDeviceId = LOCAL_DEVICE_ID;
let activeDeviceName = "";
let knownDevices = new Map();
let externalState = null;
let externalLastTrackId = "";
let externalVolumeCache = 50;
let browseActionNonce = 0;

function hasSpotifyApi() { return typeof api === "function" && !!host.storage?.get?.("session"); }
function isLocalTarget() { return !activeDeviceId || activeDeviceId === LOCAL_DEVICE_ID; }
function localDeviceName() { return authState?.device_name || DEVICE_NAME; }
function invalidateExternalState() { externalState = null; }
function syncExternalVolume(v) {
  if (typeof v === "number" && Number.isFinite(v)) externalVolumeCache = Math.max(0, Math.min(100, Math.round(v)));
}
function externalPositionNow(st) {
  if (!st) return 0;
  const elapsed = st.playing ? Math.max(0, Date.now() - st.at) : 0;
  const pos = st.position + elapsed;
  return st.duration > 0 ? Math.min(pos, st.duration) : pos;
}
function resetConnectTarget() {
  activeDeviceId = LOCAL_DEVICE_ID;
  activeDeviceName = "";
  knownDevices.clear();
  invalidateExternalState();
  externalLastTrackId = "";
}
function matchLocalWebDevice(devices) {
  const list = Array.isArray(devices) ? devices : [];
  if (authState?.device_id) {
    const byId = list.find(d => d?.id && d.id === authState.device_id);
    if (byId) return byId;
  }
  const targetName = localDeviceName().trim().toLowerCase();
  const byName = list.filter(d => d?.id && String(d.name || "").trim().toLowerCase() === targetName);
  if (byName.length <= 1) return byName[0] || null;
  return byName.find(d => !!d.is_active === !!authState?.is_active) || byName[0];
}
function deviceTypeLabel(type) {
  switch (String(type || "")) {
    case "Soloist": return t("Local Soloist");
    case "Smartphone": return t("Smartphone");
    case "Computer": return t("Computer");
    case "Speaker": return t("Speaker");
    case "TV": return t("TV");
    case "Tablet": return t("Tablet");
    default: return type || t("Spotify Connect");
  }
}
async function fetchConnectDevices({ timeout = 4000 } = {}) {
  let localAuth = null, localError = null;
  const localTask = (async () => {
    try { localAuth = await within(ensureSoloist(), timeout); }
    catch (e) { localError = e; }
  })();
  let webDevices = null, webAvailable = false;
  const webTask = (async () => {
    if (!hasSpotifyApi()) return;
    try {
      const data = await api("GET", "/me/player/devices", undefined, undefined, Date.now() + timeout);
      webDevices = Array.isArray(data?.devices) ? data.devices : [];
      webAvailable = true;
    } catch {}
  })();
  await Promise.all([localTask, webTask]);
  const localWeb = webAvailable ? matchLocalWebDevice(webDevices) : null;
  const externals = (webDevices || [])
    .filter(d => d?.id && !d.is_restricted && (!localWeb || d.id !== localWeb.id))
    .map(d => ({
      id: d.id,
      name: String(d.name || d.id),
      type: d.type || "Device",
      active: !!d.is_active,
      isLocal: false,
      volume: d.volume_percent,
      supportsVolume: d.supports_volume !== false,
    }));
  const externalActive = externals.some(d => d.active);
  const devices = [];
  if (localAuth || soloistTarget()) {
    const localActive = webAvailable && externalActive ? false : !!(localAuth?.is_active || localWeb?.is_active);
    devices.push({
      id: LOCAL_DEVICE_ID,
      name: localAuth?.device_name || DEVICE_NAME,
      type: "Soloist",
      active: localActive,
      paired: !!localAuth?.logged_in,
      isLocal: true,
      webId: localWeb?.id || "",
    });
  }
  devices.push(...externals);
  if (!localAuth && externals.length === 0 && localError) throw localError;
  knownDevices = new Map(devices.map(d => [d.id, d]));
  if (!isLocalTarget()) {
    const currentExt = knownDevices.get(activeDeviceId);
    if (currentExt?.name) activeDeviceName = currentExt.name;
  }
  return { localAuth, localError, localWebId: localWeb?.id || "", devices, webAvailable };
}
export async function browse({ page }) {
  const isStatusPage = page === "soloist" || String(page || "").startsWith("soloist:refresh:") || String(page || "").startsWith("soloist:use:");
  if (!isStatusPage) return { title: "Spotify Soloist", sections: [] };
  let switchNotice = "";
  if (String(page).startsWith("soloist:use:") && typeof remoteUse === "function") {
    const raw = String(page).slice("soloist:use:".length);
    const sep = raw.lastIndexOf(":");
    const encodedId = sep > 0 ? raw.slice(0, sep) : raw;
    let targetId = encodedId;
    try { targetId = decodeURIComponent(encodedId); } catch {}
    try {
      await remoteUse({ deviceId: targetId });
      const chosenName = targetId === LOCAL_DEVICE_ID
        ? localDeviceName()
        : (activeDeviceName || knownDevices.get(targetId)?.name || targetId);
      switchNotice = `${t("Switched playback device to:")} ${chosenName}`;
    } catch (e) {
      switchNotice = e?.message || t("Failed to switch Spotify playback device.");
    }
  }
  let description = "";
  let connectInfo = null;
  if (hasSpotifyApi()) {
    try { connectInfo = await fetchConnectDevices({ timeout: 5000 }); }
    catch (e) { connectInfo = { localAuth: null, localError: e, devices: [], webAvailable: false }; }
  }
  if (!isLocalTarget()) {
    description = `${t("Playing via Spotify Connect:")} ${activeDeviceName || activeDeviceId}`;
  } else if (connectInfo) {
    if (connectInfo.localAuth) {
      description = connectInfo.localAuth.logged_in
        ? t("Paired and ready. Soloist runs without a terminal window when started by this plugin.")
        : t(typeof host !== "undefined" && host.platform === "darwin"
          ? "Waiting for pairing: select MyGo Soloist (macOS) in the Spotify app on your phone."
          : "Waiting for pairing: select MyGo Soloist (Windows) in the Spotify app on your phone.");
    } else if (connectInfo.localError) {
      description = soloistUpdateState ? t("Downloading the latest official Spotify Soloist build...") : connectInfo.localError.message;
    }
  } else {
    try {
      const a = await within(ensureSoloist(), 5000);
      description = a.logged_in
        ? t("Paired and ready. Soloist runs without a terminal window when started by this plugin.")
        : t(typeof host !== "undefined" && host.platform === "darwin"
          ? "Waiting for pairing: select MyGo Soloist (macOS) in the Spotify app on your phone."
          : "Waiting for pairing: select MyGo Soloist (Windows) in the Spotify app on your phone.");
    } catch (e) {
      description = soloistUpdateState ? t("Downloading the latest official Spotify Soloist build...") : e.message;
    }
  }
  if (switchNotice) description = description ? `${switchNotice}\n${description}` : switchNotice;
  const sections = [{ title: t("Official Spotify audio"), empty: t("Soloist handles playback. Use MyGo Music to select songs and control playback. Keep this local API bound to 127.0.0.1.") }];
  let build = getSoloistBuild();
  if (!build.version && !soloistUpdateState) {
    build = (await within(inspectInstalledSoloist(), 1500).catch(() => null)) || build;
  }
  if (soloistUpdateState) {
    sections.unshift({ title: t("Soloist Engine"), empty: t("Downloading the latest official Spotify Soloist build...") });
  } else if (build.version) {
    const date = formatBuildDate(build.buildTimestamp);
    const days = soloistDaysRemaining(build.buildTimestamp);
    const parts = [date ? `${build.version} (${date})` : build.version];
    if (days !== null) {
      parts.push(days > 0 ? `${t("Expires in")} ${days} ${t("days")}` : t("Expired (auto-updating on next start)"));
    }
    if (build.staged?.version) {
      parts.push(`${t("Update ready (applies automatically when idle or on restart):")} ${build.staged.version}`);
    }
    sections.unshift({ title: t("Soloist Engine"), empty: parts.join(" · ") });
  }
  if (connectInfo && (connectInfo.devices.length > 0 || connectInfo.webAvailable)) {
    const links = connectInfo.devices.map(d => {
      const selected = d.isLocal ? isLocalTarget() : activeDeviceId === d.id;
      const typeText = deviceTypeLabel(d.type);
      const statusText = selected
        ? (d.active ? t("Active") : t("Selected"))
        : (d.active ? t("Active on Spotify · Click to control") : t("Click to switch"));
      return {
        title: selected ? `● ${d.name}` : d.name,
        subtitle: `${statusText} · ${typeText}`,
        page: `soloist:use:${encodeURIComponent(d.id)}:${++browseActionNonce}`,
      };
    });
    links.push({
      title: t("Refresh devices"),
      subtitle: t("Scan online Spotify Connect devices"),
      page: `soloist:refresh:${++browseActionNonce}`,
    });
    sections.unshift({ title: t("Playback Devices"), links });
  }
  if (lastPlaybackError) sections.unshift({ title: t("Last Playback Error"), empty: lastPlaybackError });
  return { title: t("Playback Status"), description, sections };
}
// MyGo gives plugin calls 30 seconds, including time spent behind another command.
let queueJob = Promise.resolve();
let playGeneration = 0;
function enqueue(run, report = true, generation = playGeneration, needLocal = null) {
  const epoch = startGeneration, deadline = Date.now() + 26000;
  let expired = false, session = null;
  function current() {
    if (epoch !== startGeneration) throw configurationChanged();
    if (session !== null && session !== sessionRevision) {
      throw backendError || new Error(t(typeof host !== "undefined" && host.platform === "darwin"
        ? "Not paired: select MyGo Soloist (macOS) in Spotify."
        : "Not paired: select MyGo Soloist (Windows) in Spotify."));
    }
    return !expired && (generation === null || generation === playGeneration);
  }
  const job = queueJob.then(async () => {
    if (!current()) return;
    const useLocal = needLocal === null ? isLocalTarget() : !!needLocal;
    if (useLocal) {
      await within(ready(), deadline - Date.now());
      session = sessionRevision;
    }
    if (!current()) return;
    await run(current, deadline);
    current();
  });
  queueJob = job.catch(() => {});
  return within(job, deadline - Date.now() + 500).catch(e => {
    expired = true;
    if (generation !== null && generation !== playGeneration) return;
    if (report && epoch === startGeneration) playbackError(e.message);
    throw e;
  });
}
function budget(deadline, max) {
  const ms = Math.min(max, deadline - Date.now());
  if (ms <= 0) throw timeoutError();
  return ms;
}
async function readSnapshot(current, deadline) {
  const revision = eventRevision;
  const raw = await ctl(["now", "--json"], budget(deadline, 1500));
  let state;
  try { state = JSON.parse(raw); } catch {}
  if (state?.type !== "playback_state") throw new Error(t("Soloist did not provide its local connection state."));
  if (current() && revision === eventRevision) onEvent(state);
}
async function waitForTrack(id, since, current, deadline, seekable) {
  function matches() {
    return playbackRevision > since && targetPlaying(id) && (!seekable ||
      (playback.status === "playing" && (!playback.available_actions || playback.available_actions.seek != null)));
  }
  let probeAt = Date.now() + 400;
  while (current() && Date.now() < deadline) {
    if (matches()) return true;
    if (Date.now() >= probeAt) {
      try { await readSnapshot(current, deadline); } catch {}
      probeAt = Date.now() + 600;
    } else await delay(Math.min(100, deadline - Date.now()));
  }
  return current() && matches();
}
async function activate(current, deadline, force = false) {
  if (!force && authState?.is_active) return;
  try { await ctl(["activate"], budget(deadline, 4000)); }
  catch (e) {
    if (e.code) throw e;
    await delay(200);
    if (current() && !authState?.is_active) await ctl(["activate"], budget(deadline, 4000));
  }
}
function setLocalVolume(percent, deadline) {
  return ctl(["volume", String(Math.max(0, Math.min(100, Math.round(percent))))], budget(deadline, 5000));
}
async function applyInitialVolume(current, deadline) {
  if (startupVolumeHandled) return;
  const value = (host.setting?.("localStartupVolume") || "").trim();
  const percent = Number(value);
  if (!/^\d{1,3}$/.test(value) || percent > 100) {
    startupVolumeHandled = true;
    return;
  }
  await setLocalVolume(percent, deadline);
  // The CLI acknowledges dispatch, so confirm the volume before starting audio.
  const until = Math.min(deadline, Date.now() + 2000);
  while (current()) {
    if (Date.now() >= until) throw new Error(t("Soloist did not confirm the startup volume."));
    try { await readSnapshot(current, until); } catch {}
    if (!current()) return;
    if (playback?.volume === percent) {
      startupVolumeHandled = true;
      return;
    }
    await delay(Math.max(0, Math.min(150, until - Date.now())));
  }
}
async function playTarget(id, position, current, deadline, resume = false) {
  await activate(current, deadline);
  if (!current()) return;
  await applyInitialVolume(current, deadline);
  if (!current()) return;
  detachedTrackId = "";
  const since = playbackRevision;
  const timeout = budget(deadline, 6500);
  if (!resume) manage(id);
  const command = resume ? ["play"] : ["play", `spotify:track:${id}`];
  let commandError;
  try { await ctl(command, timeout); }
  catch (e) {
    commandError = e;
    // Retry only an explicit unavailable-action rejection. An ambiguous transport
    // failure may already be playing the track and must be reconciled by observation.
    if (e.actionUnavailable && current()) {
      await delay(200);
      if (current() && !(playbackRevision > since && targetPlaying(id))) {
        try {
          if (e.inactive) await activate(current, deadline, true);
          if (!current()) return;
          await ctl(command, budget(deadline, 4000));
          commandError = null;
        } catch (retryError) { commandError = retryError; }
      }
    }
  }
  if (!current()) return;
  const confirmed = await waitForTrack(id, since, current, Math.min(deadline, Date.now() + (commandError ? 3500 : 6500)), false);
  if (!current()) return;
  if (!confirmed) {
    manage();
    // The CLI cannot retract a request already received by the daemon. Reconcile a
    // late target event while this is still the listener's most recent selection.
    failedPlay = { id, revision: since, until: Date.now() + 30000 };
    throw commandError || new Error(t("Soloist did not confirm playback of the selected track."));
  }
  if (!managed.id) { manage(id); managed.seen = true; }
  let warning = "";
  const pos = Math.max(0, Math.round(position));
  if (pos > 0) {
    const until = Math.min(deadline, Date.now() + 6000);
    const seekable = await waitForTrack(id, since, current, until, true);
    if (!current()) return;
    let restored = false;
    if (seekable) {
      for (let attempt = 0; attempt < 2 && current() && targetPlaying(id); ++attempt) {
        try { await ctl(["seek", String(pos)], budget(deadline, 2000)); restored = true; break; }
        catch {
          try { await readSnapshot(current, deadline); } catch {}
          if (targetPlaying(id) && Math.abs(positionNow() - pos) < 1000) { restored = true; break; }
          if (attempt === 0) await delay(150);
        }
      }
    }
    if (!restored) warning = t("Playback started, but the saved position could not be restored.");
  }
  for (const mode of ["shuffle", "repeat"]) {
    if (!current() || !targetPlaying(id)) break;
    const value = playback.options?.[mode];
    if (value && value !== "off") {
      try { await ctl([mode, "off"], budget(deadline, 1500)); }
      catch { warning ||= t("Playback started, but the Soloist playback options could not be reset."); }
    }
  }
  if (current()) playbackError(warning);
}
function externalApiError(e) {
  if (e?.status === 404 || e?.reason === "NO_ACTIVE_DEVICE") {
    return new Error(t("Selected Spotify device is unavailable. Refresh devices in Playback Status or switch back to local Soloist."));
  }
  return e;
}
async function externalPlay(id, position, deadline) {
  const pos = Math.max(0, Math.round(position));
  try {
    await api("PUT", "/me/player/play", { uris: [`spotify:track:${id}`], ...(pos > 0 ? { position_ms: pos } : {}) }, { device_id: activeDeviceId }, deadline);
  } catch (e) { throw externalApiError(e); }
  externalLastTrackId = id;
  externalState = { playing: true, trackId: id, position: pos, duration: 0, volume: externalVolumeCache, device: activeDeviceName || activeDeviceId, at: Date.now(), fetchedAt: 0 };
  playbackError("");
}
async function externalPause(deadline) {
  try {
    await api("PUT", "/me/player/pause", undefined, { device_id: activeDeviceId }, deadline);
  } catch (e) {
    if (!(e?.status === 403 && /Restriction violated|ALREADY_PAUSED/i.test(`${e.reason || ""} ${e.message || ""}`))) throw externalApiError(e);
  }
  invalidateExternalState();
}
async function externalResume(deadline) {
  try {
    await api("PUT", "/me/player/play", undefined, { device_id: activeDeviceId }, deadline);
    invalidateExternalState();
    playbackError("");
  } catch (e) {
    if ((e?.status === 404 || e?.reason === "NO_ACTIVE_DEVICE") && externalLastTrackId) {
      return externalPlay(externalLastTrackId, 0, deadline);
    }
    throw externalApiError(e);
  }
}
async function externalSeek(position, deadline) {
  const pos = Math.max(0, Math.round(position));
  try {
    await api("PUT", "/me/player/seek", undefined, { position_ms: pos, device_id: activeDeviceId }, deadline);
  } catch (e) { throw externalApiError(e); }
  invalidateExternalState();
}
async function externalVolume(percent, deadline) {
  const vol = Math.max(0, Math.min(100, Math.round(percent)));
  try {
    await api("PUT", "/me/player/volume", undefined, { volume_percent: vol, device_id: activeDeviceId }, deadline);
    externalVolumeCache = vol;
    invalidateExternalState();
  } catch (e) {
    if (e?.status === 403 && /VOLUME_CONTROL_DISALLOWED/i.test(`${e.reason || ""} ${e.message || ""}`)) {
      playbackError(t("This Spotify device does not allow remote volume control."));
      return;
    }
    throw externalApiError(e);
  }
}
async function readExternalState() {
  if (!hasSpotifyApi()) {
    resetConnectTarget();
    return readRemoteState();
  }
  if (externalState && externalState.fetchedAt && Date.now() - externalState.fetchedAt < EXTERNAL_STATE_TTL) {
    return {
      playing: externalState.playing,
      trackId: externalState.trackId,
      position: externalPositionNow(externalState),
      duration: externalState.duration,
      volume: externalState.volume,
      device: externalState.device,
    };
  }
  const st = await api("GET", "/me/player", undefined, undefined, Date.now() + 6000);
  if (!st || !st.item) {
    invalidateExternalState();
    return null;
  }
  if (st.is_playing && st.device?.id && st.device.id !== activeDeviceId) {
    const localWebId = knownDevices.get(LOCAL_DEVICE_ID)?.webId;
    if ((localWebId && st.device.id === localWebId) || (authState?.is_active && String(st.device.name || "").trim().toLowerCase() === localDeviceName().trim().toLowerCase())) {
      activeDeviceId = LOCAL_DEVICE_ID;
      activeDeviceName = "";
      invalidateExternalState();
      return readRemoteState();
    }
    activeDeviceId = st.device.id;
    activeDeviceName = st.device.name || st.device.id;
  } else if (st.device?.id === activeDeviceId && st.device?.name) {
    activeDeviceName = st.device.name;
  }
  syncExternalVolume(st.device?.volume_percent);
  const trackId = st.item.id || "";
  if (trackId) externalLastTrackId = trackId;
  const now = Date.now();
  externalState = {
    playing: !!st.is_playing,
    trackId,
    position: st.progress_ms || 0,
    duration: st.item.duration_ms || 0,
    volume: externalVolumeCache,
    device: st.device?.name || activeDeviceName || activeDeviceId,
    at: now,
    fetchedAt: now,
  };
  return {
    playing: externalState.playing,
    trackId: externalState.trackId,
    position: externalState.position,
    duration: externalState.duration,
    volume: externalState.volume,
    device: externalState.device,
  };
}
export async function remotePlay({ ids, start = 0, position = 0 }) {
  ++playGeneration;
  failedPlay = null;
  return enqueue((current, deadline) => {
    const id = ids?.[start];
    if (!id) throw new Error(t("No track selected."));
    if (!isLocalTarget()) return externalPlay(id, position, deadline);
    return playTarget(id, position, current, deadline);
  });
}
export async function remotePause() {
  ++playGeneration;
  if (isLocalTarget() && managed.id && (!managed.seen || playback?.status === "buffering")) failedPlay = { id: managed.id, revision: playbackRevision, until: Date.now() + 30000 };
  return enqueue((current, deadline) => {
    if (!isLocalTarget()) return externalPause(deadline);
    return ctl(["pause"], budget(deadline, 5000));
  });
}
export async function remoteResume() {
  ++playGeneration;
  failedPlay = null;
  return enqueue(async (current, deadline) => {
    if (!isLocalTarget()) return externalResume(deadline);
    if (!detachedTrackId && !managed.id && !playback?.item) await readSnapshot(current, deadline);
    if (!current()) return;
    const id = detachedTrackId || managed.id || trackIdOf(playback?.item);
    if (!id) throw new Error(t("No track selected."));
    const duration = playback?.item?.decorations?.playback?.duration_ms || 0;
    const atEnd = managed.seen && playback?.status === "paused" && duration > 0 && positionNow() >= duration;
    return playTarget(id, 0, current, deadline, !atEnd && !managed.replacement && !detachedTrackId);
  });
}
export async function remoteSeek({ position }) {
  return enqueue((current, deadline) => {
    if (!isLocalTarget()) return externalSeek(position, deadline);
    return ctl(["seek", String(Math.max(0, Math.round(position)))], budget(deadline, 5000));
  });
}
export async function remoteVolume({ percent }) {
  return enqueue((current, deadline) => {
    if (!isLocalTarget()) return externalVolume(percent, deadline);
    return setLocalVolume(percent, deadline);
  }, true, null);
}
async function reportObservation(read) {
  const epoch = startGeneration, generation = playGeneration;
  try { return await read(); } catch (e) {
    if (epoch === startGeneration && generation === playGeneration && !lastPlaybackError) playbackError(e.message);
    throw e;
  }
}
export async function remoteState() { return reportObservation(readRemoteState); }
async function readRemoteState() {
  if (!isLocalTarget()) return readExternalState();
  await ready();
  if (transitionPending || (managed.id && (!playback || !managed.seen))) {
    const epoch = startGeneration, generation = playGeneration;
    await readSnapshot(() => epoch === startGeneration && generation === playGeneration, Date.now() + 2000);
  }
  if (detachedTrackId && !playback?.is_active) throw new Error(t("Playback moved to another Spotify device."));
  if (managed.replacement) {
    await pauseReplacement(managed.id, managed.replacement);
    if (managed.replacement) return null;
  }
  if (transitionPending || (managed.id && (!playback || !managed.seen))) throw new Error(t("Waiting for the selected track."));
  if (!playback?.is_active) return null;
  return { playing: playback.status === "playing" || playback.status === "buffering", trackId: trackIdOf(playback.item), position: positionNow(), duration: playback.item?.decorations?.playback?.duration_ms || 0, volume: playback.volume || 0, device: authState?.device_name || DEVICE_NAME };
}
export async function remoteDevices() {
  return reportObservation(async () => {
    const { devices } = await fetchConnectDevices();
    return devices.map(d => ({ id: d.id, name: d.name, active: !!d.active }));
  });
}
async function switchToLocal(current, deadline, localReady = false) {
  const wasExternal = !isLocalTarget();
  let shouldPlay = false;
  if (wasExternal && hasSpotifyApi()) {
    try {
      const st = await api("GET", "/me/player", undefined, undefined, Math.min(deadline, Date.now() + 3000));
      shouldPlay = !!st?.is_playing;
    } catch { shouldPlay = !!externalState?.playing; }
  }
  if (!localReady) await within(ready(), deadline - Date.now());
  if (!current()) return;
  activeDeviceId = LOCAL_DEVICE_ID;
  activeDeviceName = "";
  detachedTrackId = "";
  invalidateExternalState();
  if (wasExternal && hasSpotifyApi()) {
    let localWebId = knownDevices.get(LOCAL_DEVICE_ID)?.webId || "";
    if (!localWebId) {
      try { localWebId = (await fetchConnectDevices({ timeout: Math.min(3000, Math.max(500, deadline - Date.now())) })).localWebId; } catch {}
    }
    if (localWebId) {
      try { await api("PUT", "/me/player", { device_ids: [localWebId], play: shouldPlay }, undefined, Math.min(deadline, Date.now() + 4000)); } catch {}
    }
  }
  await activate(current, deadline, wasExternal);
  if (wasExternal && current()) {
    try { await readSnapshot(current, deadline); } catch {}
    playbackError("");
  }
}
export async function remoteUse({ deviceId }) {
  const id = String(deviceId || "").trim();
  const knownLocalWebId = knownDevices.get(LOCAL_DEVICE_ID)?.webId || "";
  const targetLocal = id === LOCAL_DEVICE_ID || (!!knownLocalWebId && id === knownLocalWebId);
  return enqueue(async (current, deadline) => {
    if (targetLocal) return switchToLocal(current, deadline, true);
    if (!id || !hasSpotifyApi()) throw new Error(t("Unknown Soloist device."));
    let dev = knownDevices.get(id);
    if (!dev || dev.isLocal) {
      const info = await fetchConnectDevices({ timeout: Math.min(4000, Math.max(1000, deadline - Date.now())) });
      if (info.localWebId && info.localWebId === id) {
        return switchToLocal(current, deadline, false);
      }
      dev = knownDevices.get(id);
    }
    if (!dev || dev.isLocal) {
      throw new Error(t("Selected Spotify device is unavailable. Refresh devices in Playback Status or switch back to local Soloist."));
    }
    let wasPlaying = false;
    if (isLocalTarget()) {
      wasPlaying = playback?.status === "playing" || playback?.status === "buffering";
    } else if (externalState) {
      wasPlaying = !!externalState.playing;
    } else {
      try {
        const st = await api("GET", "/me/player", undefined, undefined, Math.min(deadline, Date.now() + 3000));
        wasPlaying = !!st?.is_playing;
      } catch {}
    }
    try {
      await api("PUT", "/me/player", { device_ids: [id], play: wasPlaying }, undefined, deadline);
    } catch (e) { throw externalApiError(e); }
    activeDeviceId = id;
    activeDeviceName = dev.name || id;
    syncExternalVolume(dev.volume);
    manage();
    detachedTrackId = "";
    failedPlay = null;
    invalidateExternalState();
    playbackError("");
  }, true, null, targetLocal);
}

// Start Soloist in the background as soon as MyGo mounts this plugin runtime.
if (typeof setTimeout === "function") setTimeout(warmupSoloist, 0);
