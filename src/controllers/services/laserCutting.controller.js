import { tenantCol, nextId, docsToRows, getTenantId } from '../../db.js';
import { FieldValue } from 'firebase-admin/firestore';

export const getLaserJobs = async (req, res, next) => {
  try {
    const { search = '', status = 'All', date_from, date_to, page = 1, limit = 50 } = req.query;
    const snap = await tenantCol('laser_jobs').orderBy('created_at', 'desc').get();
    let rows = docsToRows(snap);

    if (status !== 'All') rows = rows.filter(r => r.status === status);
    if (date_from) rows = rows.filter(r => String(r.job_date || '').slice(0, 10) >= date_from);
    if (date_to) rows = rows.filter(r => String(r.job_date || '').slice(0, 10) <= date_to);
    if (search) {
      const sq = String(search).toLowerCase();
      rows = rows.filter(r =>
        (r.jeweller_name || '').toLowerCase().includes(sq) ||
        String(r.id).toLowerCase().includes(sq) ||
        (r.huid || '').toLowerCase().includes(sq)
      );
    }

    const total = rows.length;
    const p = parseInt(page, 10) || 1;
    const lim = parseInt(limit, 10) || 50;
    res.json({ data: rows.slice((p - 1) * lim, p * lim), total });
  } catch (err) { next(err); }
};

export const getLaserStats = async (_req, res, next) => {
  try {
    const snap = await tenantCol('laser_jobs').get();
    const rows = docsToRows(snap);
    const today = new Date().toISOString().split('T')[0];
    const todayRows = rows.filter(r => String(r.job_date || r.created_at || '').slice(0, 10) === today);

    res.json({
      today_jobs: todayRows.length,
      today_pieces: todayRows.reduce((s, r) => s + (Number(r.pieces) || 0), 0),
      pending: rows.filter(r => r.status === 'Pending').length,
      today_revenue: todayRows.reduce((s, r) => s + (Number(r.charges) || 0), 0),
    });
  } catch (err) { next(err); }
};

export const getLaserById = async (req, res, next) => {
  try {
    const snap = await tenantCol('laser_jobs').doc(String(req.params.id)).get();
    if (!snap.exists) return res.status(404).json({ error: 'Job not found' });
    res.json({ id: snap.data().id ?? snap.id, ...snap.data() });
  } catch (err) { next(err); }
};

export const createLaserJob = async (req, res, next) => {
  try {
    const {
      job_date, jeweller_name, jeweller_id, phone, address, gst_number, article_type, material, purity,
      pieces, weight, huid, start_huid, end_huid, description, operator,
      charges, payment_mode, status, remarks, priority
    } = req.body;

    if (!jeweller_name || !article_type || !material) {
      return res.status(400).json({ error: 'jeweller_name, article_type and material are required' });
    }

    const id = await nextId('laser_jobs');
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
      pieces: pieces || 1,
      weight: weight || null,
      huid: huid || null,
      start_huid: start_huid || null,
      end_huid: end_huid || null,
      description: description || null,
      operator: operator || null,
      charges: charges || 0,
      payment_mode: payment_mode || 'Cash',
      status: status || 'Pending',
      remarks: remarks || null,
      priority: priority || null,
      created_at: now,
      updated_at: now,
    };

    await tenantCol('laser_jobs').doc(String(id)).set(docData);

    if (jeweller_id) {
      const jRef = tenantCol('jewellers').doc(String(jeweller_id));
      const jSnap = await jRef.get();
      if (jSnap.exists) {
        await jRef.update({
          huid_issued: FieldValue.increment(parseInt(pieces, 10) || 1),
          updated_at: now,
        });
      }
    }

    res.status(201).json(docData);
  } catch (err) { next(err); }
};

export const updateLaserJob = async (req, res, next) => {
  try {
    const {
      job_date, jeweller_name, jeweller_id, phone, address, gst_number, article_type, material, purity,
      pieces, weight, huid, start_huid, end_huid, description, operator,
      charges, payment_mode, status, remarks, priority
    } = req.body;

    const ref = tenantCol('laser_jobs').doc(String(req.params.id));
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: 'Job not found' });

    const updates = {
      job_date, jeweller_name, jeweller_id: jeweller_id || null, phone: phone || null, address: address || null,
      gst_number: gst_number || null, article_type: article_type || 'Unknown', material: material || 'Gold',
      purity: purity || null, pieces: pieces || 1, weight: weight || null, huid: huid || null,
      start_huid: start_huid || null, end_huid: end_huid || null, description: description || null,
      operator: operator || null, charges: charges || 0, payment_mode: payment_mode || 'Cash',
      status: status || 'Pending', remarks: remarks || null, priority: priority || null,
      updated_at: new Date().toISOString(),
    };
    await ref.update(updates);
    res.json({ ...snap.data(), ...updates });
  } catch (err) { next(err); }
};

export const deleteLaserJob = async (req, res, next) => {
  try {
    const ref = tenantCol('laser_jobs').doc(String(req.params.id));
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: 'Job not found' });
    await ref.delete();
    res.json({ success: true });
  } catch (err) { next(err); }
};
