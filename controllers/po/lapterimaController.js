const { poolPromise, sql } = require("../../config/mssql");
const { sql: sql2, poolPromise2 } = require("../../config/mssql2");

const SP_TERIMA = "tls_laporan_terima_tlsi_20261005"; // ERPDB  (mssql 1)
const SP_PO = "tls_po_tlsi_pr08_20261005";            // MESDB  (mssql 2)

// ---------------------------------------------------------------
// Helper
// ---------------------------------------------------------------
const isDate = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const normKey = (v) => String(v || "").trim().toUpperCase();
const normColor = (v) => String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "");

// Fallback jika kebetulan PPO dari database kosong/null
const poBaseFallback = (v) => {
  if (!v) return "";
  const str = String(v).trim().toUpperCase();
  return str.includes("-") ? str.split("-")[0].trim() : str;
};

const startOf = (v) => (v.length === 7 ? `${v}-01` : v);
const endOf = (v) => {
  if (v.length !== 7) return v;
  const [y, m] = v.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${v}-${String(last).padStart(2, "0")}`;
};

const toYMD = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);

// ---------------------------------------------------------------
// MSSQL 1: Pivot data dan Gunakan PPO dari database sebagai Key
// ---------------------------------------------------------------
function pivotTerima(rows) {
  const map = new Map();
  for (const r of rows) {
    const basePO = r.PPO ? normKey(r.PPO) : poBaseFallback(r.xPO); 
    const color = normColor(r.xMColor);
    const key = `${basePO}||${color}`;
    
    if (!map.has(key)) {
      map.set(key, {
        PPO: basePO,
        xPO: r.xPO,
        xProdNote: r.xProdNote,
        idp_tls: r.idp_tls,
        xMColor: r.xMColor,
        xWorkCode_1: null, xWorkName_1: null, xTotal_1: 0,
        xWorkCode_2: null, xWorkName_2: null, xTotal_2: 0,
        xPO_Full: new Set(),
        colorIds: new Set()
      });
    }
    const o = map.get(key);
    if (r.xPO) o.xPO_Full.add(r.xPO);
    if (r.rMColor_ID != null) o.colorIds.add(String(r.rMColor_ID));

    const n = Number(r.xType) === 631 ? 2 : 1;
    let total = 0;
    for (let i = 1; i <= 15; i++) total += Number(r[`xTO${i}`]) || 0;

    o[`xWorkCode_${n}`] = r.xWorkCode ?? o[`xWorkCode_${n}`];
    o[`xWorkName_${n}`] = r.xWorkName ?? o[`xWorkName_${n}`];
    o[`xTotal_${n}`] += total;
  }
  
  return [...map.values()].map(o => ({
      ...o,
      xPO_Full: [...o.xPO_Full].join(', '),
      colorIds: [...o.colorIds]
  }));
}

// ---------------------------------------------------------------
// MSSQL 2: Cocokkan PPO & Warna
// ---------------------------------------------------------------
function buildPOMap(rows) {
  const best = new Map(); 
  for (const r of rows) {
    const base = r.PPO ? normKey(r.PPO) : poBaseFallback(r.xPO);
    const color = normColor(r.xMColor);
    const key = `${base}||${r.xTimes}||${toYMD(r.xFtyDate) || ""}||${color}||${r.rMColor_ID ?? ""}`;
    
    const hasAcc = r.acc_satuan != null || Number(r.acc_qty) > 0;
    const cur = best.get(key);
    if (!cur || (hasAcc && !cur._hasAcc)) best.set(key, { ...r, _hasAcc: hasAcc });
  }

  const poMap = new Map();
  for (const v of best.values()) {
    const { _hasAcc, ...row } = v;
    const base = row.PPO ? normKey(row.PPO) : poBaseFallback(row.xPO);
    if (!base) continue;
    
    const lookupKey = `${base}||${normColor(row.xMColor)}`;
    const item = {
      PPO_mssql2: base,
      xPO_mssql2: row.xPO,
      xTimes: row.xTimes,
      xFtyDate: row.xFtyDate,
      xShipTot: row.xShipTot,
      xMColor_mssql2: row.xMColor,
      acc_qty: row.acc_qty,
      acc_satuan: row.acc_satuan,
      acc_bagqty: row.acc_bagqty,
      acc_packing: row.acc_packing
    };

    if (!poMap.has(lookupKey)) poMap.set(lookupKey, []);
    poMap.get(lookupKey).push(item);
    
    if (row.rMColor_ID != null) {
      const idKey = `${base}||#${row.rMColor_ID}`;
      if (!poMap.has(idKey)) poMap.set(idKey, []);
      poMap.get(idKey).push(item);
    }
  }
  
  for (const arr of poMap.values()) {
    arr.sort(
      (a, b) =>
        a.xTimes - b.xTimes ||
        String(toYMD(a.xFtyDate)).localeCompare(String(toYMD(b.xFtyDate)))
    );
  }
  return poMap;
}

