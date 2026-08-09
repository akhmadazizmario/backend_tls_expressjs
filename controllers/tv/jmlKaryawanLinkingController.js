const { JmlKaryawanLinking, sequelize } = require("../../models");
const { hrPoolPromise } = require("../../config/mssql3");
const cron = require("node-cron");
const { Op } = require("sequelize");

/* =====================================================
   AMBIL JUMLAH KARYAWAN LINKING DARI HR
===================================================== */
async function fetchLinkingCount(pool) {
  const result = await pool.request().query(`
    SELECT COUNT(*) AS total
    FROM ht_empl AS m WITH (NOLOCK)
    INNER JOIN ht_empl_pact AS p WITH (NOLOCK) ON p.mID = m.sID
    WHERE
      m.xDimis BETWEEN 1 AND 10
      AND p.xIsDef = 1
      AND (p.xEDate >= GETDATE() OR p.xIsLong = 1)
      AND m.xGroup LIKE 'Linking %'
  `);

  return Number(result.recordset?.[0]?.total || 0);
}

/* =====================================================
   SYNC SNAPSHOT HARI INI (SAFE MODE)
===================================================== */
async function syncJmlKaryawanLinking() {
  const pool = await hrPoolPromise;
  const today = new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD

  const totalToday = await fetchLinkingCount(pool);

  // 🛡️ GUARD #1 — hasil tidak valid
  if (totalToday < 0) {
    console.warn("[Linking] Invalid total, skip sync (SAFE MODE)");
    return;
  }

  const transaction = await sequelize.transaction();

  try {
    // 1️⃣ UPSERT DATA HARI INI
    await JmlKaryawanLinking.upsert(
      { xDate: today, qty: totalToday },
      { transaction }
    );

    // 2️⃣ SIMPAN DATA 30 HARI TERAKHIR SAJA
    const keepDates = [];
    for (let i = 0; i < 30; i++) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      keepDates.push(d.toLocaleDateString("en-CA"));
    }

    // 🛡️ GUARD #2 — proteksi delete
    if (!keepDates.length) {
      console.warn("[Linking] keepDates empty, skip delete (SAFE MODE)");
      await transaction.commit();
      return;
    }

    await JmlKaryawanLinking.destroy({
      where: {
        xDate: { [Op.notIn]: keepDates }
      },
      transaction
    });

    await transaction.commit();
    console.log(`[Linking] Sync OK | ${today} = ${totalToday}`);
  } catch (err) {
    await transaction.rollback();
    console.error("[Linking] Sync FAILED", err);
    throw err;
  }
}

/* =====================================================
   MYSQL DISTRIBUTED LOCK (AMAN PM2)
===================================================== */
async function runWithLock() {
  const [lock] = await sequelize.query(
    "SELECT GET_LOCK('jml_karyawan_linking_sync', 5) AS locked"
  );

  if (!lock[0].locked) {
    console.log("[Linking] Lock active, skip");
    return;
  }

  try {
    console.log("[Linking] Start sync");
    await syncJmlKaryawanLinking();
    console.log("[Linking] Done sync");
  } catch (err) {
    console.error("[Linking ERROR]", err);
  } finally {
    await sequelize.query(
      "SELECT RELEASE_LOCK('jml_karyawan_linking_sync')"
    );
  }
}

/* =====================================================
   CRON JOB (12 JAM SEKALI)
===================================================== */
function startAutoSyncLinking() {
  // sync sekali saat server start
  runWithLock();

  // tiap 12 jam (00:00 & 12:00)
  cron.schedule(
    "0 */12 * * *",
    async () => {
      await runWithLock();
    },
    {
      timezone: "Asia/Jakarta" // 🔥 penting kalau server UTC
    }
  );
}

module.exports = {
  startAutoSyncLinking
};
