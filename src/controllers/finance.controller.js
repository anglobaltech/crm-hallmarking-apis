import { tenantCol, docsToRows } from '../db.js';

export const getInvoices = async (req, res, next) => {
  try {
    const snap = await tenantCol('invoices').orderBy('created_at', 'desc').get();
    res.json({ data: docsToRows(snap) });
  } catch (err) { next(err); }
};

export const getGoldRates = async (req, res, next) => {
  try {
    const snap = await tenantCol('gold_rates').orderBy('created_at', 'desc').limit(10).get();
    res.json({ data: docsToRows(snap) });
  } catch (err) { next(err); }
};

export const getExpenses = async (req, res, next) => {
  try {
    const snap = await tenantCol('expenses').orderBy('created_at', 'desc').get();
    res.json({ data: docsToRows(snap) });
  } catch (err) { next(err); }
};
