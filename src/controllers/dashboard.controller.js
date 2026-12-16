import { tenantCol, docsToRows } from '../db.js';

function toDateKey(val) {
  if (!val) return '';
  if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val)) return val;
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().split('T')[0];
}

function inRange(val, from, to) {
  const k = toDateKey(val);
  if (!k) return false;
  return k >= from && k <= to;
}

function formatTimeLabel(val) {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true });
}

export const getDashboardStats = async (req, res, next) => {
  try {
    const from = req.query.from;
    const to = req.query.to;
    const today = from ? from : '2000-01-01';
    const toDate = to ? to : (from ? from : '2100-01-01');

    const [jSnap, lSnap, xSnap, sSnap, fSnap, gSnap, aSnap] = await Promise.all([
      tenantCol('jewellers').get(),
      tenantCol('laser_jobs').get(),
      tenantCol('xrf_tests').get(),
      tenantCol('soldering_jobs').get(),
      tenantCol('fire_assays').get(),
      tenantCol('gold_exchanges').get(),
      tenantCol('article_tracking').get(),
    ]);

    const jewellersRows = docsToRows(jSnap);
    const laserRows = docsToRows(lSnap);
    const xrfRows = docsToRows(xSnap);
    const solderingRows = docsToRows(sSnap);
    const fireRows = docsToRows(fSnap);
    const exchangeRows = docsToRows(gSnap);
    const articleRows = docsToRows(aSnap);

    const laser = {
      today_jobs: laserRows.filter(r => inRange(r.created_at, today, toDate)).length,
      today_pieces: laserRows.filter(r => inRange(r.created_at, today, toDate)).reduce((s, r) => s + (Number(r.pieces) || 0), 0),
      pending: laserRows.filter(r => r.status === 'Pending').length,
      today_revenue: laserRows.filter(r => inRange(r.created_at, today, toDate)).reduce((s, r) => s + (Number(r.charges) || 0), 0),
    };

    const xrf = {
      today_tests: xrfRows.filter(r => inRange(r.created_at, today, toDate)).length,
      pass_count: xrfRows.filter(r => r.result === 'Pass').length,
      fail_count: xrfRows.filter(r => r.result === 'Fail').length,
      today_revenue: xrfRows.filter(r => inRange(r.created_at, today, toDate)).reduce((s, r) => s + (Number(r.charges) || 0), 0),
    };

    const soldering = {
      active: solderingRows.filter(r => r.status === 'In Progress').length,
      pending: solderingRows.filter(r => r.status === 'Pending').length,
      today_revenue: solderingRows.filter(r => inRange(r.created_at, today, toDate)).reduce((s, r) => s + (Number(r.charges) || 0), 0),
    };

    const fire = {
      today_assays: fireRows.filter(r => inRange(r.created_at, today, toDate)).length,
      pass_count: fireRows.filter(r => r.result === 'Pass').length,
      today_revenue: fireRows.filter(r => inRange(r.created_at, today, toDate)).reduce((s, r) => s + (Number(r.charges) || 0), 0),
    };

    const exchange = {
      today_txns: exchangeRows.filter(r => inRange(r.created_at, today, toDate)).length,
      today_value: exchangeRows.filter(r => inRange(r.created_at, today, toDate)).reduce((s, r) => s + (Number(r.total_value) || 0), 0),
      total_buy: exchangeRows.filter(r => r.exchange_type === 'Buy').reduce((s, r) => s + (Number(r.total_value) || 0), 0),
      total_sell: exchangeRows.filter(r => r.exchange_type === 'Sell').reduce((s, r) => s + (Number(r.total_value) || 0), 0),
    };

    const workflow = {
      intake: articleRows.filter(r => r.status === 'Intake').length,
      weighing: articleRows.filter(r => r.status === 'Weighing').length,
      imaging: articleRows.filter(r => r.status === 'Imaging').length,
      xrf: articleRows.filter(r => r.status === 'In XRF').length,
      huid: articleRows.filter(r => r.status === 'Pending HUID' || r.status === 'HUID Tagged').length,
      delivery: articleRows.filter(r => r.status === 'Delivered').length,
    };

    const master_command = {
      intake_today: articleRows.filter(r => inRange(r.created_at, today, toDate)).length,
      xrf_today: xrf.today_tests,
      laser_today: laser.today_jobs,
      soldering_today: solderingRows.filter(r => inRange(r.created_at, today, toDate)).length,
      fire_today: fire.today_assays,
      exchange_today: exchange.today_txns,
      huid_completed: articleRows.filter(r => ['HUID Tagged', 'Delivered', 'Completed'].includes(r.status) && inRange(r.updated_at || r.created_at, today, toDate)).length,
      huid_rejected: articleRows.filter(r => r.status === 'Rejected' && inRange(r.updated_at || r.created_at, today, toDate)).length,
      xrf_completed: xrfRows.filter(r => r.result === 'Pass' && inRange(r.updated_at || r.created_at, today, toDate)).length,
      laser_completed: laserRows.filter(r => r.status === 'Completed' && inRange(r.updated_at || r.created_at, today, toDate)).length,
      soldering_completed: solderingRows.filter(r => r.status === 'Completed' && inRange(r.updated_at || r.created_at, today, toDate)).length,
      fire_completed: fireRows.filter(r => r.result === 'Pass' && inRange(r.updated_at || r.created_at, today, toDate)).length,
      exchange_completed: exchangeRows.filter(r => r.status === 'Completed' && inRange(r.updated_at || r.created_at, today, toDate)).length,
    };

    const totalRevenue = laser.today_revenue + xrf.today_revenue + soldering.today_revenue + fire.today_revenue;

    res.json({
      jewellers: { total: jewellersRows.length, active: 0, expiring: 0 },
      laser,
      xrf,
      soldering,
      fire,
      exchange,
      workflow,
      master_command,
      today_revenue: totalRevenue,
    });
  } catch (err) {
    next(err);
  }
};

