"use strict";

module.exports = (sequelize, DataTypes) => {
  const JmlKaryawanLo = sequelize.define(
    "JmlKaryawanLo",
    {
      xDate: {
        type: DataTypes.DATEONLY,
        allowNull: false,
        unique: true
      },
      qty: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0
      }
    },
    {
      tableName: "jml_karyawan_lo",
      timestamps: true, // createdAt & updatedAt (camelCase)
      indexes: [
        {
          unique: true,
          fields: ["xDate"] // ⬅️ BUKAN x_date
        }
      ]
    }
  );

  return JmlKaryawanLo;
};
