"use strict";
const { Model } = require("sequelize");
module.exports = (sequelize, DataTypes) => {
  class BarangIT extends Model {
    static associate(models) {
      this.hasMany(models.PesananBarangIT, {
        foreignKey: "barang_id",
        as: "pesanan",
      });
    }
  }
  BarangIT.init(
    {
      nama_barang: { type: DataTypes.STRING, allowNull: false, unique: true },
      qty: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    },
    {
      sequelize,
      modelName: "BarangIT",
      tableName: "BarangITs",
    }
  );
  return BarangIT;
};
