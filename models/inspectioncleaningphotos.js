'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class InspectioncleaningPhotos extends Model {
    static associate(models) {
      InspectioncleaningPhotos.belongsTo(models.InspectioncleaningReports, {
        foreignKey: 'report_id',
        as: 'report'
      });
    }
  }

  InspectioncleaningPhotos.init(
    {
      report_id: {
        type: DataTypes.INTEGER,
        allowNull: false
      },
      photo_url: {
        type: DataTypes.STRING,
        allowNull: false
      }
    },
    {
      sequelize,
      modelName: 'InspectioncleaningPhotos',
      tableName: 'InspectioncleaningPhotos'
    }
  );

  return InspectioncleaningPhotos;
};