'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class BookingStop extends Model {
    static associate(models) {
      BookingStop.belongsTo(models.Booking, { foreignKey: 'booking_id', as: 'booking' });
    }
  }

  BookingStop.init({
    booking_id: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    urutan: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    nama_lokasi: {
      type: DataTypes.STRING,
      allowNull: false
    },
    alasan_mampir: DataTypes.TEXT,
    waktu_tiba: DataTypes.DATE,
    km_saat_mampir_manual: DataTypes.INTEGER,
    km_saat_mampir_gps: DataTypes.INTEGER, // Nullable
    pengeluaran: {
      type: DataTypes.DECIMAL(12, 2),
      defaultValue: 0.00
    },
  }, {
    sequelize,
    modelName: 'BookingStop',
    tableName: 'booking_stops'
  });

  return BookingStop;
};