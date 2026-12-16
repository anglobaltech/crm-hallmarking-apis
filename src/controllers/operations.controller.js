import { tenantCol, docsToRows } from '../db.js';

export const getStaff = async (req, res, next) => {
  try {
    const snap = await tenantCol('staff').orderBy('created_at', 'desc').get();
    res.json({ data: docsToRows(snap) });
  } catch (err) { next(err); }
};

export const getNotifications = async (req, res, next) => {
  try {
    const snap = await tenantCol('notifications').orderBy('created_at', 'desc').get();
    res.json({ data: docsToRows(snap) });
  } catch (err) { next(err); }
};

export const getDailyReports = async (req, res, next) => {
  try {
    const snap = await tenantCol('daily_reports').orderBy('created_at', 'desc').get();
    res.json({ data: docsToRows(snap) });
  } catch (err) { next(err); }
};
