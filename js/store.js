// Couche de données. Deux modes :
// - "local" : tout est stocké sur l'appareil (localStorage). Marche sans serveur, idéal pour tester.
// - "supabase" : comptes et séances en ligne, partagés entre appareils. Activé quand js/config.js
//   contient une URL et une clé Supabase (voir README.md).
import { CONFIG } from './config.js';

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// ---------- Mode local ----------
const LS = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set: (k, v) => localStorage.setItem(k, JSON.stringify(v)),
};

const localStore = {
  mode: 'local',
  async init() {},
  async currentUser() {
    const id = LS.get('cx.session', null);
    if (!id) return null;
    const u = LS.get('cx.users', []).find((x) => x.id === id);
    return u ? strip(u) : null;
  },
  async register({ name, email, password }) {
    email = email.trim().toLowerCase();
    const users = LS.get('cx.users', []);
    if (users.some((u) => u.email === email)) throw new Error('Un compte existe déjà avec cet email.');
    const salt = uid();
    const user = { id: uid(), name: name.trim(), email, salt, hash: await sha256(salt + password), profile: null, createdAt: new Date().toISOString() };
    users.push(user);
    LS.set('cx.users', users);
    LS.set('cx.session', user.id);
    return strip(user);
  },
  async login({ email, password }) {
    email = email.trim().toLowerCase();
    const u = LS.get('cx.users', []).find((x) => x.email === email);
    if (!u || (await sha256(u.salt + password)) !== u.hash) throw new Error('Email ou mot de passe incorrect.');
    LS.set('cx.session', u.id);
    return strip(u);
  },
  async logout() { localStorage.removeItem('cx.session'); },
  async saveProfile(userId, profile) {
    const users = LS.get('cx.users', []);
    const u = users.find((x) => x.id === userId);
    u.profile = profile;
    LS.set('cx.users', users);
    return strip(u);
  },
  async listWorkouts(userId) {
    return LS.get('cx.workouts', []).filter((w) => w.userId === userId).sort((a, b) => b.date.localeCompare(a.date));
  },
  async saveWorkout(userId, w) {
    const all = LS.get('cx.workouts', []);
    const rec = { ...w, id: w.id || uid(), userId };
    const i = all.findIndex((x) => x.id === rec.id);
    if (i >= 0) all[i] = rec; else all.push(rec);
    LS.set('cx.workouts', all);
    return rec;
  },
  async deleteWorkout(userId, id) {
    LS.set('cx.workouts', LS.get('cx.workouts', []).filter((w) => !(w.id === id && w.userId === userId)));
  },
};

function strip(u) { const { salt, hash, ...rest } = u; return rest; }

// ---------- Mode Supabase ----------
function supabaseStore() {
  let sb;
  const fromRow = (r) => ({ id: r.id, userId: r.user_id, date: r.date, duration: r.duration_min, note: r.note, exercises: r.exercises });
  const userFrom = async (authUser) => {
    if (!authUser) return null;
    const { data } = await sb.from('profiles').select('*').eq('id', authUser.id).maybeSingle();
    return { id: authUser.id, email: authUser.email, name: data?.name || authUser.user_metadata?.name || '', profile: data?.profile || null };
  };
  return {
    mode: 'supabase',
    async init() {
      const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2');
      sb = createClient(CONFIG.supabaseUrl, CONFIG.supabaseAnonKey);
    },
    async currentUser() {
      const { data } = await sb.auth.getUser();
      return userFrom(data.user);
    },
    async register({ name, email, password }) {
      const { data, error } = await sb.auth.signUp({ email, password, options: { data: { name }, emailRedirectTo: location.origin + location.pathname } });
      if (error) throw new Error(/registered|exists/i.test(error.message) ? 'Un compte existe déjà avec cet email.' : error.message);
      if (!data.session) throw new Error('Compte créé ! Clique sur le lien reçu par email, puis connecte-toi.');
      await sb.from('profiles').upsert({ id: data.user.id, name, profile: null });
      return userFrom(data.user);
    },
    async login({ email, password }) {
      const { data, error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw new Error(/confirm/i.test(error.message) ? "Confirme d'abord ton email (regarde tes spams)." : 'Email ou mot de passe incorrect.');
      return userFrom(data.user);
    },
    async logout() { await sb.auth.signOut(); },
    async saveProfile(userId, profile) {
      const { data: { user } } = await sb.auth.getUser();
      if (!user) throw new Error('Session expirée, reconnecte-toi.');
      const { error } = await sb.from('profiles').upsert({ id: userId, name: user.user_metadata?.name || '', profile });
      if (error) throw new Error(/relation|does not exist|schema cache/i.test(error.message) ? "La base n'est pas prête : exécute schema.sql dans Supabase." : error.message);
      return userFrom(user);
    },
    async listWorkouts(userId) {
      const { data, error } = await sb.from('workouts').select('*').eq('user_id', userId).order('date', { ascending: false });
      if (error) throw new Error(error.message);
      return data.map(fromRow);
    },
    async saveWorkout(userId, w) {
      const row = { user_id: userId, date: w.date, duration_min: w.duration || null, note: w.note || '', exercises: w.exercises };
      if (w.id) row.id = w.id;
      const { data, error } = await sb.from('workouts').upsert(row).select().single();
      if (error) throw new Error(error.message);
      return fromRow(data);
    },
    async deleteWorkout(userId, id) {
      const { error } = await sb.from('workouts').delete().eq('id', id).eq('user_id', userId);
      if (error) throw new Error(error.message);
    },
  };
}

export const store = CONFIG.supabaseUrl && CONFIG.supabaseAnonKey ? supabaseStore() : localStore;
