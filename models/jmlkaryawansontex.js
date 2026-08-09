"use strict";

module.exports = (sequelize, DataTypes) => {
  const JmlKaryawanSontex = sequelize.define(
    "JmlKaryawanSontex",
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
      tableName: "jml_karyawan_sontex",
      timestamps: true, // createdAt & updatedAt (camelCase)
      indexes: [
        {
          unique: true,
          fields: ["xDate"] // ⬅️ BUKAN x_date
        }
      ]
    }
  );

  return JmlKaryawanSontex;
};
