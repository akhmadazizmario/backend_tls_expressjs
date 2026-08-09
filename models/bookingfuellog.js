'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class BookingFuelLog extends Model {
    static associate(models) {
      BookingFuelLog.belongsTo(models.Booking, { foreignKey: 'booking_id', as: 'booking' });
    }
  }

  BookingFuelLog.init({
    booking_id: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    jumlah_liter: {
      type: DataTypes.DECIMAL(8, 2),
      allowNull: false
    },
    total_biaya: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false
    },
    km_saat_isi: DataTypes.INTEGER,
    kategori: DataTypes.STRING
  }, {
    sequelize,
    modelName: 'BookingFuelLog',
    tableName: 'booking_fuel_logs'
  });

  return BookingFuelLog;
};