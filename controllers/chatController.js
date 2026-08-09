const { Chat, User, ChatRead } = require('../models');
const { Op } = require('sequelize');

const multer = require('multer');
const path = require('path');

const firebaseAdmin = require('firebase-admin');

const chatStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    // Pastikan folder ini sudah ada di root project Anda
    cb(null, 'uploads/chat'); 
  },
  filename: (req, file, cb) => {
    // Nama file unik dengan timestamp
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  },
});

const uploadChatFile = multer({ storage: chatStorage });

module.exports = {

   uploadChatFile,  

  // Ambil semua chat antara 2 user
  async getChats(req, res) {
    try {
      const { userId } = req.params;
      if (!req.user) return res.status(401).json({ message: 'Unauthorized' });

      const currentUserId = req.user.id;

      const chats = await Chat.findAll({
        where: {
          [Op.or]: [
            { senderId: currentUserId, receiverId: userId },
            { senderId: userId, receiverId: currentUserId }
          ]
        },
        include: [
          { model: User, as: 'sender', attributes: ['id', 'name', 'image'] },
          { model: User, as: 'receiver', attributes: ['id', 'name', 'image'] },
          { model: ChatRead, attributes: ['userId','readAt'] }
        ],
        order: [['createdAt', 'ASC']],
      });

      return res.json(chats);
    } catch (error) {
      console.error("🔥 Error getChats:", error);
      return res.status(500).json({ message: 'Error fetching chats', error: error.message });
    }
  },

  // Kirim pesan
//   async sendMessage(req, res) {
//     try {
//       if (!req.user) return res.status(401).json({ message: 'Unauthorized' });

//       const { receiverId, message, fileUrl, replyTo } = req.body;
//       const senderId = req.user.id;

//       const newChat = await Chat.create({
//         senderId,
//         receiverId,
//         message,
//         fileUrl,
//         replyTo,
//         status: 'sent',
//       });

//       // emit socket.io
//       const io = req.app.get('io');
//       if (io) io.to(`user_${receiverId}`).emit('new_message', newChat);

//       return res.json(newChat);
//     } catch (error) {
//       console.error("🔥 Error sendMessage:", error);
//       return res.status(500).json({ message: 'Error sending message', error: error.message });
//     }
//   },
async sendMessage (req, res) {
  try {
    const senderId = req.user.id;
    const { receiverId, message } = req.body;

    // 1. Dapatkan token FCM penerima
    const receiver = await User.findByPk(receiverId, {
      attributes: ['fcm_token']
    });

    if (!receiver || !receiver.fcm_token) {
      console.log(`Penerima (${receiverId}) tidak ditemukan atau tidak memiliki token FCM. Pesan tidak dikirim.`);
      return res.status(404).json({ message: 'Recipient not found or does not have a valid token.' });
    }

    // 2. Simpan pesan ke database
    const chat = await Chat.create({
      senderId: senderId,
      receiverId: receiverId,
      message: message,
    });

    // 3. Kirim notifikasi push ke penerima
    const sender = await User.findByPk(senderId, {
      attributes: ['name']
    });

    const notificationMessage = {
      notification: {
        title: `Pesan Baru dari ${sender.name} 💬`,
        body: message,
      },
      data: {
        senderId: senderId.toString(),
        chatId: chat.id.toString(),
        page: 'chat_detail'
      },
      token: receiver.fcm_token
    };

    await firebaseAdmin.messaging().send(notificationMessage);

    // 4. Kirim respons ke client
    res.status(201).json(chat);
  } catch (error) {
    console.error("🔥 Error sending message:", error);
    res.status(500).json({ message: 'Error sending message', error: error.message });
  }
},

  // Tandai pesan sudah dibaca
  async markAsRead(req, res) {
    try {
      if (!req.user) return res.status(401).json({ message: 'Unauthorized' });

      const { chatId } = req.params;
      const userId = req.user.id;

      const chat = await Chat.findByPk(chatId);
      if (!chat) return res.status(404).json({ message: 'Chat not found' });

      await ChatRead.findOrCreate({
        where: { chatId, userId },
        defaults: { readAt: new Date() },
      });

      await chat.update({ status: 'read' });

      const io = req.app.get('io');
      if (io) io.to(`user_${chat.senderId}`).emit('message_read', { chatId });

      return res.json({ message: 'Chat marked as read' });
    } catch (error) {
      console.error("🔥 Error markAsRead:", error);
      return res.status(500).json({ message: 'Error marking as read', error: error.message });
    }
  },

  // Edit pesan
  async editMessage(req, res) {
    try {
      if (!req.user) return res.status(401).json({ message: 'Unauthorized' });

      const { chatId } = req.params;
      const { message } = req.body;
      const userId = req.user.id;

      const chat = await Chat.findByPk(chatId);
      if (!chat) return res.status(404).json({ message: 'Chat not found' });
      if (chat.senderId !== userId) return res.status(403).json({ message: 'Not allowed to edit this message' });

      await chat.update({ message });

      const io = req.app.get('io');
      if (io) io.to(`user_${chat.receiverId}`).emit('message_edited', chat);

      return res.json(chat);
    } catch (error) {
      console.error("🔥 Error editMessage:", error);
      return res.status(500).json({ message: 'Error editing message', error: error.message });
    }
  },

  // Hapus pesan
  async deleteMessage(req, res) {
    try {
      if (!req.user) return res.status(401).json({ message: 'Unauthorized' });

      const { chatId } = req.params;
      const userId = req.user.id;

      const chat = await Chat.findByPk(chatId);
      if (!chat) return res.status(404).json({ message: 'Chat not found' });
      if (chat.senderId !== userId) return res.status(403).json({ message: 'Not allowed to delete this message' });

      await chat.destroy();

      const io = req.app.get('io');
      if (io) io.to(`user_${chat.receiverId}`).emit('message_deleted', { chatId });

      return res.json({ message: 'Chat deleted successfully' });
    } catch (error) {
      console.error("🔥 Error deleteMessage:", error);
      return res.status(500).json({ message: 'Error deleting message', error: error.message });
    }
  },

  // Reply pesan
  async replyMessage(req, res) {
    try {
      if (!req.user) return res.status(401).json({ message: 'Unauthorized' });

      const { chatId } = req.params; // pesan yang di-reply
      const { message, fileUrl } = req.body;
      const senderId = req.user.id;

      const parentChat = await Chat.findByPk(chatId);
      if (!parentChat) return res.status(404).json({ message: 'Parent chat not found' });

      const newChat = await Chat.create({
        senderId,
        receiverId: parentChat.senderId === senderId ? parentChat.receiverId : parentChat.senderId,
        message,
        fileUrl,
        replyTo: chatId,
        status: 'sent',
      });

      const io = req.app.get('io');
      if (io) io.to(`user_${newChat.receiverId}`).emit('new_message', newChat);

      return res.json(newChat);
    } catch (error) {
      console.error("🔥 Error replyMessage:", error);
      return res.status(500).json({ message: 'Error replying message', error: error.message });
    }
  },

async getChatList (req, res) {
  try {
    const userId = req.user.id;

    const chats = await Chat.findAll({
      where: {
        [Op.or]: [
          { senderId: userId },
          { receiverId: userId }
        ]
      },
      // Urutkan berdasarkan waktu pesan terbaru
      order: [['createdAt', 'DESC']]
    });

    const chatList = {};
    for (const chat of chats) {
      const otherUserId = chat.senderId === userId ? chat.receiverId : chat.senderId;

      // Ambil user lain
      if (!chatList[otherUserId]) {
        const otherUser = await User.findByPk(otherUserId, { attributes: ['id', 'name', 'image'] });
        if (!otherUser) continue;

        // Hitung pesan yang belum dibaca
        const unreadCount = await Chat.count({
          where: {
            senderId: otherUserId, // Dikirim oleh user lain
            receiverId: userId, // Diterima oleh user saat ini
            status: { [Op.ne]: 'read' }
          }
        });
        
        chatList[otherUserId] = {
          id: otherUser.id,
          name: otherUser.name,
          image: otherUser.image,
          lastMessage: chat.message,
          lastMessageAt: chat.createdAt,
          unreadCount: unreadCount
        };
      }
    }

    res.json(Object.values(chatList));
  } catch (err) {
    console.error("🔥 Error getChatList:", err);
    res.status(500).json({ error: 'Gagal ambil daftar chat' });
  }
},

async markConversationAsRead(req, res) {
  try {
    // userId di sini adalah ID lawan chat, yang dikirim dari Flutter
    const { userId: senderId } = req.params; 
    const currentUserId = req.user.id; // ID pengguna yang sedang login

    // Perbarui status semua pesan yang dikirim oleh senderId
    // dan diterima oleh currentUserId, dan statusnya masih 'sent' atau 'delivered'
    const [updatedCount] = await Chat.update(
      { status: 'read' },
      { 
        where: {
          senderId: senderId,
          receiverId: currentUserId,
          status: { [Op.in]: ['sent', 'delivered'] } // Pastikan hanya pesan yang belum dibaca
        }
      }
    );

    // Jika ada pesan yang berhasil diperbarui
    if (updatedCount > 0) {
        // Ambil semua pesan yang baru saja dibaca untuk mendapatkan ID-nya
        const readChats = await Chat.findAll({
            where: {
                senderId: senderId,
                receiverId: currentUserId,
                status: 'read'
            }
        });
        const chatIds = readChats.map(chat => chat.id);

      const io = req.app.get('io');
      if (io) {
        // Kirim notifikasi ke pengirim pesan bahwa pesan-pesannya sudah dibaca
        // Gunakan `senderId` (lawan chat) sebagai penerima notifikasi socket
        io.to(`user_${senderId}`).emit('messages_read', { 
          chatIds: chatIds,
          readerId: currentUserId
        });
      }
    }
    return res.json({ message: 'All relevant messages marked as read', updatedCount });
  } catch (error) {
    console.error("🔥 Error markConversationAsRead:", error);
    return res.status(500).json({ message: 'Error marking messages as read', error: error.message });
  }
},

async sendFileMessage(req, res) {
  try {
    if (!req.user) return res.status(401).json({ message: 'Unauthorized' });

    const { receiverId, message } = req.body;
    const senderId = req.user.id;
    
    // Periksa apakah ada file yang diunggah
    let fileUrl = null;
    if (req.file) {
      fileUrl = `uploads/chat/${req.file.filename}`;
    }

    const newChat = await Chat.create({
      senderId,
      receiverId,
      message, // Pesan teks bisa kosong jika hanya file
      fileUrl, // Path file akan disimpan di sini
      status: 'sent',
    });

    // Kirim pesan ke penerima
    const io = req.app.get('io');
    if (io) io.to(`user_${receiverId}`).emit('new_message', newChat);

    return res.json(newChat);
  } catch (error) {
    console.error("🔥 Error sendFileMessage:", error);
    return res.status(500).json({ message: 'Error sending file message', error: error.message });
  }
},
};
