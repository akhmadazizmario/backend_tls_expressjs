'use strict';
const {
  Model
} = require('sequelize');
module.exports = (sequelize, DataTypes) => {
  class AparCheckDetail extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      // define association here
      AparCheckDetail.belongsTo(models.AparCheck, {
  foreignKey: 'apar_check_id',
  onDelete: 'CASCADE'
});

AparCheckDetail.hasMany(models.AparCheckAnswer, {
  foreignKey: 'apar_check_detail_id',
  onDelete: 'CASCADE'
});

    }
  }
  AparCheckDetail.init({
    apar_check_id: DataTypes.INTEGER,
    apar_id: DataTypes.INTEGER,
    kondisi: DataTypes.STRING,
    kerusakan: DataTypes.TEXT
  }, {
    sequelize,
    modelName: 'AparCheckDetail',
  });
  return AparCheckDetail;
};