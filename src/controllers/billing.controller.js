import { tenantCol, nextId, docsToRows, getTenantId } from '../db.js';

// GET /api/billing/invoices
export const getInvoices = async (req, res) => {
  try {
    const snap = await tenantCol('invoices').orderBy('created_at', 'desc').limit(50).get();
    const rows = docsToRows(snap);

    let total_paid = 0;
    let total_unpaid = 0;
    let total_revenue = 0;

    rows.forEach((inv) => {
      const amt = parseFloat(inv.grand_total) || parseFloat(inv.amount) || 0;
      total_revenue += amt;
      if (inv.status === 'Paid') {
        total_paid += amt;
      } else {
        total_unpaid += amt;
      }
    });

    res.json({
      data: rows,
      stats: { total_paid, total_unpaid, total_revenue },
    });
  } catch (error) {
    console.error('Error fetching invoices:', error);
    res.status(500).json({ error: 'Failed to fetch invoices' });
  }
};

// GET /api/billing/invoices/:id
export const getInvoiceById = async (req, res) => {
  try {
    const { id } = req.params;
    const docSnap = await tenantCol('invoices').doc(String(id)).get();

    if (!docSnap.exists) {
      return res.status(404).json({ error: 'Invoice not found' });
    }

    const invoice = { id: docSnap.data().id ?? docSnap.id, ...docSnap.data() };
    invoice.items = Array.isArray(invoice.items) ? invoice.items : [];
    res.json(invoice);
  } catch (error) {
    console.error('Error fetching invoice:', error);
    res.status(500).json({ error: 'Failed to fetch invoice' });
  }
};

// POST /api/billing/invoices
export const createInvoice = async (req, res) => {
  try {
    const {
      invoice_number, invoice_date, sale_type, customer_id, customer_name, customer_phone,
      billing_address, shipping_address, state_of_supply, subtotal, total_discount, total_tax,
      round_off, grand_total, status, items, image_url, description, linked_payment, payment_amount,
      customer_gstin, receipt_number, receipt_date, gst_type, sgst, cgst, igst,
      sgst_pct, cgst_pct, igst_pct, incidental_charges,
      weight_received, weight_delivered, weight_residue, weight_wastage, weight_returned,
      bank_account_no, bank_ifsc, sac_code, bis_logo_position
    } = req.body;

    const newInvoiceId = await nextId('invoices');
    const tenantId = getTenantId();
    const now = new Date().toISOString();
    const toNumOrNull = (v) => (v === '' || v === null || v === undefined ? null : Number(v));

    const cleanItems = Array.isArray(items)
      ? items.map((item, idx) => ({
          id: idx + 1,
          invoice_id: newInvoiceId,
          item_name: item.item_name || '',
          quantity: Number(item.quantity) || 0,
          unit: item.unit || 'NONE',
          price_per_unit: Number(item.price_per_unit) || 0,
          is_tax_inclusive: Boolean(item.is_tax_inclusive),
          discount_pct: Number(item.discount_pct) || 0,
          discount_amt: Number(item.discount_amt) || 0,
          tax_rate: item.tax_rate || 'NONE',
          tax_amt: Number(item.tax_amt) || 0,
          amount: Number(item.amount) || 0,
          declared_purity: item.declared_purity || null,
          calculated_purity: item.calculated_purity || null,
          qty_received: toNumOrNull(item.qty_received),
          qty_melted: toNumOrNull(item.qty_melted),
          qty_rejected: toNumOrNull(item.qty_rejected),
          qty_hallmarked: toNumOrNull(item.qty_hallmarked),
        }))
      : [];

    await tenantCol('invoices').doc(String(newInvoiceId)).set({
      id: newInvoiceId,
      tenant_id: tenantId,
      invoice_number,
      invoice_date: invoice_date || now.split('T')[0],
      sale_type: sale_type || 'Cash',
      customer_id: customer_id || null,
      customer_name: customer_name || '',
      customer_phone: customer_phone || '',
      billing_address: billing_address || '',
      shipping_address: shipping_address || '',
      state_of_supply: state_of_supply || '',
      subtotal: Number(subtotal) || 0,
      total_discount: Number(total_discount) || 0,
      total_tax: Number(total_tax) || 0,
      round_off: Number(round_off) || 0,
      grand_total: Number(grand_total) || 0,
      amount: Number(grand_total) || 0,
      status: status || 'Paid',
      image_url: image_url || '',
      description: description || '',
      linked_payment: linked_payment || 'Cash',
      payment_amount: Number(payment_amount) || 0,
      customer_gstin: customer_gstin || null,
      receipt_number: receipt_number || null,
      receipt_date: receipt_date || null,
      gst_type: gst_type || null,
      sgst: Number(sgst) || 0,
      cgst: Number(cgst) || 0,
      igst: Number(igst) || 0,
      sgst_pct: Number(sgst_pct) || 0,
      cgst_pct: Number(cgst_pct) || 0,
      igst_pct: Number(igst_pct) || 0,
      incidental_charges: Number(incidental_charges) || 0,
      weight_received: weight_received || null,
      weight_delivered: weight_delivered || null,
      weight_residue: weight_residue || null,
      weight_wastage: weight_wastage || null,
      weight_returned: weight_returned || null,
      bank_account_no: bank_account_no || null,
      bank_ifsc: bank_ifsc || null,
      sac_code: sac_code || null,
      bis_logo_position: bis_logo_position || 'left',
      items: cleanItems,
      created_at: now,
    });

    res.status(201).json({ message: 'Invoice created successfully', invoice_id: newInvoiceId });
  } catch (error) {
    console.error('Error creating invoice:', error);
    res.status(500).json({ error: 'Failed to create invoice' });
  }
};

export const getNextInvoiceNumber = async (req, res) => {
  try {
    const snap = await tenantCol('invoices').count().get();
    const count = snap.data().count || 0;
    const nextNum = `INV-${new Date().getFullYear()}-${(count + 1).toString().padStart(4, '0')}`;
    res.json({ invoice_number: nextNum });
  } catch (err) {
    res.status(500).json({ error: 'Failed to generate invoice number' });
  }
};

export const updateInvoice = async (req, res) => {
  try {
    const { id } = req.params;
    const { customer_name, customer_phone, sale_type, status, payment_amount, balance_due } = req.body;
    const ref = tenantCol('invoices').doc(String(id));
    const snap = await ref.get();

    if (!snap.exists) {
      return res.status(404).json({ error: 'Invoice not found' });
    }

    const updates = {
      customer_name,
      customer_phone,
      sale_type,
      status,
      payment_amount: Number(payment_amount) || 0,
      balance_due: Number(balance_due) || 0,
      updated_at: new Date().toISOString(),
    };
    await ref.update(updates);

    res.json({ message: 'Invoice updated successfully', invoice: { ...snap.data(), ...updates } });
  } catch (error) {
    console.error('Error updating invoice:', error);
    res.status(500).json({ error: 'Failed to update invoice' });
  }
};

export const deleteInvoice = async (req, res) => {
  try {
    const { id } = req.params;
    const ref = tenantCol('invoices').doc(String(id));
    const snap = await ref.get();
    if (!snap.exists) {
      return res.status(404).json({ error: 'Invoice not found' });
    }
    await ref.delete();
    res.json({ message: 'Invoice deleted successfully' });
  } catch (error) {
    console.error('Error deleting invoice:', error);
    res.status(500).json({ error: 'Failed to delete invoice' });
  }
};