export const getMonthlyRevenue = async (_req, res, next) => {
  try {
    const [lSnap, xSnap, sSnap, fSnap] = await Promise.all([
      tenantCol('laser_jobs').get(),
      tenantCol('xrf_tests').get(),
      tenantCol('soldering_jobs').get(),
      tenantCol('fire_assays').get(),
    ]);

    const now = new Date();
    const year = now.getFullYear();
    const currentMonth = now.getMonth();
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const totals = Array(currentMonth + 1).fill(0);

    const addRows = (rows, dateField) => {
      for (const r of rows) {
        const d = new Date(r[dateField] || r.created_at);
        if (!Number.isNaN(d.getTime()) && d.getFullYear() === year && d.getMonth() <= currentMonth) {
          totals[d.getMonth()] += Number(r.charges) || 0;
        }
      }
    };

    addRows(docsToRows(lSnap), 'job_date');
    addRows(docsToRows(xSnap), 'test_date');
    addRows(docsToRows(sSnap), 'job_date');
    addRows(docsToRows(fSnap), 'assay_date');

    res.json(
      totals.map((total, idx) => ({
        month: monthNames[idx],
        month_num: idx + 1,
        total,
      }))
    );
  } catch (err) {
    next(err);
  }
};

async function buildCombinedActivities(today, toDate) {
  const [aSnap, oSnap, lSnap, xSnap, sSnap, fSnap, gSnap] = await Promise.all([
    tenantCol('article_tracking').get(),
    tenantCol('orders').get(),
    tenantCol('laser_jobs').get(),
    tenantCol('xrf_tests').get(),
    tenantCol('soldering_jobs').get(),
    tenantCol('fire_assays').get(),
    tenantCol('gold_exchanges').get(),
  ]);

  const orderMap = new Map(docsToRows(oSnap).map(o => [String(o.id), o]));
  const items = [];

  for (const a of docsToRows(aSnap)) {
    if (!inRange(a.created_at, today, toDate)) continue;
    const ord = orderMap.get(String(a.order_id));
    items.push({
      id: a.id,
      type: 'Article Intake',
      jeweller_name: ord?.customer_name || '',
      detail: `${a.article_code} · ${a.article_type} · ${a.metal} · ${a.declared_purity || 'N/A'} · ${a.gross_weight ?? '?'}g`,
      created_at: a.created_at,
      status: a.status,
    });
  }

  for (const r of docsToRows(lSnap)) {
    if (!inRange(r.created_at, today, toDate)) continue;
    items.push({
      id: r.id,
      type: 'Laser Cutting',
      jeweller_name: r.jeweller_name || '',
      detail: `${r.article_type} · ${r.material} · ${r.pieces} pcs`,
      created_at: r.created_at,
      status: r.status,
    });
  }

  for (const r of docsToRows(xSnap)) {
    if (!inRange(r.created_at, today, toDate)) continue;
    items.push({
      id: r.id,
      type: 'XRF Test',
      jeweller_name: r.jeweller_name || '',
      detail: `${r.article_type} · ${r.tested_purity}% purity`,
      created_at: r.created_at,
      status: r.result,
    });
  }

  for (const r of docsToRows(sSnap)) {
    if (!inRange(r.created_at, today, toDate)) continue;
    items.push({
      id: r.id,
      type: 'Soldering',
      jeweller_name: r.jeweller_name || '',
      detail: `${r.article_type} · ${r.issue || 'repair'}`,
      created_at: r.created_at,
      status: r.status,
    });
  }

  for (const r of docsToRows(fSnap)) {
    if (!inRange(r.created_at, today, toDate)) continue;
    items.push({
      id: r.id,
      type: 'Fire Assay',
      jeweller_name: r.jeweller_name || '',
      detail: `${r.article_type} · ${r.final_purity ?? '?'}% purity`,
      created_at: r.created_at,
      status: r.result,
    });
  }

  for (const r of docsToRows(gSnap)) {
    if (!inRange(r.created_at, today, toDate)) continue;
    items.push({
      id: r.id,
      type: 'Gold Exchange',
      jeweller_name: r.jeweller_name || '',
      detail: `${r.exchange_type} · ${r.net_weight ?? '?'}g · ₹${r.total_value ?? '?'}`,
      created_at: r.created_at,
      status: r.status,
    });
  }

  items.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
  return items;
}

