// Sign-in for a Flisk site, through login.flisk.si (flisk-sh/connectors ADR 0126, 0133 and 0142). No packages, no database.
// Runs in a Worker, in bun and in node. A site never writes its own version of this: change the source in flisk-sh/gel.
//
//   const auth = fliskSession({ slug: 'fleet' });
//   /auth/start   return auth.start(request, env);
//   /auth/done    const { user, next } = await auth.done(request, env);
//                 return user ? auth.finish(env, user, next) : auth.failed(env, '/?signin=failed');
//   a page        const user = await auth.read(request, env);          // { login, id, since } or null
//   a change      if (!auth.fromOurPages(request, env)) refuse it
//   sign out      set-cookie: auth.signOut(env)
//
// With OpenID Connect (ADR 0138 and 0140): fliskSession({ slug: 'fleet', oidc: true }). The line of the site in flisk-sh/login
// src/sites.js needs oidc: true first. What changes for the site:
//   the user has `user`, the Flisk user id. Keep data under it. `login` and `id` are GitHub's
//   a page         const { user, cookies } = await auth.check(request, env);                       // asks login once in 15 minutes
//   a change that deletes, spends or opens something   auth.check(request, env, { sensitive: true })  // always asks
//   sign out       set-cookie: await auth.end(request, env)                                        // ends it at login too
//   add every line of `cookies` to the answer. With down: true login did not answer: say so, and change nothing
// anyAccount: true also lets in people without GitHub. Their login and id are null, so never find or allow anything by these two.
//
// env: PUBLIC_ORIGIN, SESSION_SECRET (a secret of this site only), LOGIN_PUBLIC_KEY, and LOGIN_ORIGIN (https://login.flisk.si).
// LOGIN, a service binding to flisk-login, is used for the calls to login when the site has it.

/**
 * @typedef {{ login: string, id: number, createdAt?: string, authTime?: number }} Person  The GitHub name, GitHub's own number for
 *   the account, and, only right after a sign-in, when GitHub made the account (to notice a name that somebody else had before) and
 *   authTime: when they last came back from GitHub, in seconds. It is long ago when they picked the account from login's list.
 * @typedef {{ login: string, id: number, since: number }} User  since: when they last came back from GitHub, in milliseconds.
 * @typedef {{ login: string | null, id: number | null, user: string, name: string, kind: string, since: number }} FliskUser  With oidc.
 *   user: the Flisk user id. kind: github, google, flisk or agent. name is only for showing.
 * @typedef {{ PUBLIC_ORIGIN: string, SESSION_SECRET?: string, LOGIN_PUBLIC_KEY?: string, LOGIN_ORIGIN?: string, LOGIN?: { fetch: typeof fetch } }} SessionEnv
 */

const NAME = /^[A-Za-z0-9-]{1,39}$/;
const STATE_SECONDS = 600;
const CHECK_SECONDS = 15 * 60;   // how long a site believes login's last answer
const DOWN_SECONDS = 60 * 60;    // and how long while login does not answer
const USER = /^usr_[0-9a-f]{32}$/;
const KINDS = ['github', 'google', 'flisk', 'agent'];
const enc = new TextEncoder();
const dec = new TextDecoder();
/** @param {ArrayBuffer | Uint8Array} buf */
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
/** @param {string} s */
const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
/** @param {string} s */
const parse = (s) => JSON.parse(dec.decode(bytes(s)));
/** @param {string} secret */
const macKey = (secret) => crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
/** @param {any} p */
const isPerson = (p) => typeof p?.login === 'string' && NAME.test(p.login) && Number.isSafeInteger(p.id) && p.id > 0;

/** What a cookie or ID token says about a Flisk user. @param {any} p @param {boolean} any  also without GitHub */
const isUser = (p, any) => typeof p?.sub === 'string' && USER.test(p.sub) && typeof p.name === 'string' && KINDS.includes(p.kind) && (p.kind === 'github' ? isPerson(p) : any && p.login == null && p.id == null);
/** @param {SessionEnv} env */
const loginOrigin = (env) => env.LOGIN_ORIGIN || 'https://login.flisk.si';
const random = () => b64u(crypto.getRandomValues(new Uint8Array(32)));

