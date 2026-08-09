'use strict';
module.exports = (sequelize, DataTypes) => {
  const Department = sequelize.define('Department', {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    name_dept: {
      type: DataTypes.STRING,
      allowNull: false
    }
  }, {
    tableName: 'department',
    timestamps: false // karena di migrasi tidak ada created_at/updated_at
  });

  Department.associate = function(models) {
    Department.hasMany(models.Complain, {
      foreignKey: 'department_id',
      as: 'complains'
    });
  };

  return Department;
};
