// const { SummaryReceive, sequelize } = require("../../models");
// const { poolPromise2 } = require("../../config/mssql2");
// const cron = require("node-cron");

// // ======================================================
// // SYNC DATA SESUAI STORED PROCEDURE (MYSQL NGIKUT SP)
// // ======================================================
// async function syncSummaryReceive() {
//   const pool = await poolPromise2;

//   const result = await pool
//     .request()
//     .execute("dbo.tls_sp_Hasil_week_Linking_TLS");

//   const rows = result.recordset || [];
//   if (!rows.length) return;

//   // mapping data SP
//   const data = rows.map(r => ({
//     x_date: r.xDate,
//     total: Number(r.total),
//     updated_at: new Date()
//   }));

//   const datesFromSP = data.map(d => d.x_date);

//   const transaction = await sequelize.transaction();

//   try {
//     // 1️⃣ hapus data mysql yang tanggalnya tidak ada di SP
//     await SummaryReceive.destroy({
//       where: {
//         x_date: {
//           [sequelize.Sequelize.Op.notIn]: datesFromSP
//         }
//       },
//       transaction
//     });

//     // 2️⃣ upsert data dari SP (insert + update)
//     await SummaryReceive.bulkCreate(data, {
//       updateOnDuplicate: ["total", "updated_at"],
//       transaction
//     });

//     await transaction.commit();
//     console.log(`[SYNC] Sync success (${data.length} rows)`);
//   } catch (err) {
//     await transaction.rollback();
//     throw err;
//   }
// }

// // ======================================================
// // MYSQL DISTRIBUTED LOCK (AMAN PM2)
// // ======================================================
// async function runWithLock() {
//   const [lock] = await sequelize.query(
//     "SELECT GET_LOCK('summary_receive_sync', 5) AS locked"
//   );

//   if (!lock[0].locked) {
//     console.log("[SYNC] Lock active, skip");
//     return;
//   }

//   try {
//     console.log("[SYNC] Start summary_receive sync");
//     await syncSummaryReceive();
//     console.log("[SYNC] Done summary_receive sync");
//   } catch (err) {
//     console.error("[SYNC ERROR]", err);
//   } finally {
//     await sequelize.query(
//       "SELECT RELEASE_LOCK('summary_receive_sync')"
//     );
//   }
// }

// // ======================================================
// // CRON JOB (2 JAM SEKALI)
// // ======================================================
// function startAutoSync() {
//   // optional: sync sekali saat server start
//   runWithLock();

//   // tiap 2 jam
//   cron.schedule("0 */1 * * *", async () => {
//     await runWithLock();
//   });
// }

// module.exports = {
//   startAutoSync
// };


const { SummaryReceive, sequelize } = require("../../models");
const { poolPromise2 } = require("../../config/mssql2");
const cron = require("node-cron");

// ======================================================
// SYNC DATA SESUAI STORED PROCEDURE (MYSQL NGIKUT SP)
// ======================================================
async function syncSummaryReceive() {
  const pool = await poolPromise2;

  const result = await pool
    .request()
    .execute("dbo.tls_sp_Hasil_week_Linking_TLS");

  const rows = result.recordset || [];

  // 🛡️ GUARD #1 — SP error / kosong → JANGAN APA-APA
  if (!rows.length) {
    console.warn("[SYNC] SP returned 0 rows, skip sync (SAFE MODE)");
    return;
  }

  // mapping data SP
  const data = rows.map(r => ({
    x_date: r.xDate,
    total: Number(r.total),
    updated_at: new Date()
  }));

  const datesFromSP = data.map(d => d.x_date);

  // 🛡️ GUARD #2 — proteksi ekstra (paranoid)
  if (!datesFromSP.length) {
    console.warn("[SYNC] datesFromSP empty, skip delete (SAFE MODE)");
    return;
  }

  const transaction = await sequelize.transaction();

  try {
    // 1️⃣ hapus data mysql yang TIDAK ADA di SP
    await SummaryReceive.destroy({
      where: {
        x_date: {
          [sequelize.Sequelize.Op.notIn]: datesFromSP
        }
      },
      transaction
    });

    // 2️⃣ upsert data dari SP (insert + update)
    await SummaryReceive.bulkCreate(data, {
      updateOnDuplicate: ["total", "updated_at"],
      transaction
    });

    await transaction.commit();
    console.log(`[SYNC] Sync success (${data.length} rows)`);
  } catch (err) {
    await transaction.rollback();
    throw err;
  }
}

// ======================================================
// MYSQL DISTRIBUTED LOCK (AMAN PM2)
// ======================================================
async function runWithLock() {
  const [lock] = await sequelize.query(
    "SELECT GET_LOCK('summary_receive_sync', 5) AS locked"
  );

  if (!lock[0].locked) {
    console.log("[SYNC] Lock active, skip");
    return;
  }

  try {
    console.log("[SYNC] Start summary_receive sync");
    await syncSummaryReceive();
    console.log("[SYNC] Done summary_receive sync");
  } catch (err) {
    console.error("[SYNC ERROR]", err);
  } finally {
    await sequelize.query(
      "SELECT RELEASE_LOCK('summary_receive_sync')"
    );
  }
}

// ======================================================
// CRON JOB (1 JAM SEKALI)
// ======================================================
function startAutoSync() {
  // sync sekali saat server start
  runWithLock();

  // tiap 1 jam
  cron.schedule("0 */1 * * *", async () => {
    await runWithLock();
  });
}

module.exports = {
  startAutoSync
};
