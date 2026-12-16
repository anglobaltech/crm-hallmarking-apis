import { tenantCol, nextId, docsToRows, getTenantId } from '../db.js';

// --- Orders / Intake ---
export const createOrder = async (req, res, next) => {
  try {
    const { customer_name, customer_mobile, date_of_receipt, articles } = req.body;
    const tenantId = getTenantId();
    const orderId = await nextId('orders');
    const orderCode = 'ORD-2024-' + Math.floor(1000 + Math.random() * 9000);
    const now = new Date().toISOString();

    const order = {
      id: orderId,
      tenant_id: tenantId,
      order_code: orderCode,
      customer_name: customer_name || '',
      customer_mobile: customer_mobile || null,
      customer_id: req.body.customer_id || null,
      receipt_date: date_of_receipt || now,
      total_articles: articles ? articles.length : 1,
      gstin: req.body.gstin || null,
      address: req.body.address || null,
      job_card: req.body.job_card || null,
      request_number: req.body.request_number || null,
      receipt_number: req.body.receipt_number || null,
      created_at: now,
    };

    await tenantCol('orders').doc(String(orderId)).set(order);

    if (articles && Array.isArray(articles)) {
      for (const art of articles) {
        const artId = await nextId('article_tracking');
        const artCode = 'ART-2024-' + Math.floor(1000 + Math.random() * 9000);
        await tenantCol('article_tracking').doc(String(artId)).set({
          id: artId,
          tenant_id: tenantId,
          article_code: artCode,
          order_id: orderId,
          article_type: art.type || 'Unknown',
          metal: art.metal || 'Gold',
          declared_purity: art.purity || null,
          gross_weight: art.gross_weight || null,
          net_weight: art.net_weight || null,
          quantity: art.quantity || 1,
          remarks: art.remarks || null,
          status: 'Intake',
          priority: art.priority || 'Normal',
          created_at: now,
          updated_at: now,
        });
      }
    } else {
      const artId = await nextId('article_tracking');
      const artCode = 'ART-2024-' + Math.floor(1000 + Math.random() * 9000);
      await tenantCol('article_tracking').doc(String(artId)).set({
        id: artId,
        tenant_id: tenantId,
        article_code: artCode,
        order_id: orderId,
        article_type: 'Unknown',
        metal: 'Gold',
        status: 'Intake',
        created_at: now,
        updated_at: now,
      });
    }

    res.status(201).json({ success: true, order });
  } catch (err) {
    next(err);
  }
};

export const getOrders = async (req, res, next) => {
  try {
    const snap = await tenantCol('orders').orderBy('created_at', 'desc').get();
    res.json({ data: docsToRows(snap) });
  } catch (err) {
    next(err);
  }
};

function joinArticleWithOrderAndJeweller(art, orderMap, jewellerMap) {
  const o = orderMap.get(String(art.order_id)) || {};
  const j = o.customer_id ? (jewellerMap.get(String(o.customer_id)) || {}) : {};
  return {
    ...art,
    customer_name: o.customer_name || '',
    jeweller_name: o.customer_name || '',
    phone: j.phone || o.customer_mobile || null,
    bis_license: j.bis_license || o.customer_id || null,
    gst_number: j.gst_number || o.gstin || null,
    address: j.address || o.address || null,
    job_card: o.job_card || null,
    request_number: o.request_number || null,
    receipt_number: o.receipt_number || null,
  };
}

// --- Article Tracking ---
export const getArticleById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const artSnap = await tenantCol('article_tracking').doc(String(id)).get();
    if (!artSnap.exists) return res.status(404).json({ error: 'Article not found' });

    const art = { id: artSnap.data().id ?? artSnap.id, ...artSnap.data() };
    const [oSnap, jSnap] = await Promise.all([
      tenantCol('orders').get(),
      tenantCol('jewellers').get(),
    ]);
    const orderMap = new Map(docsToRows(oSnap).map(o => [String(o.id), o]));
    const jewellerMap = new Map(docsToRows(jSnap).map(j => [String(j.id), j]));

    res.json(joinArticleWithOrderAndJeweller(art, orderMap, jewellerMap));
  } catch (err) {
    next(err);
  }
};

