const { db, res } = require('./_lib');
exports.handler = async e => {
  const id = String((e.queryStringParameters || {}).id || '').toLowerCase().replace(/[^a-z0-9_-]/g, '');
  const { data: c } = await db.from('cards').select('data,active,scans').eq('id', id).maybeSingle();
  if (!c || !c.active) return res(404, { error: 'This card is not active.' });
  await db.from('cards').update({ scans: c.scans + 1 }).eq('id', id);
  return res(200, { id, ...c.data });
};