// ---------------------------------------------------------------
// GET /api/laporan-terima
// ---------------------------------------------------------------
exports.getLaporanTerima = async (req, res) => {
  try {
    const { beginDate, endDate, edateFrom, edateTo } = req.query; // xMark dihilangkan

    if (!isDate(beginDate) || !isDate(endDate)) {
      return res.status(400).json({ success: false, message: "beginDate dan endDate wajib diisi (YYYY-MM-DD)" });
    }

    const [pool1, pool2] = await Promise.all([poolPromise, poolPromise2]);
    const bd = beginDate.replace(/-/g, "");
    const ed = endDate.replace(/-/g, "");

    const [r1, r2] = await Promise.all([
      pool1.request()
        .input("pBeginDate", sql.VarChar(8), bd)
        .input("pEndDate", sql.VarChar(8), ed)
        .execute(SP_TERIMA),
      pool2.request().execute(SP_PO),
    ]);

    const terima = pivotTerima(r1.recordset || []).filter((t) => {
      if ((t.xTotal_1 || 0) === 0 && (t.xTotal_2 || 0) === 0) return false;
      return true;
    });
    
    const poMap = buildPOMap(r2.recordset || []);

    const from = edateFrom ? startOf(edateFrom) : null;
    const to = edateTo ? endOf(edateTo) : null;
    const hasEDateFilter = Boolean(from || to);

    const baseColors = new Map();
    if (req.query.debug === "1") {
      for (const r of r2.recordset || []) {
        const b = r.PPO ? normKey(r.PPO) : poBaseFallback(r.xPO);
        if (!baseColors.has(b)) baseColors.set(b, new Set());
        baseColors.get(b).add(String(r.xMColor || "").trim());
      }
    }
    const unmatched = [];

    const data = [];
    for (const t of terima) {
      const colorMssql1 = normColor(t.xMColor);
      const b = t.PPO; 
      
      const found = new Set();
      for (const it of poMap.get(`${b}||${colorMssql1}`) || []) found.add(it);
      for (const id of t.colorIds || []) for (const it of poMap.get(`${b}||#${id}`) || []) found.add(it);
      
      let poRows = [...found];

      if (hasEDateFilter && poRows.length > 0) {
        const filtered = poRows.filter((p) => {
          const d = toYMD(p.xFtyDate); // Filter berdasarkan xFtyDate
          if (!d) return false;
          return (!from || d >= from) && (!to || d <= to);
        });
        if (filtered.length === 0) continue; 
        poRows = filtered;
      }

      if (poRows.length === 0) {
        if (req.query.debug === "1") {
          unmatched.push({
            PPO: t.PPO, xPO: t.xPO, idp_tls: t.idp_tls, xMColor: t.xMColor,
            alasan: !baseColors.has(t.PPO) ? "PPO tidak ada di MSSQL2" : "PPO ada, tapi WARNA beda",
            warna_di_mssql2: [...(baseColors.get(t.PPO) || [])],
          });
        }
        data.push({
          ...t,
          xPO_mssql2: null, xTimes: null, xFtyDate: null, xShipTot: null,
          acc_qty: null, acc_satuan: null, acc_bagqty: null, acc_packing: null
        });
        continue;
      }

      for (const p of poRows) data.push({ ...t, ...p });
    }

    return res.json({ success: true, total: data.length, data, ...(req.query.debug === "1" ? { unmatched } : {}) });
  } catch (err) {
    console.error("getLaporanTerima error:", err);
    return res.status(500).json({ success: false, message: "Gagal mengambil laporan terima", error: err.message });
  }
};