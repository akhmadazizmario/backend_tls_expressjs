// 'use strict';
// const { Model } = require('sequelize');
// const bcrypt = require('bcryptjs');

// module.exports = (sequelize, DataTypes) => {
//   class User extends Model {
//     static associate(models) {
//       // associations can be defined here
//     }

//     validPassword(password) {
//       return bcrypt.compareSync(password, this.password);
//     }
//   }
//   User.init({
//     name: DataTypes.STRING,
//     nopegawai: DataTypes.STRING,
//     password: DataTypes.STRING,
//     email: DataTypes.STRING,
//     phone: DataTypes.STRING,
//     image: DataTypes.STRING,
//     dept: DataTypes.STRING,
//     jabatan: DataTypes.STRING,
//     fcm_token: DataTypes.TEXT,
//   }, {
//     sequelize,
//     modelName: 'User',
//     hooks: {
//       beforeCreate: async (user) => {
//         if (user.password) {
//           const salt = await bcrypt.genSalt(10);
//           user.password = await bcrypt.hash(user.password, salt);
//         }
//       },
//       beforeUpdate: async (user) => {
//         if (user.changed('password')) {
//           const salt = await bcrypt.genSalt(10);
//           user.password = await bcrypt.hash(user.password, salt);
//         }
//       }
//     }
//   });
//   return User;
// };

'use strict';
const { Model } = require('sequelize');
const bcrypt = require('bcryptjs');

module.exports = (sequelize, DataTypes) => {
  class User extends Model {
    static associate(models) {
      User.hasMany(models.UserPageAccess, {
        foreignKey: 'nopegawai',
        sourceKey: 'nopegawai',
        as: 'pageAccess'
      });

      // Relasi opsional ke Booking jika ingin query dari sisi User
      User.hasMany(models.Booking, { foreignKey: 'user_id', as: 'bookings_pemohon' });
      User.hasMany(models.Booking, { foreignKey: 'driver_id', as: 'bookings_driver' });
    }

    validPassword(password) {
      return bcrypt.compareSync(password, this.password);
    }
  }

  User.init({
    name: DataTypes.STRING,
    nopegawai: DataTypes.STRING,
    password: DataTypes.STRING,
    email: DataTypes.STRING,
    phone: DataTypes.STRING,
    image: DataTypes.STRING,
    dept: DataTypes.STRING,
    jabatan: DataTypes.STRING,
    fcm_token: DataTypes.TEXT,
  }, {
    sequelize,
    modelName: 'User',
    hooks: {
      beforeCreate: async (user) => {
        if (user.password) {
          const salt = await bcrypt.genSalt(10);
          user.password = await bcrypt.hash(user.password, salt);
        }
      },
      beforeUpdate: async (user) => {
        if (user.changed('password')) {
          const salt = await bcrypt.genSalt(10);
          user.password = await bcrypt.hash(user.password, salt);
        }
      }
    }
  });

  return User;
};
