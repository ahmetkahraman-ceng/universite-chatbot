import express from 'express';
import prisma from '../config/db';

const router = express.Router();

// 1. KULLANICININ TÜM SOHBET LİSTESİNİ GETİR (İLK MESAJI BAŞLIK YAPAR)
router.get('/history/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    
    const chats = await prisma.chat.findMany({
      where: { 
        userId: Number(userId) 
      },
      orderBy: { 
        id: 'desc' 
      },
      include: {
        // Her sohbetin içindeki mesajları tarihe göre sıralayıp ilkini alıyoruz
        messages: {
          orderBy: {
            createdAt: 'asc'
          },
          take: 1
        }
      }
    });

    const formattedChats = chats.map(chat => {
      // Eğer sohbette mesaj varsa ilk mesajın içeriğini, yoksa varsayılan başlığı kullan
      const firstMessage = chat.messages[0]?.content;
      const displayTitle = firstMessage 
        ? (firstMessage.length > 30 ? firstMessage.substring(0, 30) + "..." : firstMessage)
        : `Sohbet #${chat.id}`;

      return {
        id: chat.id,
        title: displayTitle
      };
    });

    res.json(formattedChats);
  } catch (error) {
    console.error("Geçmiş listesi çekme hatası:", error);
    res.status(500).json({ error: "Sohbet listesi yüklenemedi" });
  }
});

// 2. SEÇİLEN SOHBETİN MESAJLARINI GETİR
router.get('/:chatId', async (req, res) => {
  try {
    const { chatId } = req.params;
    const messages = await prisma.message.findMany({
      where: { 
        chatId: Number(chatId) 
      },
      orderBy: { 
        createdAt: 'asc' 
      }
    });
    res.json(messages);
  } catch (error) {
    console.error("Mesaj çekme hatası:", error);
    res.status(500).json({ error: "Mesajlar yüklenemedi" });
  }
});

// SOHBETİ VE ONA AİT MESAJLARI SİLEN ROTA
router.delete('/:chatId', async (req, res) => {
  try {
    const { chatId } = req.params;
    const id = Number(chatId);

    // 1. Önce bu sohbete ait tüm mesajları sil (Foreign Key kısıtlaması için)
    await prisma.message.deleteMany({
      where: { chatId: id }
    });

    // 2. Sohbetin kendisini sil
    await prisma.chat.delete({
      where: { id: id }
    });

    res.json({ message: "Sohbet başarıyla silindi" });
  } catch (error) {
    console.error("Silme hatası:", error);
    res.status(500).json({ error: "Sohbet silinirken bir hata oluştu" });
  }
});
export default router; 