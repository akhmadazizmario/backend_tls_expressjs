'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class Booking extends Model {
    static associate(models) {
      // Relasi ke User (Pemohon & Aktor Workflow)
      Booking.belongsTo(models.User, { foreignKey: 'user_id', as: 'pemohon' });
      Booking.belongsTo(models.User, { foreignKey: 'driver_id', as: 'driver' });
      Booking.belongsTo(models.User, { foreignKey: 'ga_approver_id', as: 'ga_approver' });
      Booking.belongsTo(models.User, { foreignKey: 'finance_approver_id', as: 'finance_approver' });
      Booking.belongsTo(models.User, { foreignKey: 'manager_approver_id', as: 'manager_approver' });
      Booking.belongsTo(models.User, { foreignKey: 'security_out_id', as: 'security_out' });
      Booking.belongsTo(models.User, { foreignKey: 'security_in_id', as: 'security_in' });

      // Relasi ke Master Data
      Booking.belongsTo(models.MobilTls, { foreignKey: 'mobil_id', as: 'mobil' });
      Booking.belongsTo(models.DaftarTempatTujuan, { foreignKey: 'tujuan_id', as: 'master_tujuan' });

      // Relasi Transaksional
      Booking.hasMany(models.BookingStop, { foreignKey: 'booking_id', as: 'stops' });
      Booking.hasMany(models.BookingAttachment, { foreignKey: 'booking_id', as: 'attachments' });
      Booking.hasMany(models.BookingFuelLog, { foreignKey: 'booking_id', as: 'fuel_logs' });
      Booking.hasOne(models.BookingSettlement, { foreignKey: 'booking_id', as: 'settlement' });
    }
  }

  Booking.init({
    kode_booking: {
      type: DataTypes.STRING,
      allowNull: false,
      unique: true
    },
    user_id: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    jenis_perjalanan: {
      type: DataTypes.ENUM('Sekali Jalan', 'PP', 'Terjadwal'),
      allowNull: false
    },
    dari_lokasi: {
      type: DataTypes.STRING,
      allowNull: false
    },
    tujuan_id: DataTypes.INTEGER,
    lokasi_tujuan_custom: DataTypes.STRING,
    tgl_berangkat: {
      type: DataTypes.DATEONLY,
      allowNull: false
    },
    jam_berangkat: {
      type: DataTypes.TIME,
      allowNull: false
    },
    tgl_kembali: DataTypes.DATEONLY,
    jam_kembali: DataTypes.TIME,
    jumlah_org: {
      type: DataTypes.INTEGER,
      defaultValue: 1
    },
    daftar_penumpang: DataTypes.TEXT,
    remark: DataTypes.TEXT,
    maps: DataTypes.TEXT,

    // GA Section
    mobil_id: DataTypes.INTEGER,
    driver_id: DataTypes.INTEGER,
    ga_approver_id: DataTypes.INTEGER,
    ga_approval_status: {
      type: DataTypes.ENUM('Pending', 'Approved', 'Rejected'),
      defaultValue: 'Pending'
    },

    // Finance & Manager Section
    kategori_biaya: DataTypes.ENUM('Cash', 'Transfer'),
    nominal_kasbon: {
      type: DataTypes.DECIMAL(12, 2),
      defaultValue: 0.00
    },
    finance_approver_id: DataTypes.INTEGER,
    manager_approver_id: DataTypes.INTEGER,
    manager_approval_status: {
      type: DataTypes.ENUM('Pending', 'Approved', 'Rejected'),
      defaultValue: 'Pending'
    },
    driver_payout_status: {
      type: DataTypes.ENUM('Pending', 'Received'),
      defaultValue: 'Pending'
    },

    // Security Checkpoint Out
    security_out_id: DataTypes.INTEGER,
    km_keluar_manual: DataTypes.INTEGER,
    km_keluar_gps: DataTypes.INTEGER, // Nullable
    waktu_keluar: DataTypes.DATE,

    // Security Checkpoint In
    security_in_id: DataTypes.INTEGER,
    km_masuk_manual: DataTypes.INTEGER,
    km_masuk_gps: DataTypes.INTEGER, // Nullable
    waktu_masuk: DataTypes.DATE,

    // Workflow Status
    status_booking: {
      type: DataTypes.ENUM('Draft', 'Waiting GA', 'Waiting Finance', 'Waiting Manager', 'Ready', 'In Transit', 'Completed', 'Cancelled'),
      defaultValue: 'Waiting GA'
    },

    sisa_bbm_awal: DataTypes.DECIMAL(5, 2),
    estimasi_bbm_terpakai: DataTypes.DECIMAL(5, 2),
    sisa_bbm_akhir: DataTypes.DECIMAL(5, 2),

  }, {
    sequelize,
    modelName: 'Booking',
    tableName: 'booking'
  });

  return Booking;
};