/**
 * A form sent to login by this site's server. null when login did not answer, or not in time.
 * @param {SessionEnv} env @param {string} path @param {Record<string, string>} form
 */
async function askLogin(env, path, form) {
  const init = { method: 'POST', body: new URLSearchParams({ client_id: env.PUBLIC_ORIGIN, ...form }), signal: AbortSignal.timeout(5000) };
  try { return await (env.LOGIN ? env.LOGIN.fetch(loginOrigin(env) + path, init) : fetch(loginOrigin(env) + path, init)); } catch { return null; }
}

/**
 * The claims of an ID token when it is genuine, for this site and for this sign-in; otherwise null.
 * @param {string} token @param {SessionEnv} env @param {string} nonce
 */
async function verifyIdToken(token, env, nonce, now = Date.now()) {
  if (typeof token !== 'string' || !env.LOGIN_PUBLIC_KEY) return null;
  try {
    const parts = token.split('.');
    const [head, claims, sig] = parts;
    if (parts.length !== 3 || !head || !claims || !sig || parse(head).alg !== 'EdDSA') return null;
    const key = await crypto.subtle.importKey('raw', bytes(env.LOGIN_PUBLIC_KEY), 'Ed25519', false, ['verify']);
    if (!(await crypto.subtle.verify('Ed25519', key, bytes(sig), enc.encode(`${head}.${claims}`)))) return null;
    const p = parse(claims);
    return p.iss === loginOrigin(env) && p.aud === env.PUBLIC_ORIGIN && p.nonce === nonce && p.exp * 1000 > now && Number.isSafeInteger(p.auth_time) ? p : null;
  } catch {
    return null;
  }
}

/**
 * Only a path on this site. "//evil.com" and "/\evil.com" are addresses of other sites, so they become "/".
 * @param {string | null | undefined} next
 * @returns {string}
 */
export const safeNext = (next) => (next && /^\/(?!\/)[\x21-\x7e]{0,600}$/.test(next) && !next.includes('\\') ? next : '/');

/**
 * The person in a login.flisk.si token when it is genuine, made for this site and not expired; otherwise null.
 * @param {string | null} token
 * @param {string | undefined} publicKey
 * @param {string} audience
 * @returns {Promise<Person | null>}
 */
export async function verifyLoginToken(token, publicKey, audience, now = Date.now()) {
  if (!token || !publicKey) return null;
  try {
    const parts = token.split('.');
    const [payload, sig] = parts;
    if (parts.length !== 2 || !payload || !sig) return null;
    const key = await crypto.subtle.importKey('raw', bytes(publicKey), 'Ed25519', false, ['verify']);
    if (!(await crypto.subtle.verify('Ed25519', key, bytes(sig), enc.encode(payload)))) return null;
    const p = parse(payload);
    return p.aud === audience && p.exp * 1000 > now && isPerson(p) ? { login: p.login, id: p.id, ...(typeof p.created_at === 'string' && { createdAt: p.created_at }), ...(Number.isSafeInteger(p.auth_time) && { authTime: p.auth_time }) } : null;
  } catch {
    return null;
  }
}

/**
 * @param {{ slug: string, days?: number, donePath?: string, oidc?: boolean, anyAccount?: boolean }} site  slug: names the cookies, so keep it.
 */