export const getActivityFeed = async (req, res, next) => {
  try {
    const from = req.query.from;
    const to = req.query.to;
    const today = from ? from : '2000-01-01';
    const toDate = to ? to : (from ? from : '2100-01-01');
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 50;
    const offset = (page - 1) * limit;
    const search = (req.query.search || '').toLowerCase();

    let combined = await buildCombinedActivities(today, toDate);
    if (search) {
      combined = combined.filter(
        (item) =>
          (item.jeweller_name || '').toLowerCase().includes(search) ||
          (item.detail || '').toLowerCase().includes(search) ||
          (item.type || '').toLowerCase().includes(search)
      );
    }

    const total = combined.length;
    const data = combined.slice(offset, offset + limit);
    res.json({ data, total });
  } catch (err) {
    console.error('getActivityFeed error:', err);
    next(err);
  }
};

function activityTableForType(type) {
  switch (type) {
    case 'Article Intake': return { table: 'article_tracking', statusCol: 'status' };
    case 'Laser Cutting': return { table: 'laser_jobs', statusCol: 'status' };
    case 'XRF Test': return { table: 'xrf_tests', statusCol: 'result' };
    case 'Soldering': return { table: 'soldering_jobs', statusCol: 'status' };
    case 'Fire Assay': return { table: 'fire_assays', statusCol: 'result' };
    case 'Gold Exchange': return { table: 'gold_exchanges', statusCol: 'status' };
    default: return null;
  }
}

export const deleteActivity = async (req, res, next) => {
  try {
    const { type, id } = req.params;
    const meta = activityTableForType(type);
    if (!meta) return res.status(400).json({ error: 'Invalid activity type' });

    await tenantCol(meta.table).doc(String(id)).delete();
    res.json({ success: true, message: 'Activity deleted successfully' });
  } catch (err) {
    next(err);
  }
};

