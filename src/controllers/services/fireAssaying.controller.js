import { tenantCol, nextId, docsToRows, getTenantId } from '../../db.js';

export const getFireAssays = async (req, res, next) => {
  try {
    const { search = '', result: filterResult = 'All', page = 1, limit = 50 } = req.query;
    const snap = await tenantCol('fire_assays').orderBy('created_at', 'desc').get();
    let rows = docsToRows(snap);

    if (filterResult !== 'All') rows = rows.filter(r => r.result === filterResult);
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

export const getFireStats = async (_req, res, next) => {
  try {
    const snap = await tenantCol('fire_assays').get();
    const rows = docsToRows(snap);
    const today = new Date().toISOString().split('T')[0];
    const todayRows = rows.filter(r => String(r.assay_date || r.created_at || '').slice(0, 10) === today);
    const purities = rows.map(r => Number(r.final_purity)).filter(n => !Number.isNaN(n) && n > 0);
    const avg_purity = purities.length ? (purities.reduce((a, b) => a + b, 0) / purities.length).toFixed(2) : '0.00';

    res.json({
      today_assays: todayRows.length,
      pass_count: rows.filter(r => r.result === 'Pass').length,
      fail_count: rows.filter(r => r.result === 'Fail').length,
      total: rows.length,
      avg_purity,
      today_revenue: todayRows.reduce((s, r) => s + (Number(r.charges) || 0), 0),
    });
  } catch (err) { next(err); }
};

export const getFireById = async (req, res, next) => {
  try {
    const snap = await tenantCol('fire_assays').doc(String(req.params.id)).get();
    if (!snap.exists) return res.status(404).json({ error: 'Assay not found' });
    res.json({ id: snap.data().id ?? snap.id, ...snap.data() });
  } catch (err) { next(err); }
};

export const createFireAssay = async (req, res, next) => {
  try {
    const {
      assay_date, batch_no, jeweller_name, jeweller_id, phone, address, gst_number,
      article_type, pieces, sample_weight, declared_purity,
      silver_added, lead_foil_weight, cupel_weight, cornet_weight,
      final_purity, result, operator, charges, payment_mode, remarks, status, priority, metal
    } = req.body;

    if (!jeweller_name || !article_type) {
      return res.status(400).json({ error: 'jeweller_name and article_type are required' });
    }

    const id = await nextId('fire_assays');
    const now = new Date().toISOString();
    const docData = {
      id,
      tenant_id: getTenantId(),
      assay_date: assay_date || now.split('T')[0],
      batch_no: batch_no || 'FA-AUTO',
      jeweller_name,
      jeweller_id: jeweller_id || null,
      phone: phone || null,
      address: address || null,
      gst_number: gst_number || null,
      article_type,
      pieces: pieces || 1,
      sample_weight: sample_weight || null,
      declared_purity: declared_purity || null,
      silver_added: silver_added || null,
      lead_foil_weight: lead_foil_weight || null,
      cupel_weight: cupel_weight || null,
      cornet_weight: cornet_weight || null,
      final_purity: final_purity || null,
      result: result || 'Pass',
      operator: operator || null,
      charges: charges || 0,
      payment_mode: payment_mode || 'Cash',
      remarks: remarks || null,
      status: status || 'Pending',
      priority: priority || null,
      metal: metal || 'Gold',
      created_at: now,
      updated_at: now,
    };

    await tenantCol('fire_assays').doc(String(id)).set(docData);
    res.status(201).json(docData);
  } catch (err) { next(err); }
};

export const updateFireAssay = async (req, res, next) => {
  try {
    const {
      assay_date, batch_no, jeweller_name, jeweller_id, phone, address, gst_number,
      article_type, pieces, sample_weight, declared_purity,
      silver_added, lead_foil_weight, cupel_weight, cornet_weight,
      final_purity, result, operator, charges, payment_mode, remarks, status, priority, metal
    } = req.body;

    const ref = tenantCol('fire_assays').doc(String(req.params.id));
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: 'Assay not found' });

    const updates = {
      assay_date, batch_no, jeweller_name, jeweller_id: jeweller_id || null, phone: phone || null,
      address: address || null, gst_number: gst_number || null, article_type, pieces: pieces || 1,
      sample_weight: sample_weight || null, declared_purity: declared_purity || null,
      silver_added: silver_added || null, lead_foil_weight: lead_foil_weight || null,
      cupel_weight: cupel_weight || null, cornet_weight: cornet_weight || null,
      final_purity: final_purity || null, result: result || 'Pass', operator: operator || null,
      charges: charges || 0, payment_mode: payment_mode || 'Cash', remarks: remarks || null,
      status: status || 'Pending', priority: priority || null, metal: metal || 'Gold',
      updated_at: new Date().toISOString(),
    };
    await ref.update(updates);
    res.json({ ...snap.data(), ...updates });
  } catch (err) { next(err); }
};

export const deleteFireAssay = async (req, res, next) => {
  try {
    const ref = tenantCol('fire_assays').doc(String(req.params.id));
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: 'Assay not found' });
    await ref.delete();
    res.json({ success: true });
  } catch (err) { next(err); }
};
