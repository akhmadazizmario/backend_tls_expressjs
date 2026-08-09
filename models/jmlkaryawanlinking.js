"use strict";

module.exports = (sequelize, DataTypes) => {
  const JmlKaryawanLinking = sequelize.define(
    "JmlKaryawanLinking",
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
      tableName: "jml_karyawan_linking",
      timestamps: true, // createdAt & updatedAt (camelCase)
      indexes: [
        {
          unique: true,
          fields: ["xDate"] // ⬅️ BUKAN x_date
        }
      ]
    }
  );

  return JmlKaryawanLinking;
};
