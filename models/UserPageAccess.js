'use strict';

module.exports = (sequelize, DataTypes) => {
  const UserPageAccess = sequelize.define(
    'UserPageAccess',
    {
      nopegawai: {
        type: DataTypes.STRING,
        allowNull: false
      },
      page_id: {
        type: DataTypes.INTEGER,
        allowNull: false
      },
      can_access: {
        type: DataTypes.BOOLEAN,
        defaultValue: false
      }
    },
    {
      tableName: 'user_page_access', // 🔥 GANTI SESUAI NAMA TABEL ASLI
      timestamps: false
    }
  );

  UserPageAccess.associate = models => {
    UserPageAccess.belongsTo(models.User, {
      foreignKey: 'nopegawai',
      targetKey: 'nopegawai'
    });

    UserPageAccess.belongsTo(models.Page, {
      foreignKey: 'page_id'
    });
  };

  return UserPageAccess;
};
