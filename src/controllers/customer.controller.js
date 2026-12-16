import { tenantCol, nextId, docsToRows, getTenantId } from '../db.js';

export const getJewellers = async (req, res, next) => {
  try {
    const { search = '', status = 'All', page = 1, limit = 50 } = req.query;
    const snap = await tenantCol('jewellers').orderBy('created_at', 'desc').get();
    let rows = docsToRows(snap);

    if (status !== 'All') {
      rows = rows.filter((r) => r.status === status);
    }
    if (search) {
      const sq = String(search).toLowerCase();
      rows = rows.filter((r) =>
        (r.name || '').toLowerCase().includes(sq) ||
        (r.owner_name || '').toLowerCase().includes(sq) ||
        (r.bis_license || '').toLowerCase().includes(sq)
      );
    }

    const total = rows.length;
    const p = parseInt(page, 10) || 1;
    const lim = parseInt(limit, 10) || 50;
    const paginated = rows.slice((p - 1) * lim, p * lim);

    res.json({ data: paginated, total, page: p, limit: lim });
  } catch (err) {
    next(err);
  }
};

export const getJewellerById = async (req, res, next) => {
  try {
    const snap = await tenantCol('jewellers').doc(String(req.params.id)).get();
    if (!snap.exists) return res.status(404).json({ error: 'Jeweller not found' });
    res.json({ id: snap.data().id ?? snap.id, ...snap.data() });
  } catch (err) {
    next(err);
  }
};

export const createJeweller = async (req, res, next) => {
  try {
    const {
      name, owner_name, phone, email, address, city, state, pincode,
      bis_license, license_expiry, category, gstin, pan_number, aadhar,
      bank_name, account_number, ifsc, notes, status
    } = req.body;

    if (!name || !owner_name || !phone || !bis_license) {
      return res.status(400).json({ error: 'name, owner_name, phone and bis_license are required' });
    }

    const dup = await tenantCol('jewellers').where('bis_license', '==', bis_license).limit(1).get();
    if (!dup.empty) {
      return res.status(409).json({ error: 'BIS License number already exists' });
    }

    const id = await nextId('jewellers');
    const now = new Date().toISOString();
    const docData = {
      id,
      tenant_id: getTenantId(),
      name,
      owner_name,
      phone,
      email: email || '',
      address: address || '',
      city: city || '',
      state: state || 'Rajasthan',
      pincode: pincode || '',
      bis_license,
      license_expiry: license_expiry || null,
      category: category || 'Gold',
      gstin: gstin || '',
      pan_number: pan_number || '',
      aadhar: aadhar || '',
      bank_name: bank_name || '',
      account_number: account_number || '',
      ifsc: ifsc || '',
      notes: notes || '',
      status: status || 'Active',
      huid_issued: 0,
      created_at: now,
      updated_at: now,
    };

    await tenantCol('jewellers').doc(String(id)).set(docData);
    res.status(201).json(docData);
  } catch (err) {
    next(err);
  }
};

export const updateJeweller = async (req, res, next) => {
  try {
    const {
      name, owner_name, phone, email, address, city, state, pincode,
      bis_license, license_expiry, category, gstin, pan_number, aadhar,
      bank_name, account_number, ifsc, notes, status
    } = req.body;

    const ref = tenantCol('jewellers').doc(String(req.params.id));
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: 'Jeweller not found' });

    const updates = {
      name, owner_name, phone, email, address, city, state, pincode,
      bis_license, license_expiry: license_expiry || null, category, gstin, pan_number, aadhar,
      bank_name, account_number, ifsc, notes, status,
      updated_at: new Date().toISOString(),
    };
    await ref.update(updates);
    res.json({ ...snap.data(), ...updates });
  } catch (err) {
    next(err);
  }
};

export const deleteJeweller = async (req, res, next) => {
  try {
    const ref = tenantCol('jewellers').doc(String(req.params.id));
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: 'Jeweller not found' });
    await ref.delete();
    res.json({ success: true, id: snap.data().id ?? req.params.id });
  } catch (err) {
    next(err);
  }
};

export const getJewellersStats = async (_req, res, next) => {
  try {
    const snap = await tenantCol('jewellers').get();
    const rows = docsToRows(snap);
    let active = 0, expiring = 0, inactive = 0, total_huid = 0;
    for (const r of rows) {
      if (r.status === 'Active') active++;
      else if (r.status === 'Expiring') expiring++;
      else if (r.status === 'Inactive') inactive++;
      total_huid += Number(r.huid_issued) || 0;
    }
    res.json({
      active,
      expiring,
      inactive,
      total: rows.length,
      total_huid,
    });
  } catch (err) {
    next(err);
  }
};
