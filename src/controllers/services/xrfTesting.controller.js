import { tenantCol, nextId, docsToRows, getTenantId } from '../../db.js';

export const getXrfTests = async (req, res, next) => {
  try {
    const { search = '', result: filterResult = 'All', date_from, date_to, page = 1, limit = 50 } = req.query;
    const snap = await tenantCol('xrf_tests').orderBy('created_at', 'desc').get();
    let rows = docsToRows(snap);

    if (filterResult !== 'All') rows = rows.filter(r => r.result === filterResult);
    if (date_from) rows = rows.filter(r => String(r.test_date || '').slice(0, 10) >= date_from);
    if (date_to) rows = rows.filter(r => String(r.test_date || '').slice(0, 10) <= date_to);
    if (search) {
      const sq = String(search).toLowerCase();
      rows = rows.filter(r =>
        (r.jeweller_name || '').toLowerCase().includes(sq) ||
        (r.sample_id || '').toLowerCase().includes(sq) ||
        String(r.id).toLowerCase().includes(sq)
      );
    }

    const total = rows.length;
    const p = parseInt(page, 10) || 1;
    const lim = parseInt(limit, 10) || 50;
    res.json({ data: rows.slice((p - 1) * lim, p * lim), total });
  } catch (err) { next(err); }
};

export const getXrfStats = async (_req, res, next) => {
  try {
    const snap = await tenantCol('xrf_tests').get();
    const rows = docsToRows(snap);
    const today = new Date().toISOString().split('T')[0];
    const todayRows = rows.filter(r => String(r.test_date || r.created_at || '').slice(0, 10) === today);
    const purities = rows.map(r => Number(r.tested_purity)).filter(n => !Number.isNaN(n) && n > 0);
    const avg_purity = purities.length ? (purities.reduce((a, b) => a + b, 0) / purities.length).toFixed(2) : '0.00';

    res.json({
      today_tests: todayRows.length,
      pass_count: rows.filter(r => r.result === 'Pass').length,
      fail_count: rows.filter(r => r.result === 'Fail').length,
      total: rows.length,
      avg_purity,
      today_revenue: todayRows.reduce((s, r) => s + (Number(r.charges) || 0), 0),
    });
  } catch (err) { next(err); }
};

export const getXrfById = async (req, res, next) => {
  try {
    const snap = await tenantCol('xrf_tests').doc(String(req.params.id)).get();
    if (!snap.exists) return res.status(404).json({ error: 'Test not found' });
    res.json({ id: snap.data().id ?? snap.id, ...snap.data() });
  } catch (err) { next(err); }
};

export const createXrfTest = async (req, res, next) => {
  try {
    const {
      test_date, sample_id, jeweller_name, jeweller_id, phone, bis_license, address,
      article_type, huid, pieces, weight, declared_purity, machine,
      gold_pct, silver_pct, copper_pct, zinc_pct, other_pct,
      tested_purity, result, operator, charges, payment_mode, remarks, priority
    } = req.body;

    if (!jeweller_name || !article_type) {
      return res.status(400).json({ error: 'jeweller_name and article_type are required' });
    }

    const id = await nextId('xrf_tests');
    const now = new Date().toISOString();
    const docData = {
      id,
      tenant_id: getTenantId(),
      test_date: test_date || now.split('T')[0],
      sample_id: sample_id || null,
      jeweller_name,
      jeweller_id: jeweller_id || null,
      phone: phone || null,
      bis_license: bis_license || null,
      address: address || null,
      article_type,
      huid: huid || null,
      pieces: pieces || 1,
      weight: weight || null,
      declared_purity: declared_purity || null,
      machine: machine || 'XRF Analyzer',
      gold_pct: gold_pct || 0,
      silver_pct: silver_pct || 0,
      copper_pct: copper_pct || 0,
      zinc_pct: zinc_pct || 0,
      other_pct: other_pct || 0,
      tested_purity: tested_purity || null,
      result: result || 'Pass',
      operator: operator || null,
      charges: charges || 0,
      payment_mode: payment_mode || 'Cash',
      remarks: remarks || null,
      priority: priority || null,
      created_at: now,
      updated_at: now,
    };

    await tenantCol('xrf_tests').doc(String(id)).set(docData);
    res.status(201).json(docData);
  } catch (err) { next(err); }
};

export const updateXrfTest = async (req, res, next) => {
  try {
    const {
      test_date, sample_id, jeweller_name, jeweller_id, phone, bis_license, address,
      article_type, huid, pieces, weight, declared_purity, machine,
      gold_pct, silver_pct, copper_pct, zinc_pct, other_pct,
      tested_purity, result, operator, charges, payment_mode, remarks, priority
    } = req.body;

    const ref = tenantCol('xrf_tests').doc(String(req.params.id));
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: 'Test not found' });

    const updates = {
      test_date, sample_id, jeweller_name, jeweller_id: jeweller_id || null, phone, bis_license, address,
      article_type, huid, pieces, weight, declared_purity, machine,
      gold_pct, silver_pct, copper_pct, zinc_pct, other_pct,
      tested_purity, result, operator, charges, payment_mode, remarks, priority: priority || null,
      updated_at: new Date().toISOString(),
    };
    await ref.update(updates);
    res.json({ ...snap.data(), ...updates });
  } catch (err) { next(err); }
};

export const deleteXrfTest = async (req, res, next) => {
  try {
    const ref = tenantCol('xrf_tests').doc(String(req.params.id));
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: 'Test not found' });
    await ref.delete();
    res.json({ success: true });
  } catch (err) { next(err); }
};
