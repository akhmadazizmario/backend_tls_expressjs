// models/summaryreceive.js
module.exports = (sequelize, DataTypes) => {
  const SummaryReceive = sequelize.define(
    'SummaryReceive',
    {
      x_date: {
        type: DataTypes.DATEONLY,
        allowNull: false,
        unique: true   // ⬅⬅⬅ PENTING
      },

      total: {
        type: DataTypes.BIGINT, // ⬅⬅⬅ GANTI DARI DECIMAL
        allowNull: false,
        defaultValue: 0
      }
    },
    {
      tableName: 'summary_receive',
      underscored: true,
      timestamps: true,
      indexes: [
        {
          unique: true,
          fields: ['x_date']
        }
      ]
    }
  );

  return SummaryReceive;
};