export const getArticles = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 50;
    const offset = (page - 1) * limit;
    const search = (req.query.search || '').toLowerCase();

    const [aSnap, oSnap, jSnap] = await Promise.all([
      tenantCol('article_tracking').orderBy('created_at', 'desc').get(),
      tenantCol('orders').get(),
      tenantCol('jewellers').get(),
    ]);

    const orderMap = new Map(docsToRows(oSnap).map(o => [String(o.id), o]));
    const jewellerMap = new Map(docsToRows(jSnap).map(j => [String(j.id), j]));

    let rows = docsToRows(aSnap).map(a => joinArticleWithOrderAndJeweller(a, orderMap, jewellerMap));

    if (search) {
      rows = rows.filter(
        (r) =>
          (r.customer_name || '').toLowerCase().includes(search) ||
          String(r.id).toLowerCase().includes(search) ||
          (r.huid || '').toLowerCase().includes(search) ||
          (r.article_code || '').toLowerCase().includes(search)
      );
    }

    if (req.query.huid_only === 'true') {
      rows = rows.filter(r => r.huid && String(r.huid).trim() !== '');
    }

    res.json({ data: rows.slice(offset, offset + limit), total: rows.length });
  } catch (err) {
    next(err);
  }
};

export const updateArticleStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, current_desk, gross_weight, huid, article_type, metal, declared_purity } = req.body;
    const ref = tenantCol('article_tracking').doc(String(id));
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: 'Article not found' });

    const updates = { updated_at: new Date().toISOString() };
    if (status) updates.status = status;
    if (current_desk) updates.current_desk = current_desk;
    if (gross_weight !== undefined) updates.gross_weight = gross_weight;
    if (huid) updates.huid = huid;
    if (article_type) updates.article_type = article_type;
    if (metal) updates.metal = metal;
    if (declared_purity) updates.declared_purity = declared_purity;

    await ref.update(updates);
    res.json({ success: true, article: { ...snap.data(), ...updates } });
  } catch (err) {
    next(err);
  }
};

export const updateArticle = async (req, res, next) => {
  try {
    const { id } = req.params;
    const {
      customer_name, phone, gst_number, bis_license, gstin, receipt_date, job_date, test_date,
      article_type, metal, declared_purity, gross_weight, net_weight,
      quantity, remarks, status, huid,
      address, job_card, request_number, receipt_number
    } = req.body;

    const artRef = tenantCol('article_tracking').doc(String(id));
    const artSnap = await artRef.get();
    if (!artSnap.exists) {
      return res.status(404).json({ error: 'Article not found' });
    }
    const orderId = artSnap.data().order_id;

    const oUpdates = {};
    if (customer_name !== undefined) oUpdates.customer_name = customer_name;
    if (phone !== undefined) oUpdates.customer_mobile = phone;
    const finalGst = gst_number || bis_license || gstin;
    if (finalGst !== undefined) oUpdates.customer_id = finalGst;
    const finalDate = receipt_date || job_date || test_date;
    if (finalDate !== undefined) oUpdates.receipt_date = finalDate;
    if (address !== undefined) oUpdates.address = address;
    if (job_card !== undefined) oUpdates.job_card = job_card;
    if (request_number !== undefined) oUpdates.request_number = request_number;
    if (receipt_number !== undefined) oUpdates.receipt_number = receipt_number;

    if (Object.keys(oUpdates).length > 0 && orderId) {
      await tenantCol('orders').doc(String(orderId)).set(oUpdates, { merge: true });
    }

    const updates = {};
    if (article_type !== undefined) updates.article_type = article_type;
    if (metal !== undefined) updates.metal = metal;
    if (declared_purity !== undefined) updates.declared_purity = declared_purity;
    if (gross_weight !== undefined) updates.gross_weight = gross_weight;
    if (net_weight !== undefined) updates.net_weight = net_weight;
    if (quantity !== undefined) updates.quantity = quantity;
    if (remarks !== undefined) updates.remarks = remarks;
    if (status !== undefined) updates.status = status;
    if (huid !== undefined) updates.huid = huid;

    if (Object.keys(updates).length === 0) {
      return res.json({ success: true, article: artSnap.data(), message: 'Order fields updated' });
    }

    updates.updated_at = new Date().toISOString();
    await artRef.update(updates);
    res.json({ success: true, article: { ...artSnap.data(), ...updates } });
  } catch (err) {
    next(err);
  }
};

