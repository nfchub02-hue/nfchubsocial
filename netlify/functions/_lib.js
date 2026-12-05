const { createClient } = require('@supabase/supabase-js');
const crypto = require('crypto');
let db;
try { db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY); }
catch (e) { const m = 'Setup problem: ' + (e && e.message); db = new Proxy({}, { get() { throw new Error(m); } }); }
const res = (code, body) => ({ statusCode: code, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const mac = d => crypto.createHmac('sha256', process.env.JWT_SECRET).update(d).digest('base64url');
const sign = p => { const d = Buffer.from(JSON.stringify({ ...p, exp: Date.now() + 6048e5 })).toString('base64url'); return d + '.' + mac(d); };
const verify = t => { try { const [d, s] = String(t).split('.'); if (s !== mac(d)) return null; const p = JSON.parse(Buffer.from(d, 'base64url')); return p.exp > Date.now() ? p : null; } catch { return null; } };
const hash = pw => { const s = crypto.randomBytes(16).toString('hex'); return s + ':' + crypto.scryptSync(pw, s, 32).toString('hex'); };
const check = (pw, h) => { try { const [s, k] = h.split(':'); return crypto.timingSafeEqual(Buffer.from(k, 'hex'), crypto.scryptSync(pw, s, 32)); } catch { return false; } };
const K = () => crypto.createHash('sha256').update('pw|' + process.env.JWT_SECRET).digest();
const enc = t => { const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', K(), iv); const d = Buffer.concat([c.update(String(t), 'utf8'), c.final()]); return [iv, c.getAuthTag(), d].map(b => b.toString('base64url')).join('.'); };
const dec = s => { try { const [i, t, d] = String(s).split('.').map(x => Buffer.from(x, 'base64url')); const c = crypto.createDecipheriv('aes-256-gcm', K(), i); c.setAuthTag(t); return Buffer.concat([c.update(d), c.final()]).toString('utf8'); } catch { return ''; } };
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const genpw = () => String(crypto.randomInt(100000, 1000000));
module.exports = { db, res, sign, verify, hash, check, enc, dec, same, genpw };
