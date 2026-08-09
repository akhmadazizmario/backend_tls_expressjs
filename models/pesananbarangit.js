"use strict";
const { Model } = require("sequelize");
module.exports = (sequelize, DataTypes) => {
  class PesananBarangIT extends Model {
    static associate(models) {
      this.belongsTo(models.BarangIT, {
        foreignKey: "barang_id",
        as: "barang",
      });
      // ✅ Tambahkan asosiasi User di sini
      this.belongsTo(models.User, {
        foreignKey: "user_id",
        as: "user",
      });
      // jika ada model User, bisa di-associate di sini (user_id = STRING)
    }
  }
  PesananBarangIT.init(
    {
      barang_id: { type: DataTypes.INTEGER, allowNull: false },
      user_id: { type: DataTypes.STRING, allowNull: false }, // string
      nama_barang: { type: DataTypes.STRING, allowNull: false },
      qty: { type: DataTypes.INTEGER, allowNull: false, validate: { min: 1 } },
      status: {
        type: DataTypes.ENUM("menunggu", "diproses", "selesai", "dibatalkan"),
        allowNull: false,
        defaultValue: "menunggu",
      },
      tgl_pesanan: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    },
    {
      sequelize,
      modelName: "PesananBarangIT",
      tableName: "PesananBarangITs",
    }
  );
  return PesananBarangIT;
};
