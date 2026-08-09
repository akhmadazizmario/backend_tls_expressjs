'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class BookingSettlement extends Model {
    static associate(models) {
      BookingSettlement.belongsTo(models.Booking, { foreignKey: 'booking_id', as: 'booking' });
    }
  }

  BookingSettlement.init({
    booking_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      unique: true
    },
    total_biaya_realistis: {
      type: DataTypes.DECIMAL(12, 2),
      defaultValue: 0.00
    },
    nominal_kasbon_awal: {
      type: DataTypes.DECIMAL(12, 2),
      defaultValue: 0.00
    },
    selisih: {
      type: DataTypes.DECIMAL(12, 2),
      defaultValue: 0.00
    },
    status_selisih: {
      type: DataTypes.ENUM('Pas', 'Kurang/Nombok', 'Lebih/Return'),
      allowNull: false
    },
    status_penyelesaian: {
      type: DataTypes.ENUM('Pending', 'Completed'),
      defaultValue: 'Pending'
    },
    catatan: DataTypes.TEXT,

    // ==== Audit & Efisiensi BBM ====
    total_km_tempuh: DataTypes.INTEGER,
    estimasi_liter_terpakai: DataTypes.DECIMAL(8, 2),
    efisiensi_rating_kml: DataTypes.DECIMAL(5, 2),
    total_liter_dibeli: {
      type: DataTypes.DECIMAL(8, 2),
      defaultValue: 0.00
    },
    total_biaya_bbm_aktual: {
      type: DataTypes.DECIMAL(12, 2),
      defaultValue: 0.00
    },
    harga_rata2_bbm_per_liter: DataTypes.DECIMAL(10, 2),
    estimasi_biaya_bbm_tersirat: {
      type: DataTypes.DECIMAL(12, 2),
      defaultValue: 0.00
    },
    efisiensi_aktual_kml: DataTypes.DECIMAL(5, 2),
    deviasi_efisiensi_persen: DataTypes.DECIMAL(6, 2),
    status_audit_bbm: {
      type: DataTypes.ENUM('Belum Ada Data', 'Wajar', 'Perlu Ditinjau'),
      defaultValue: 'Belum Ada Data'
    }
  }, {
    sequelize,
    modelName: 'BookingSettlement',
    tableName: 'booking_settlements'
  });

  return BookingSettlement;
};