export const getDailyReportStats = async (req, res, next) => {
  try {
    const from = req.query.from;
    const to = req.query.to;
    const today = from ? from : '2000-01-01';
    const toDate = to ? to : (from ? from : '2100-01-01');

    const [aSnap, invSnap, jSnap, lSnap, xSnap, sSnap] = await Promise.all([
      tenantCol('article_tracking').get(),
      tenantCol('invoices').get(),
      tenantCol('jewellers').get(),
      tenantCol('laser_jobs').get(),
      tenantCol('xrf_tests').get(),
      tenantCol('soldering_jobs').get(),
    ]);

    const articles = docsToRows(aSnap);
    const invoices = docsToRows(invSnap);
    const jewellers = docsToRows(jSnap);
    const lasers = docsToRows(lSnap);
    const xrfs = docsToRows(xSnap);
    const solderings = docsToRows(sSnap);

    const rangeArticles = articles.filter(a => inRange(a.created_at, today, toDate));
    const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];

    const completedWithDuration = rangeArticles.filter(a => a.status !== 'Pending' && a.updated_at && a.created_at);
    let avgTurnaround = 24;
    if (completedWithDuration.length > 0) {
      const totalMins = completedWithDuration.reduce((sum, a) => {
        return sum + Math.max(0, (new Date(a.updated_at) - new Date(a.created_at)) / 60000);
      }, 0);
      avgTurnaround = Math.round(totalMins / completedWithDuration.length);
    }

    const stats = {
      articles_received: rangeArticles.length,
      huid_tagged: rangeArticles.filter(a => a.huid || a.status === 'HUID Tagged').length,
      gold_received: rangeArticles.filter(a => (a.metal || '').toLowerCase() === 'gold').reduce((s, a) => s + (Number(a.gross_weight) || 0), 0),
      silver_received: rangeArticles.filter(a => (a.metal || '').toLowerCase() === 'silver').reduce((s, a) => s + (Number(a.gross_weight) || 0), 0),
      revenue: invoices.filter(inv => inRange(inv.invoice_date || inv.created_at, today, toDate)).reduce((s, inv) => s + (Number(inv.grand_total) || 0), 0),
      jewellers_yesterday: jewellers.filter(j => toDateKey(j.created_at) === yesterday).length,
      laser_completed: lasers.filter(l => l.status === 'Completed' && inRange(l.job_date || l.created_at, today, toDate)).length,
      xrf_assaying: xrfs.filter(x => inRange(x.test_date || x.created_at, today, toDate)).length,
      net_weight_today: rangeArticles.reduce((s, a) => s + (Number(a.net_weight) || 0), 0),
      soldering_today: solderings.filter(s => inRange(s.job_date || s.created_at, today, toDate)).length,
      avg_turnaround: avgTurnaround,
    };

    const sixDaysAgo = new Date(Date.now() - 6 * 86400000).toISOString().split('T')[0];
    const weeklyMap = new Map();
    for (const a of articles) {
      const dk = toDateKey(a.created_at);
      if (!dk || dk < sixDaysAgo) continue;
      if (!weeklyMap.has(dk)) {
        const day = new Date(dk).toLocaleDateString('en-US', { weekday: 'short' });
        weeklyMap.set(dk, { day, gold_weight: 0, silver_weight: 0 });
      }
      const entry = weeklyMap.get(dk);
      if ((a.metal || '').toLowerCase() === 'gold') entry.gold_weight += Number(a.gross_weight) || 0;
      if ((a.metal || '').toLowerCase() === 'silver') entry.silver_weight += Number(a.gross_weight) || 0;
    }
    const weekly = Array.from(weeklyMap.entries()).sort((a, b) => a[0].localeCompare(b[0])).map(([, v]) => v);

    const purityMap = new Map();
    for (const a of rangeArticles) {
      const label = a.declared_purity || 'Unknown';
      purityMap.set(label, (purityMap.get(label) || 0) + 1);
    }
    const purity = Array.from(purityMap.entries()).map(([label, count]) => ({ label, count }));

    const combined = await buildCombinedActivities(today, toDate);
    const recentActivity = combined.slice(0, 15).map((item) => ({
      id: item.id,
      service: item.type,
      customer: item.jeweller_name,
      details: item.detail.replace(/ · /g, ' - '),
      time: formatTimeLabel(item.created_at),
      status: item.status,
      created_at: item.created_at,
    }));

    res.json({ stats, weekly, purity, recentActivity });
  } catch (err) {
    next(err);
  }
};

export const updateActivityStatus = async (req, res, next) => {
  try {
    const { type, id } = req.params;
    const { status } = req.body;
    const meta = activityTableForType(type);
    if (!meta) return res.status(400).json({ error: 'Invalid type' });

    await tenantCol(meta.table).doc(String(id)).update({
      [meta.statusCol]: status,
      updated_at: new Date().toISOString(),
    });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
};
