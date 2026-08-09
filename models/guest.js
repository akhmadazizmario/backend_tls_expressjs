'use strict';
const {
  Model
} = require('sequelize');
module.exports = (sequelize, DataTypes) => {
  class Guest extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      // define association here
    }
  }
  Guest.init({
    name: DataTypes.STRING,
    phone: DataTypes.STRING,
    email: DataTypes.STRING,
    alamat: DataTypes.TEXT,
    keperluan: DataTypes.STRING,
    tanda_tangan: DataTypes.TEXT
  }, {
    sequelize,
    modelName: 'Guest',
  });
  return Guest;
};