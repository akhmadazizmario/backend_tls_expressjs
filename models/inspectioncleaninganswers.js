'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class InspectioncleaningAnswers extends Model {
    static associate(models) {
      InspectioncleaningAnswers.belongsTo(models.InspectioncleaningReports, {
        foreignKey: 'report_id',
        as: 'report'
      });

      InspectioncleaningAnswers.belongsTo(models.Questionscleaning, {
        foreignKey: 'question_id',
        as: 'question'
      });
    }
  }

  InspectioncleaningAnswers.init({
    report_id: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    question_id: {
      type: DataTypes.INTEGER,
      allowNull: true
    },
    question_text_snapshot: {
      type: DataTypes.TEXT,
      allowNull: false
    },
    answer: {
      type: DataTypes.STRING,
      allowNull: false
    },
    note: DataTypes.TEXT
  }, {
    sequelize,
    modelName: 'InspectioncleaningAnswers',
    tableName: 'InspectioncleaningAnswers'
  });

  return InspectioncleaningAnswers;
};