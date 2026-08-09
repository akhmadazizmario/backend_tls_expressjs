const { sql: sql2, poolPromise2 } = require("../../config/mssql2");

exports.getKnitMatching = async (req, res) => {
  try {
    const pool = await poolPromise2;

    // --- ambil query dari frontend ---
    const {
      start_date,
      end_date,
      po,
      symbol,
      type
    } = req.query;

    // --- DEFAULT TYPE = 1 (DETAIL) ---
    const safeType = type !== undefined && type !== null && type !== ""
      ? Number(type)
      : 1;

    const request = pool.request();

    // --- pass parameter apa adanya ---
    request.input("Start_Date", sql2.DateTime, start_date || null);
    request.input("End_Date", sql2.DateTime, end_date || null);
    request.input("pPO", sql2.VarChar(50), po || "");
    request.input("pSymbol", sql2.VarChar(50), symbol || "");
    request.input("type", sql2.Int, safeType);

    const result = await request.execute("lx_Web_Knit_Matching_New");

    res.json({
      success: true,
      type: safeType,
      total: result.recordset.length,
      data: result.recordset
    });

  } catch (err) {
    console.error("getKnitMatching error:", err);

    res.status(500).json({
      success: false,
      message: err.message
    });
  }
};
