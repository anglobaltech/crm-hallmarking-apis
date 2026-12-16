import { tenantCol, nextId, docsToRows, getTenantId } from '../../db.js';

export const getSolderingJobs = async (req, res, next) => {
  try {
    const { search = '', status = 'All', page = 1, limit = 50 } = req.query;
    const snap = await tenantCol('soldering_jobs').orderBy('created_at', 'desc').get();
    let rows = docsToRows(snap);

    if (status !== 'All') rows = rows.filter(r => r.status === status);
    if (search) {
      const sq = String(search).toLowerCase();
      rows = rows.filter(r =>
        (r.jeweller_name || '').toLowerCase().includes(sq) ||
        String(r.id).toLowerCase().includes(sq)
      );
    }

    const total = rows.length;
    const p = parseInt(page, 10) || 1;
    const lim = parseInt(limit, 10) || 50;
    res.json({ data: rows.slice((p - 1) * lim, p * lim), total });
  } catch (err) { next(err); }
};

export const getSolderingStats = async (_req, res, next) => {
  try {
    const snap = await tenantCol('soldering_jobs').get();
    const rows = docsToRows(snap);
    const today = new Date().toISOString().split('T')[0];
    const todayRows = rows.filter(r => String(r.job_date || r.created_at || '').slice(0, 10) === today);

    res.json({
      active: rows.filter(r => r.status === 'In Progress').length,
      pending: rows.filter(r => r.status === 'Pending').length,
      completed_today: todayRows.filter(r => r.status === 'Completed').length,
      today_revenue: todayRows.reduce((s, r) => s + (Number(r.charges) || 0), 0),
    });
  } catch (err) { next(err); }
};

export const getSolderingById = async (req, res, next) => {
  try {
    const snap = await tenantCol('soldering_jobs').doc(String(req.params.id)).get();
    if (!snap.exists) return res.status(404).json({ error: 'Job not found' });
    res.json({ id: snap.data().id ?? snap.id, ...snap.data() });
  } catch (err) { next(err); }
};

export const createSolderingJob = async (req, res, next) => {
  try {
    const {
      job_date, jeweller_name, jeweller_id, phone, address, gst_number, article_type, material, purity,
      weight, huid, pieces, issue, issue_desc, solder_type, solder_weight,
      estimated_time, operator, delivery_date, status, charges, payment_mode, remarks, priority
    } = req.body;

    if (!jeweller_name || !article_type) {
      return res.status(400).json({ error: 'jeweller_name and article_type are required' });
    }

    const id = await nextId('soldering_jobs');
    const now = new Date().toISOString();
    const docData = {
      id,
      tenant_id: getTenantId(),
      job_date: job_date || now.split('T')[0],
      jeweller_name,
      jeweller_id: jeweller_id || null,
      phone: phone || null,
      address: address || null,
      gst_number: gst_number || null,
      article_type: article_type || 'Unknown',
      material: material || 'Gold',
      purity: purity || null,
      weight: weight || null,
      huid: huid || null,
      pieces: pieces || 1,
      issue: issue || null,
      issue_desc: issue_desc || null,
      solder_type: solder_type || 'Easy',
      solder_weight: solder_weight || null,
      estimated_time: estimated_time || null,
      operator: operator || null,
      delivery_date: delivery_date || null,
      status: status || 'Pending',
      charges: charges || 0,
      payment_mode: payment_mode || 'Cash',
      remarks: remarks || null,
      priority: priority || null,
      created_at: now,
      updated_at: now,
    };

    await tenantCol('soldering_jobs').doc(String(id)).set(docData);
    res.status(201).json(docData);
  } catch (err) { next(err); }
};

export const updateSolderingJob = async (req, res, next) => {
  try {
    const {
      job_date, jeweller_name, jeweller_id, phone, address, gst_number, article_type, material, purity,
      weight, huid, pieces, issue, issue_desc, solder_type, solder_weight,
      estimated_time, operator, delivery_date, status, charges, payment_mode, remarks, priority
    } = req.body;

    const ref = tenantCol('soldering_jobs').doc(String(req.params.id));
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: 'Job not found' });

    const updates = {
      job_date, jeweller_name, jeweller_id: jeweller_id || null, phone: phone || null, address: address || null,
      gst_number: gst_number || null, article_type: article_type || 'Unknown', material: material || 'Gold',
      purity: purity || null, weight: weight || null, huid: huid || null, pieces: pieces || 1,
      issue: issue || null, issue_desc: issue_desc || null, solder_type: solder_type || 'Easy',
      solder_weight: solder_weight || null, estimated_time: estimated_time || null, operator: operator || null,
      delivery_date: delivery_date || null, status: status || 'Pending', charges: charges || 0,
      payment_mode: payment_mode || 'Cash', remarks: remarks || null, priority: priority || null,
      updated_at: new Date().toISOString(),
    };
    await ref.update(updates);
    res.json({ ...snap.data(), ...updates });
  } catch (err) { next(err); }
};

export const deleteSolderingJob = async (req, res, next) => {
  try {
    const ref = tenantCol('soldering_jobs').doc(String(req.params.id));
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: 'Job not found' });
    await ref.delete();
    res.json({ success: true });
  } catch (err) { next(err); }
};