export function fliskSession({ slug, days = 30, donePath = '/auth/done', oidc = false, anyAccount = false }) {
  const seconds = days * 24 * 3600;
  /** @param {SessionEnv} env */
  const secure = (env) => env.PUBLIC_ORIGIN.startsWith('https:');
  // __Host-: the browser keeps the cookie to this exact host, so another flisk.si page cannot read or plant it. It needs https.
  /** @param {SessionEnv} env */
  const names = (env) => ({ session: `${secure(env) ? '__Host-' : ''}flisk_${slug}`, state: `${secure(env) ? '__Host-' : ''}flisk_${slug}_state` });
  /** @param {SessionEnv} env @param {string} name @param {string} value @param {number} age */
  const cookie = (env, name, value, age) => `${name}=${value}; Path=/; HttpOnly; ${secure(env) ? 'Secure; ' : ''}SameSite=Lax; Max-Age=${age}`;
  /** @param {Request} request @param {string} name */
  const cookieOf = (request, name) => (request.headers.get('cookie') || '').split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1) || '';
  /** @param {string} location @param {string[]} cookies */
  const redirect = (location, cookies) => {
    const headers = new Headers({ location, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' });
    for (const c of cookies) headers.append('set-cookie', c);
    return new Response(null, { status: 302, headers });
  };

  /** A JWT (HS256) for this site only, in its cookie. @param {SessionEnv} env @param {Record<string, unknown>} claims @param {number} age */
  const sign = async (env, claims, age) => {
    if (!env.SESSION_SECRET) throw new Error('SESSION_SECRET is not set');
    const body = `${b64u(enc.encode('{"alg":"HS256","typ":"JWT"}'))}.${b64u(enc.encode(JSON.stringify(claims)))}`;
    return cookie(env, names(env).session, `${body}.${b64u(await crypto.subtle.sign('HMAC', await macKey(env.SESSION_SECRET), enc.encode(body)))}`, age);
  };
  /** What our own cookie says, or null. @param {Request} request @param {SessionEnv} env */
  const claimsOf = async (request, env, now = Date.now()) => {
    const parts = cookieOf(request, names(env).session).split('.');
    const [head, claims, sig] = parts;
    if (!env.SESSION_SECRET || parts.length !== 3 || !head || !claims || !sig) return null;
    try {
      if (parse(head).alg !== 'HS256') return null;
      if (!(await crypto.subtle.verify('HMAC', await macKey(env.SESSION_SECRET), bytes(sig), enc.encode(`${head}.${claims}`)))) return null;
      const p = parse(claims);
      return p.aud === env.PUBLIC_ORIGIN && p.exp * 1000 > now && (oidc ? isUser(p, anyAccount) && typeof p.at === 'string' && Number.isSafeInteger(p.asked) : isPerson(p)) ? p : null;
    } catch {
      return null;
    }
  };
  /** @param {any} p */
  const userOf = (p) => (oidc ? { login: p.login ?? null, id: p.id ?? null, user: p.sub, name: p.name, kind: p.kind, since: p.auth_time * 1000 } : { login: p.login, id: p.id, since: p.auth_time * 1000 });

  /** @param {URLSearchParams} query @param {SessionEnv} env @param {string} next */
  const startOidc = async (query, env, next) => {
    const [state, verifier, nonce] = [random(), random(), random()];
    const to = new URL('/authorize', loginOrigin(env));
    to.search = new URLSearchParams({ response_type: 'code', client_id: env.PUBLIC_ORIGIN, redirect_uri: env.PUBLIC_ORIGIN + donePath, scope: 'openid', state, nonce, code_challenge: b64u(await crypto.subtle.digest('SHA-256', enc.encode(verifier))), code_challenge_method: 'S256' }).toString();
    ask(to, query);
    return redirect(to.href, [cookie(env, names(env).state, `${state}.${verifier}.${nonce}.${next}`, STATE_SECONDS)]);
  };
  /** ?switch=1, ?again=1 and ?as= for login. @param {URL} to @param {URLSearchParams} query */
  const ask = (to, query) => {
    if (query.get('again') === '1') to.searchParams.set('prompt', 'login');
    else if (query.get('switch') === '1') to.searchParams.set('prompt', 'select_account');
    const as = query.get('as') || '';
    if (NAME.test(as)) to.searchParams.set('login_hint', as);
  };
  /** @param {Request} request @param {SessionEnv} env @returns {Promise<{ user: any, next: string }>} */
  const doneOidc = async (request, env, now = Date.now()) => {
    const query = new URL(request.url).searchParams;
    const [state, verifier, nonce, ...rest] = cookieOf(request, names(env).state).split('.');
    const code = query.get('code');
    if (!state || !verifier || !nonce || state !== query.get('state') || query.get('iss') !== loginOrigin(env)) return { user: null, next: '/' };
    let next = '/';
    try { next = safeNext(decodeURIComponent(rest.join('.'))); } catch { /* a broken cookie goes to the start page */ }
    if (!code) return { user: null, next };
    const res = await askLogin(env, '/token', { grant_type: 'authorization_code', code, code_verifier: verifier, redirect_uri: env.PUBLIC_ORIGIN + donePath });
    const got = res?.ok ? await res.json().catch(() => null) : null;
    const p = got && (await verifyIdToken(got.id_token, env, nonce, now));
    const user = p && { sub: p.sub, name: p.name, kind: p.kind, login: p.github_login ?? null, id: p.github_id ?? null };
    if (!user || !isUser(user, anyAccount) || typeof got.access_token !== 'string') return { user: null, next };
    // The new sign-in takes the place of the one in this browser, so a copy of the old cookie opens nothing.
    const old = await claimsOf(request, env, now);
    if (old) await askLogin(env, '/revoke', { token: old.at });
    return { user: { login: user.login, id: user.id, user: user.sub, name: user.name, kind: user.kind, authTime: p.auth_time, token: got.access_token, ...(typeof p.github_created_at === 'string' && { createdAt: p.github_created_at }) }, next };
  };

  const auth = {
    /** Has this copy of the site what a sign-in needs? @param {SessionEnv} env */
    ready: (env) => !!(env.SESSION_SECRET && env.LOGIN_PUBLIC_KEY),

    /**
     * To login.flisk.si and back to donePath. ?next= is where the person goes after; ?switch=1 opens the account picker,
     * ?again=1 goes to GitHub again and never to login's list (for what asks isFresh), and ?as=<GitHub name> suggests that account in both.
     * The session they have now stays until the new sign-in is complete. With oidc the answer is a promise: return it, or await it.
     * @param {Request} request @param {SessionEnv} env @param {{ next?: string }} [options] @returns {any}
     */
    start(request, env, options = {}) {
      const query = new URL(request.url).searchParams;
      const next = encodeURIComponent(safeNext(options.next ?? query.get('next')));
      if (oidc) return startOidc(query, env, next);
      const state = crypto.randomUUID();
      const to = new URL('/start', loginOrigin(env));
      to.searchParams.set('return', `${env.PUBLIC_ORIGIN}${donePath}?s=${state}`);
      ask(to, query);
      return redirect(to.href, [cookie(env, names(env).state, `${state}.${next}`, STATE_SECONDS)]);
    },

    /**
     * Who came back from login. user is null when this browser did not start the sign-in, or the token is not good.
     * @param {Request} request @param {SessionEnv} env
     * @returns {Promise<{ user: any, next: string }>}  user: Person, and with oidc also user, name, kind and the token for finish()
     */
    async done(request, env, now = Date.now()) {
      if (oidc) return doneOidc(request, env, now);
      const query = new URL(request.url).searchParams;
      const raw = cookieOf(request, names(env).state);
      const at = raw.indexOf('.');
      if (at < 1 || raw.slice(0, at) !== query.get('s')) return { user: null, next: '/' };
      let next = '/';
      try { next = safeNext(decodeURIComponent(raw.slice(at + 1))); } catch { /* a broken cookie goes to the start page */ }
      return { user: await verifyLoginToken(query.get('flisk_token'), env.LOGIN_PUBLIC_KEY, env.PUBLIC_ORIGIN, now), next };
    },

    /** Signs the person in and sends them on. @param {SessionEnv} env @param {Person} user @param {string} next */
    async finish(env, user, next, now = Date.now()) {
      return redirect(safeNext(next), [auth.clearState(env), await auth.cookie(env, user, now)]);
    },

    /** A sign-in that did not work. @param {SessionEnv} env @param {string} [to] */
    failed: (env, to = '/') => redirect(safeNext(to), [auth.clearState(env)]),

    /** The set-cookie line that forgets a started sign-in. @param {SessionEnv} env */
    clearState: (env) => cookie(env, names(env).state, '', 0),

    /** The set-cookie line that signs this person in. @param {SessionEnv} env @param {any} user  what done() gave */
    async cookie(env, { login, id, authTime, user, name, kind, token }, now = Date.now()) {
      const iat = Math.floor(now / 1000);
      // A pick from login's list is not a new sign-in, so it must not count as fresh (flisk-sh/connectors ADR 0139).
      const claims = { aud: env.PUBLIC_ORIGIN, login, id, auth_time: Math.min(authTime ?? iat, iat), iat, exp: iat + seconds };
      if (!oidc) {
        if (!isPerson({ login, id })) throw new Error('not a person');
        return sign(env, claims, seconds);
      }
      const all = { ...claims, sub: user, name, kind, at: token, asked: iat };
      if (!isUser(all, anyAccount) || typeof token !== 'string') throw new Error('not a user');
      return sign(env, all, seconds);
    },

    /** The signed-in person, or null. With oidc use check() instead. @param {Request} request @param {SessionEnv} env @returns {Promise<any>} */
    async read(request, env, now = Date.now()) {
      const p = await claimsOf(request, env, now);
      return p && userOf(p);
    },

    /**
     * The signed-in person, and is their session still open at login? It asks login when the last answer is 15 minutes old, and always
     * for something sensitive. While login does not answer, pages go on for an hour and nothing sensitive does. Only with oidc.
     * @param {Request} request @param {SessionEnv} env @param {{ sensitive?: boolean }} [options]
     * @returns {Promise<{ user: FliskUser | null, cookies: string[], down?: boolean }>}
     */
    async check(request, env, { sensitive = false } = {}, now = Date.now()) {
      if (!oidc) throw new Error('check() needs oidc: true');
      const p = /** @type {any} */ (await claimsOf(request, env, now));
      if (!p) return { user: null, cookies: [] };
      const iat = Math.floor(now / 1000);
      if (!sensitive && iat - p.asked < CHECK_SECONDS) return { user: /** @type {any} */ (userOf(p)), cookies: [] };
      const res = await askLogin(env, '/introspect', { token: p.at });
      const said = res?.ok ? await res.json().catch(() => null) : null;
      if (typeof said?.active !== 'boolean') return !sensitive && iat - p.asked < DOWN_SECONDS ? { user: /** @type {any} */ (userOf(p)), cookies: [] } : { user: null, cookies: [], down: true };
      if (!said.active || said.sub !== p.sub) return { user: null, cookies: [auth.signOut(env)] };
      return { user: /** @type {any} */ (userOf(p)), cookies: [await sign(env, { ...p, asked: iat }, p.exp - iat)] };
    },

    /** Signs out of this site, at login too. The set-cookie line. Only with oidc. @param {Request} request @param {SessionEnv} env */
    async end(request, env) {
      const p = /** @type {any} */ (await claimsOf(request, env));
      if (oidc && p) await askLogin(env, '/revoke', { token: p.at });
      return auth.signOut(env);
    },

    /** Did the person sign in a short time ago? For what cannot be undone. @param {User} user @param {number} [within] seconds */
    isFresh: (user, within = 3600, now = Date.now()) => now - user.since < within * 1000,

    /** The set-cookie line that signs out of this site. @param {SessionEnv} env */
    signOut: (env) => cookie(env, names(env).session, '', 0),

    /**
     * Was this request sent by a page of this site? Ask before every change: pages that visitors publish on pages.flisk.si
     * count as the same site for a browser, so SameSite alone does not stop them.
     * @param {Request} request @param {SessionEnv} env
     */
    fromOurPages(request, env) {
      const origin = request.headers.get('origin');
      if (origin) return origin === env.PUBLIC_ORIGIN;
      return (request.headers.get('referer') || '').startsWith(`${env.PUBLIC_ORIGIN}/`);
    },
  };
  return auth;
}
