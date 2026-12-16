import { tenantCol, nextId, docsToRows, getTenantId } from '../../db.js';

export const getExchanges = async (req, res, next) => {
  try {
    const { search = '', txn_type = 'All', status = 'All', date_from, date_to, page = 1, limit = 50 } = req.query;
    const snap = await tenantCol('gold_exchanges').orderBy('created_at', 'desc').get();
    let rows = docsToRows(snap);

    if (txn_type !== 'All') rows = rows.filter(r => (r.exchange_type || r.txn_type) === txn_type);
    if (status !== 'All') rows = rows.filter(r => r.status === status);
    if (date_from) rows = rows.filter(r => String(r.exchange_date || r.txn_date || '').slice(0, 10) >= date_from);
    if (date_to) rows = rows.filter(r => String(r.exchange_date || r.txn_date || '').slice(0, 10) <= date_to);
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

export const getExchangeStats = async (_req, res, next) => {
  try {
    const snap = await tenantCol('gold_exchanges').get();
    const rows = docsToRows(snap);
    const today = new Date().toISOString().split('T')[0];
    const todayRows = rows.filter(r => String(r.exchange_date || r.created_at || '').slice(0, 10) === today);
    const amt = (r) => Number(r.total_value ?? r.final_amount) || 0;
    const typeOf = (r) => r.exchange_type || r.txn_type;

    res.json({
      today_txns: todayRows.length,
      today_buy: todayRows.filter(r => typeOf(r) === 'Buy').reduce((s, r) => s + amt(r), 0),
      today_sell: todayRows.filter(r => typeOf(r) === 'Sell').reduce((s, r) => s + amt(r), 0),
      total_buy: rows.filter(r => typeOf(r) === 'Buy').reduce((s, r) => s + amt(r), 0),
      total_sell: rows.filter(r => typeOf(r) === 'Sell').reduce((s, r) => s + amt(r), 0),
      pending: rows.filter(r => r.status === 'Pending').length,
    });
  } catch (err) { next(err); }
};

export const getExchangeById = async (req, res, next) => {
  try {
    const snap = await tenantCol('gold_exchanges').doc(String(req.params.id)).get();
    if (!snap.exists) return res.status(404).json({ error: 'Transaction not found' });
    res.json({ id: snap.data().id ?? snap.id, ...snap.data() });
  } catch (err) { next(err); }
};

export const createExchange = async (req, res, next) => {
  try {
    const {
      job_date, txn_date, txn_type, exchange_type, jeweller_name, jeweller_id, phone, address, gst_number, gstin,
      article_type, pieces, weight, gross_weight, net_weight, purity,
      fine_gold_weight, gold_rate, total_value, final_amount, status, operator, remarks, priority, metal
    } = req.body;

    if (!jeweller_name) {
      return res.status(400).json({ error: 'jeweller_name is required' });
    }

    const id = await nextId('gold_exchanges');
    const now = new Date().toISOString();
    const docData = {
      id,
      tenant_id: getTenantId(),
      exchange_date: job_date || txn_date || now.split('T')[0],
      jeweller_name,
      jeweller_id: jeweller_id || null,
      phone: phone || null,
      address: address || null,
      gst_number: gst_number || gstin || null,
      article_type: article_type || 'Unknown',
      pieces: pieces || 1,
      gross_weight: gross_weight || weight || null,
      net_weight: net_weight || null,
      purity: purity || null,
      fine_gold_weight: fine_gold_weight || null,
      gold_rate: gold_rate || null,
      total_value: total_value || final_amount || null,
      exchange_type: exchange_type || txn_type || 'Buy',
      status: status || 'Pending',
      operator: operator || null,
      remarks: remarks || null,
      priority: priority || null,
      metal: metal || 'Gold',
      created_at: now,
      updated_at: now,
    };

    await tenantCol('gold_exchanges').doc(String(id)).set(docData);
    res.status(201).json(docData);
  } catch (err) { next(err); }
};

export const updateExchange = async (req, res, next) => {
  try {
    const {
      job_date, txn_date, txn_type, exchange_type, jeweller_name, jeweller_id, phone, address, gst_number, gstin,
      article_type, pieces, weight, gross_weight, net_weight, purity,
      fine_gold_weight, gold_rate, total_value, final_amount, status, operator, remarks, priority, metal
    } = req.body;

    const ref = tenantCol('gold_exchanges').doc(String(req.params.id));
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: 'Transaction not found' });

    const updates = {
      exchange_date: job_date || txn_date || null,
      jeweller_name,
      jeweller_id: jeweller_id || null,
      phone: phone || null,
      address: address || null,
      gst_number: gst_number || gstin || null,
      article_type: article_type || 'Unknown',
      pieces: pieces || null,
      gross_weight: gross_weight || weight || null,
      net_weight: net_weight || null,
      purity: purity || null,
      fine_gold_weight: fine_gold_weight || null,
      gold_rate: gold_rate || null,
      total_value: total_value || final_amount || null,
      exchange_type: exchange_type || txn_type || null,
      status: status || null,
      operator: operator || null,
      remarks: remarks || null,
      priority: priority || null,
      metal: metal || 'Gold',
      updated_at: new Date().toISOString(),
    };
    await ref.update(updates);
    res.json({ ...snap.data(), ...updates });
  } catch (err) { next(err); }
};

export const deleteExchange = async (req, res, next) => {
  try {
    const ref = tenantCol('gold_exchanges').doc(String(req.params.id));
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: 'Transaction not found' });
    await ref.delete();
    res.json({ success: true });
  } catch (err) { next(err); }
};
