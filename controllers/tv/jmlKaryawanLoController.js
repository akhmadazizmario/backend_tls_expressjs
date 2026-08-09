const { JmlKaryawanLo, sequelize } = require("../../models");
const { hrPoolPromise } = require("../../config/mssql3");
const cron = require("node-cron");
const { Op } = require("sequelize");

/* =====================================================
   HITUNG JUMLAH KARYAWAN LO (HR)
===================================================== */
async function fetchLoCount(pool) {
  const result = await pool.request().query(`
    SELECT COUNT(*) AS total
    FROM ht_empl AS m WITH (NOLOCK)
    INNER JOIN ht_empl_pact AS p WITH (NOLOCK) ON p.mID = m.sID
    WHERE
      m.xDimis BETWEEN 1 AND 10
      AND p.xIsDef = 1
      AND (p.xEDate >= GETDATE() OR p.xIsLong = 1)
      AND m.xGroup LIKE 'L.O LINE %'
  `);

  return Number(result.recordset?.[0]?.total || 0);
}

/* =====================================================
   SYNC SNAPSHOT HARI INI (SAFE MODE)
===================================================== */
async function syncJmlKaryawanLo() {
  const pool = await hrPoolPromise;
  const today = new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD

  const totalToday = await fetchLoCount(pool);

  // 🛡️ GUARD #1 — hasil tidak valid
  if (totalToday < 0) {
    console.warn("[LO] Invalid total, skip sync (SAFE MODE)");
    return;
  }

  const transaction = await sequelize.transaction();

  try {
    // 1️⃣ UPSERT DATA HARI INI
    await JmlKaryawanLo.upsert(
      {
        xDate: today,
        qty: totalToday
      },
      { transaction }
    );

    // 2️⃣ SIMPAN DATA 30 HARI TERAKHIR
    const keepDates = [];
    for (let i = 0; i < 30; i++) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      keepDates.push(d.toLocaleDateString("en-CA"));
    }

    // 🛡️ GUARD #2 — proteksi delete
    if (!keepDates.length) {
      console.warn("[LO] keepDates empty, skip delete (SAFE MODE)");
      await transaction.commit();
      return;
    }

    await JmlKaryawanLo.destroy({
      where: {
        xDate: {
          [Op.notIn]: keepDates
        }
      },
      transaction
    });

    await transaction.commit();
    console.log(`[LO] Sync OK | ${today} = ${totalToday}`);
  } catch (err) {
    await transaction.rollback();
    console.error("[LO] Sync FAILED", err);
    throw err;
  }
}

/* =====================================================
   MYSQL DISTRIBUTED LOCK (AMAN PM2)
===================================================== */
async function runWithLock() {
  const [lock] = await sequelize.query(
    "SELECT GET_LOCK('jml_karyawan_lo_sync', 5) AS locked"
  );

  if (!lock[0].locked) {
    console.log("[LO] Lock active, skip");
    return;
  }

  try {
    console.log("[LO] Start sync");
    await syncJmlKaryawanLo();
    console.log("[LO] Done sync");
  } catch (err) {
    console.error("[LO ERROR]", err);
  } finally {
    await sequelize.query(
      "SELECT RELEASE_LOCK('jml_karyawan_lo_sync')"
    );
  }
}

/* =====================================================
   CRON JOB (12 JAM SEKALI)
===================================================== */
function startAutoSyncLo() {
  // sync sekali saat server start
  runWithLock();

  // tiap 12 jam (00:00 & 12:00 WIB)
  cron.schedule(
    "0 */12 * * *",
    async () => {
      await runWithLock();
    },
    {
      timezone: "Asia/Jakarta"
    }
  );
}

module.exports = {
  startAutoSyncLo
};
