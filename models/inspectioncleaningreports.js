'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class InspectioncleaningReports extends Model {
    static associate(models) {
      InspectioncleaningReports.belongsTo(models.Categoriescleaning, {
        foreignKey: 'category_id',
        as: 'category'
      });

      InspectioncleaningReports.belongsTo(models.User, {
        foreignKey: 'user_id',
        as: 'user'
      });

      InspectioncleaningReports.hasMany(models.InspectioncleaningAnswers, {
        foreignKey: 'report_id',
        as: 'answers'
      });

      InspectioncleaningReports.hasMany(models.InspectioncleaningPhotos, {
        foreignKey: 'report_id',
        as: 'photos',
        onDelete: 'CASCADE'
      });
    }
  }

  InspectioncleaningReports.init({
    user_id: {
      type: DataTypes.INTEGER,
      allowNull: true
    },
    category_id: {
      type: DataTypes.INTEGER,
      allowNull: true
    },
    inspection_date: {
      type: DataTypes.DATEONLY,
      allowNull: false
    },
    notes: DataTypes.TEXT
  }, {
    sequelize,
    modelName: 'InspectioncleaningReports',
    tableName: 'InspectioncleaningReports'
  });

  return InspectioncleaningReports;
};