export const deleteArticle = async (req, res, next) => {
  try {
    await tenantCol('article_tracking').doc(String(req.params.id)).delete();
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
};

// --- Billing & Discounts ---
export const createBill = async (req, res, next) => {
  try {
    const { order_id, customer_name, hm_charges, test_charges, qty, discount_pct } = req.body;
    const id = await nextId('billing');
    const invoiceNo = 'INV-' + Math.floor(1000 + Math.random() * 9000);
    const subtotal = (parseFloat(hm_charges) * parseInt(qty, 10)) + (parseFloat(test_charges) * parseInt(qty, 10));
    const discountAmt = subtotal * (parseFloat(discount_pct) / 100);
    const taxable = subtotal - discountAmt;
    const gst = taxable * 0.18;
    const total = taxable + gst;

    const bill = {
      id,
      tenant_id: getTenantId(),
      invoice_no: invoiceNo,
      order_id: order_id || null,
      customer_name,
      hallmarking_charges: hm_charges,
      testing_charges: test_charges,
      quantity: qty,
      discount_pct,
      discount_amt: discountAmt,
      subtotal,
      taxable_amount: taxable,
      gst_amount: gst,
      total_amount: total,
      created_at: new Date().toISOString(),
    };
    await tenantCol('billing').doc(String(id)).set(bill);
    res.status(201).json({ success: true, bill });
  } catch (err) {
    next(err);
  }
};

export const getBills = async (req, res, next) => {
  try {
    const snap = await tenantCol('billing').orderBy('created_at', 'desc').get();
    res.json({ data: docsToRows(snap) });
  } catch (err) {
    next(err);
  }
};

// --- Reminders ---
export const getReminders = async (req, res, next) => {
  try {
    const snap = await tenantCol('reminders').orderBy('due_date', 'asc').get();
    const rows = docsToRows(snap);
    const calibrations = rows.filter(r => r.equipment !== null && r.equipment !== undefined);
    res.json({ calibrations, reminders: rows });
  } catch (err) {
    next(err);
  }
};

export const createReminder = async (req, res, next) => {
  try {
    const {
      title, description, due_date, priority,
      reminder_type, alert_before, alert_unit,
      repeat_type, assigned_to, notes
    } = req.body;

    if (!title || !due_date) {
      return res.status(400).json({ error: 'Title and Due Date are required' });
    }

    const id = await nextId('reminders');
    const now = new Date().toISOString();
    const reminder = {
      id,
      tenant_id: getTenantId(),
      title,
      description: description || null,
      due_date,
      priority: priority || 'Normal',
      reminder_type: reminder_type || 'General',
      alert_before: alert_before !== undefined ? parseInt(alert_before, 10) : 3,
      alert_unit: alert_unit || 'Days',
      repeat_type: repeat_type || 'None',
      assigned_to: assigned_to || null,
      notes: notes || null,
      status: 'Pending',
      equipment: null,
      created_at: now,
      updated_at: now,
    };
    await tenantCol('reminders').doc(String(id)).set(reminder);
    res.status(201).json({ success: true, reminder });
  } catch (err) {
    next(err);
  }
};

export const updateReminder = async (req, res, next) => {
  try {
    const { id } = req.params;
    const {
      title, description, due_date, priority, status,
      reminder_type, alert_before, alert_unit,
      repeat_type, assigned_to, notes
    } = req.body;

    const ref = tenantCol('reminders').doc(String(id));
    const snap = await ref.get();
    if (!snap.exists) {
      return res.status(404).json({ error: 'Reminder not found' });
    }

    const updates = { updated_at: new Date().toISOString() };
    if (title !== undefined) updates.title = title;
    if (description !== undefined) updates.description = description;
    if (due_date !== undefined) updates.due_date = due_date;
    if (priority !== undefined) updates.priority = priority;
    if (status !== undefined) updates.status = status;
    if (reminder_type !== undefined) updates.reminder_type = reminder_type;
    if (alert_before !== undefined) updates.alert_before = parseInt(alert_before, 10);
    if (alert_unit !== undefined) updates.alert_unit = alert_unit;
    if (repeat_type !== undefined) updates.repeat_type = repeat_type;
    if (assigned_to !== undefined) updates.assigned_to = assigned_to;
    if (notes !== undefined) updates.notes = notes;

    await ref.update(updates);
    res.json({ success: true, reminder: { ...snap.data(), ...updates } });
  } catch (err) {
    next(err);
  }
};

export const deleteReminder = async (req, res, next) => {
  try {
    await tenantCol('reminders').doc(String(req.params.id)).delete();
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
};

// --- Stats ---
export const getStats = async (req, res, next) => {
  try {
    const [oSnap, aSnap] = await Promise.all([
      tenantCol('orders').count().get(),
      tenantCol('article_tracking').count().get(),
    ]);
    res.json({
      success: true,
      stats: {
        total_orders: oSnap.data().count || 0,
        total_articles: aSnap.data().count || 0,
      },
    });
  } catch (err) {
    next(err);
  }
};
