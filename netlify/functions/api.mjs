import lib from './_lib.js';

const { db, sign, verify, hash, check, enc, dec, same, genpw } = lib;
const res = (status, body) => Response.json(body, { status });
const ALLOWED = ['type','setup','name','tagline','hours','google','maps','phone','wa','email','upi','ig','fb','yt','web','zm','sw','li','items','color','theme','on','logo','cover'];
const clean = d => {
  const o = {};
  for (const k of ALLOWED) {
    if (!(k in d)) continue; let v = d[k];
    if (k === 'items') v = (Array.isArray(v) ? v : []).slice(0, 300).map(x => ({ n: String((x && x.n) || '').slice(0, 80), p: Math.max(0, Math.min(1e6, +(x && x.p) || 0)) }));
    else if (k === 'on') v = Object.fromEntries(['review','items','notes','game','pay'].map(a => [a, v && v[a] ? 1 : 0]));
    else if (k === 'setup') v = !!v;
    else if (k === 'logo') v = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]{0,90000}$/.test(v || '') ? v : '';
    else if (k === 'cover') v = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]{0,50000}$/.test(v || '') ? v : '';
    else v = String(v == null ? '' : v).slice(0, k === 'type' || k === 'theme' || k === 'color' ? 20 : 300);
    o[k] = v;
  }
  return o;
};
const IST = d => new Date(d).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
const pages = async mk => { let out = []; for (let i = 0; i < 10; i++) { const { data, error } = await mk().range(i * 1000, i * 1000 + 999); if (error) throw new Error(error.message); out = out.concat(data || []); if (!data || data.length < 1000) break; } return out; };
const can = async (p, id) => {
  if (p.role === 'admin') return true;
  if (p.role === 'shop') return p.id === id;
  const { data } = await db.from('cards').select('retailer_id').eq('id', id).maybeSingle();
  return !!data && data.retailer_id === p.id;
};
async function load(role, id) {
  const cards = await pages(() => { let q = db.from('cards').select('id,retailer_id,data,scans,reviews,active,pw_enc').eq('active', true).order('id'); if (role === 'shop') q = q.eq('id', id); if (role === 'ret') q = q.eq('retailer_id', id); return q; });
  const ids = cards.map(c => c.id);
  const ocs = {};
  const ords = await pages(() => { let q = db.from('orders').select('card_id').order('id'); if (role !== 'admin') q = q.in('card_id', ids.length ? ids : ['-']); return q; });
  ords.forEach(o => { ocs[o.card_id] = (ocs[o.card_id] || 0) + 1; });
  let rs = [];
  if (role === 'admin') { const x = await db.from('retailers').select('id,name,pw_enc').order('created_at'); if (x.error) throw new Error(x.error.message); rs = x.data || []; }
  if (role === 'ret') rs = (await db.from('retailers').select('id,name,pw_enc').eq('id', id)).data || [];
  const out = {};
  cards.forEach(c => { out[c.id] = { id: c.id, rid: c.retailer_id, ...c.data, scans: c.scans, reviews: c.reviews, active: c.active, oc: ocs[c.id] || 0, pw: role === 'shop' ? '' : dec(c.pw_enc) }; });
  return { cards: out, ret: rs.map(r => ({ id: r.id, name: r.name, pw: dec(r.pw_enc), c: cards.filter(c => c.retailer_id === r.id).map(c => c.id) })) };
}
export default async req => {
  if (req.method === 'GET') {
    const env = {};
    for (const k of ['ADMIN_PASSWORD', 'JWT_SECRET', 'SUPABASE_URL', 'SUPABASE_SERVICE_KEY', 'GEMINI_API_KEY']) env[k] = process.env[k] ? 'set' : 'MISSING';
    const u = String(process.env.SUPABASE_URL || '');
    env.SUPABASE_URL_format = /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(u) ? 'ok' : 'CHECK: should look like https://projectid.supabase.co (no space, no / at the end)';
    const probe = async (t, c) => { try { const { error } = await db.from(t).select(c).limit(1); return error ? 'PROBLEM: ' + error.message : 'ok'; } catch (e) { return 'PROBLEM: ' + (e && e.message || e); } };
    return res(200, { env, cards_table: await probe('cards', 'id'), retailers_table: await probe('retailers', 'id'), orders_table: await probe('orders', 'id'), password_columns: await probe('cards', 'pw_enc') });
  }
  let b;
  try {
    b = JSON.parse((await req.text()) || '{}');
  } catch {
    return res(400, { error: 'Invalid request body.' });
  }
  if (!b || typeof b !== 'object' || Array.isArray(b)) return res(400, { error: 'Invalid request body.' });
  const a = b.action;
  const id = String(b.id || '').toLowerCase().replace(/[^a-z0-9_-]/g, '');
  try {
    if (a === 'order') {
      const { data: c } = await db.from('cards').select('data,active').eq('id', id).maybeSingle();
      if (!c || !c.active || c.data.type !== 'restaurant') return res(400, { error: 'Ordering is not available here.' });
      const items = []; let total = 0;
      for (const x of (b.items || []).slice(0, 50)) { const it = (c.data.items || [])[x.i]; const q = Math.min(50, Math.max(0, parseInt(x.q) || 0)); if (it && q) { items.push({ n: it.n, p: it.p, q }); total += it.p * q; } }
      const who = String(b.who || '').slice(0, 60);
      if (!items.length) return res(400, { error: 'Pick at least one item.' });
      if (!who) return res(400, { error: 'Enter your table number.' });
      const { count } = await db.from('orders').select('id', { count: 'exact', head: true }).eq('card_id', id);
      const no = (count || 0) + 1;
      await db.from('orders').insert({ card_id: id, no, who, items, total });
      return res(200, { ok: true, no, total, lines: items.map(i => i.q + ' x ' + i.n) });
    }
    if (a === 'event') {
      const { data: c } = await db.from('cards').select('reviews').eq('id', id).maybeSingle();
      if (c) await db.from('cards').update({ reviews: c.reviews + 1 }).eq('id', id);
      return res(200, { ok: true });
    }
    if (a === 'note') {
      const { data: c } = await db.from('cards').select('data').eq('id', id).maybeSingle();
      const to = c && c.data.email; const msg = String(b.message || '').slice(0, 1000);
      if (!msg) return res(400, { error: 'Write a message first.' });
      if (!to) return res(400, { error: 'The owner has not added an email yet.' });
      const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + process.env.RESEND_API_KEY }, body: JSON.stringify({ from: process.env.MAIL_FROM, to, subject: 'New note for ' + (c.data.name || 'your shop'), text: 'From: ' + String(b.name || 'Customer').slice(0, 80) + '\n\n' + msg }) });
      return r.ok ? res(200, { ok: true }) : res(502, { error: 'Could not send the note.' });
    }
    if (a === 'review') {
      const { data: c } = await db.from('cards').select('data').eq('id', id).maybeSingle();
      if (!c) return res(404, { error: 'Card not found.' });
      const s = Math.min(5, Math.max(1, +b.stars || 5)), d = c.data, nm = d.name || 'this place';
      const prompt = `Write one natural Google review (2-3 sentences, max 55 words, English) for "${nm}"${d.type ? ' (' + d.type + ')' : ''}. Rating: ${s}/5. ${d.tagline ? 'About them: ' + d.tagline + '.' : ''} Sound like a real customer: no emojis, no hashtags, no quotes, vary the wording each time. Reply with the review text only.`;
      let t = '';
      if (process.env.GEMINI_API_KEY) {
        try {
          const m = process.env.GEMINI_MODEL || 'gemini-flash-latest';
          const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + m + ':generateContent', { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY }, body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { maxOutputTokens: 400 } }) });
          const j = await r.json();
          t = (j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts || []).map(x => x.text || '').join('').trim();
        } catch (err) { t = ''; }
      }
      if (!t) {
        const R = {
          5: ['Loved my visit to {n}. Great service, friendly staff and everything was just perfect. Will definitely come back.', 'Really happy with {n}. Quality is top class and the team treated us very well. Highly recommended.', 'Excellent experience at {n}. Everything was smooth, quick and worth the price. Five stars from me.', '{n} never disappoints. Warm welcome, great quality and a lovely atmosphere. Already planning my next visit.'],
          4: ['Good experience at {n}. Staff were helpful and the quality was nice. Just a little room to improve, but I would visit again.', 'Pretty happy with {n}. Good service and fair prices. Would recommend it to friends.', 'Nice place. {n} gave us a good experience overall, and I will be back soon.'],
          3: ['Decent experience at {n}. Some things were good, others could be better. An okay choice overall.', '{n} was fine, nothing special but not bad either. Service can be a little faster.'],
          2: ['Not the best visit at {n}. The service was slow and things need improvement. Hope they do better next time.', 'Below my expectations at {n}. There is potential, but the experience needs work.'],
          1: ['Disappointed with my visit to {n}. The experience did not meet expectations and needs a lot of improvement.', 'Sadly a poor experience at {n}. Hope the team takes feedback and improves.']
        }[s];
        t = R[Math.floor(Math.random() * R.length)].replace(/\{n\}/g, nm);
      }
      return res(200, { review: t });
    }
    if (a === 'login') {
      let i = String(b.loginId || '').trim().toUpperCase().replace(/\s+/g, ''); const pw = String(b.password || ''); let role = null, rid = null, first = false;
      if (/^NH-?\d+$/.test(i)) i = i.replace('-', ''); else if (/^\d{4,}$/.test(i)) i = 'NH' + i;
      const pws = [pw, pw.trim()], ok = s => pws.some(x => same(s, x)), okh = h => pws.some(x => check(x, h));
      if (i && pw.trim()) {
        if (i === 'ADMIN') { if (process.env.ADMIN_PASSWORD && ok(process.env.ADMIN_PASSWORD)) { role = 'admin'; rid = 'admin'; } }
        else {
          const { data: r, error: retailerError } = await db.from('retailers').select('id,pw_hash,pw_enc').eq('id', i).maybeSingle();
          if (retailerError) throw retailerError;
          if (r && ((r.pw_enc && ok(dec(r.pw_enc))) || (r.pw_hash && okh(r.pw_hash)))) { role = 'ret'; rid = r.id; }
          else {
            const { data: c, error: cardError } = await db.from('cards').select('id,pw_hash,pw_enc,active').eq('id', i.toLowerCase()).maybeSingle();
            if (cardError) throw cardError;
            if (c && c.active && (c.pw_enc ? ok(dec(c.pw_enc)) : c.pw_hash ? okh(c.pw_hash) : ok('1234'))) { role = 'shop'; rid = c.id; first = !c.pw_hash && !c.pw_enc; }
          }
        }
      }
      if (!role) { await new Promise(r => setTimeout(r, 1000)); return res(401, { error: 'Wrong Login ID or password. Shop owners: use the card ID (like NH10001).' }); }
      return res(200, { token: sign({ role, id: rid }), role, id: rid, first, ...(await load(role, rid)) });
    }
    const p = verify(b.token || '');
    if (!p) return res(401, { error: 'Session expired. Please log in again.' });
    if (a === 'save') {
      if (!(await can(p, id))) return res(403, { error: 'Not allowed.' });
      const { data: c } = await db.from('cards').select('data').eq('id', id).maybeSingle();
      await db.from('cards').update({ data: { ...(c ? c.data : {}), ...clean(b.data || {}) } }).eq('id', id);
      return res(200, { ok: true });
    }
    if (a === 'orders') {
      if (!(await can(p, id))) return res(403, { error: 'Not allowed.' });
      const { data } = await db.from('orders').select('no,who,items,total,status,created_at').eq('card_id', id).order('no', { ascending: false }).limit(100);
      return res(200, { orders: (data || []).reverse().map(o => ({ no: o.no, who: o.who, items: o.items, total: o.total, st: o.status, t: IST(o.created_at) })) });
    }
    if (a === 'orderdone') {
      if (!(await can(p, id))) return res(403, { error: 'Not allowed.' });
      await db.from('orders').update({ status: 'done' }).eq('card_id', id).eq('no', +b.no);
      return res(200, { ok: true });
    }
    if (a === 'password') {
      const pw = String(b.password || ''); if (pw.length < 8) return res(400, { error: 'Use at least 8 characters.' });
      if (p.role === 'shop') await db.from('cards').update({ pw_enc: enc(pw), pw_hash: null }).eq('id', p.id);
      else if (p.role === 'ret') await db.from('retailers').update({ pw_hash: hash(pw), pw_enc: enc(pw) }).eq('id', p.id);
      else return res(400, { error: 'Change ADMIN_PASSWORD in Netlify instead.' });
      return res(200, { ok: true });
    }
    if (a === 'setcardpw') {
      if (p.role === 'shop' || !(await can(p, id))) return res(403, { error: 'Not allowed.' });
      const pw = String(b.password || '').trim(); if (pw.length < 4) return res(400, { error: 'Use at least 4 characters.' });
      await db.from('cards').update({ pw_enc: enc(pw), pw_hash: null }).eq('id', id);
      return res(200, { ok: true });
    }
    if (p.role !== 'admin') return res(403, { error: 'Admin only.' });
    if (a === 'give') {
      const q = Math.min(500, Math.max(1, parseInt(b.qty) || 0)); const rid = String(b.retailerId || '');
      const { data: r, error: e1 } = await db.from('retailers').select('id').eq('id', rid).maybeSingle(); if (e1) return res(500, { error: 'Database error: ' + e1.message.slice(0, 160) }); if (!r) return res(400, { error: 'Retailer not found.' });
      const { data: start, error: e2 } = await db.rpc('take_cards', { n: q }); if (e2) return res(500, { error: 'Database error: ' + e2.message.slice(0, 160) });
      const pws = Array.from({ length: q }, () => genpw());
      const rows = pws.map((w, k) => ({ id: 'nh' + (Number(start) + k), retailer_id: rid, pw_enc: enc(w) }));
      const { error } = await db.from('cards').insert(rows); if (error) return res(500, { error: 'Could not create cards.' });
      return res(200, { ids: rows.map(x => x.id), pws });
    }
    if (a === 'removecard') {
      const { data: c } = await db.from('cards').select('id').eq('id', id).maybeSingle(); if (!c) return res(400, { error: 'Card not found.' });
      const { error } = await db.from('cards').update({ active: false }).eq('id', id); if (error) return res(500, { error: 'Could not remove the card.' });
      return res(200, { ok: true });
    }
    if (a === 'removecards') {
      const q = Math.min(500, Math.max(1, parseInt(b.qty) || 0)); const rid = String(b.retailerId || '');
      const { data: rows, error: e1 } = await db.from('cards').select('id,data').eq('retailer_id', rid).eq('active', true); if (e1) return res(500, { error: 'Database error: ' + e1.message.slice(0, 160) });
      const empty = (rows || []).filter(r => !(r.data && r.data.setup)).sort((x, y) => (+y.id.replace(/\D/g, '')) - (+x.id.replace(/\D/g, '')));
      if (!empty.length) return res(400, { error: 'No empty cards to remove. Remove live cards one by one with their Remove button.' });
      const ids = empty.slice(0, q).map(r => r.id);
      const { error } = await db.from('cards').update({ active: false }).in('id', ids); if (error) return res(500, { error: 'Could not remove the cards.' });
      return res(200, { ok: true, ids });
    }
    if (a === 'addRetailer') {
      const name = String(b.name || '').trim().slice(0, 60), pw = String(b.password || ''); if (!name || pw.length < 4) return res(400, { error: 'Enter a name and a password (4+ characters).' });
      let rid = 'R-' + (name.replace(/[^a-z0-9]/gi, '').toUpperCase().slice(0, 8) || 'RET');
      const { data: ex } = await db.from('retailers').select('id').eq('id', rid).maybeSingle(); if (ex) rid += Math.floor(10 + Math.random() * 89);
      const { error: ie } = await db.from('retailers').insert({ id: rid, name, pw_hash: hash(pw), pw_enc: enc(pw) }); if (ie) return res(500, { error: 'Database error: ' + ie.message.slice(0, 160) });
      return res(200, { id: rid });
    }
    if (a === 'resetpw') {
      if (b.kind === 'ret') { await db.from('retailers').update({ pw_hash: hash('1234'), pw_enc: enc('1234') }).eq('id', String(b.id)); return res(200, { ok: true, pw: '1234' }); }
      const np = genpw(); await db.from('cards').update({ pw_enc: enc(np), pw_hash: null }).eq('id', id);
      return res(200, { ok: true, pw: np });
    }
    return res(400, { error: 'Bad request.' });
  } catch (err) {
    if (a === 'login') return res(503, { error: 'Login is temporarily unavailable. Please try again later.' });
    return res(500, { error: 'Database error: ' + String((err && err.message) || err).slice(0, 160) });
  }
};
