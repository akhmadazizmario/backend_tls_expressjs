'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class Form extends Model {
  static associate(models) {
    Form.hasMany(models.Question, { foreignKey: 'formId' });
    Form.hasMany(models.Response, { foreignKey: 'formId' });
  }
}


  Form.init(
    {
      title: {
        type: DataTypes.STRING,
        allowNull: false
      },
      description: DataTypes.TEXT
    },
    {
      sequelize,
      modelName: 'Form',
      tableName: 'forms'
    }
  );

  return Form;
};
