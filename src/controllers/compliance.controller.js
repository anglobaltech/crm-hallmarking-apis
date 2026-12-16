import { tenantCol, docsToRows } from '../db.js';

export const getComplianceDocs = async (req, res, next) => {
  try {
    const snap = await tenantCol('compliance_docs').orderBy('created_at', 'desc').get();
    res.json({ data: docsToRows(snap) });
  } catch (err) { next(err); }
};

export const getCalibrationLogs = async (req, res, next) => {
  try {
    const snap = await tenantCol('calibration_logs').orderBy('created_at', 'desc').get();
    res.json({ data: docsToRows(snap) });
  } catch (err) { next(err); }
};
