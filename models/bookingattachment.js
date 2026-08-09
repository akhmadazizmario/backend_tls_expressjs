'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class BookingAttachment extends Model {
    static associate(models) {
      BookingAttachment.belongsTo(models.Booking, { foreignKey: 'booking_id', as: 'booking' });
    }
  }

  BookingAttachment.init({
    booking_id: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    kategori_foto: {
      type: DataTypes.ENUM('Kondisi_Awal', 'KM_Keluar', 'Perhentian', 'Nota_BBM', 'KM_Masuk', 'Kondisi_Akhir', 'Bukti_Transfer'),
      allowNull: false
    },
    file_path: {
      type: DataTypes.STRING,
      allowNull: false
    },
    keterangan: DataTypes.STRING
  }, {
    sequelize,
    modelName: 'BookingAttachment',
    tableName: 'booking_attachments'
  });

  return BookingAttachment;
};