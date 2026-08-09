'use strict';
module.exports = (sequelize, DataTypes) => {
  const Complain = sequelize.define('Complain', {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    department_id: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    idp: {
      type: DataTypes.STRING,
      allowNull: false
    },
    detail: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    status: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    file_barcode: {
      type: DataTypes.STRING,
      allowNull: true
    }
  }, {
    tableName: 'complain',
    underscored: true, // supaya created_at & updated_at sesuai migrasi
    timestamps: true
  });

  Complain.associate = function(models) {
    Complain.belongsTo(models.Department, {
      foreignKey: 'department_id',
      as: 'department'
    });
  };

  return Complain;
};
