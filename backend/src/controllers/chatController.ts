import { Request, Response } from 'express';
import OpenAI from 'openai';
import prisma from '../config/db';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// --- TOOL / FUNCTION DEFINITIONS ---
// 1. Hava Durumu Fonksiyonu (Mock Data)
async function getWeather(location: string) {
  console.log(`🌤️ OpenAI istedi: ${location} için hava durumu.`);
  // Gerçek projede buraya fetch/axios ile API isteği gelir.
  return JSON.stringify({
    location: location,
    temperature: "19",
    unit: "Celsius",
    condition: "Parçalı Bulutlu",
    humidity: "%60",
  });
}

// 2. OpenAI için Araç Tanımı
const tools: OpenAI.Chat.Completions.ChatCompletionTool[] = [
  {
    type: "function",
    function: {
      name: "getWeather",
      description: "Verilen lokasyonun anlık hava durumu bilgisini getirir.",
      parameters: {
        type: "object",
        properties: {
          location: {
            type: "string",
            description: "Şehir veya bölge adı (örn: İstanbul, Ankara)",
          },
        },
        required: ["location"],
      },
    },
  },
];
// ------------------------------------

export const chatWithAI = async (req: Request, res: Response) => {
  const { message, userId, chatId } = req.body;

  if (!message) return res.status(400).json({ error: "Mesaj boş olamaz" });

  try {
    let currentChatId: number | null = chatId ? Number(chatId) : null;

    // 1. Chat Yoksa Oluştur
    if (userId && !currentChatId) {
      const newChat = await prisma.chat.create({ data: { userId: Number(userId) } });
      currentChatId = newChat.id;
    }

    // 2. Kullanıcı Mesajını DB'ye Kaydet
    if (currentChatId) {
      await prisma.message.create({
        data: { chatId: currentChatId, role: 'user', content: message },
      });
    }

    // 3. Geçmişi ve Hafızayı Hazırla
    let historyForAI: any[] = [];
    let memoryInfo = "";

    if (currentChatId) {
      // Hafıza Çekme
      try {
        const memories = await prisma.memory.findMany({ where: { userId: Number(userId) } });
        if (memories.length > 0) {
          memoryInfo = memories.map(m => `- Kullanıcının ${m.key}: ${m.value}`).join('\n');
        }
      } catch (err) { }

      // Geçmiş Mesajları Çekme
      const lastMessages = await prisma.message.findMany({
        where: { chatId: currentChatId },
        orderBy: { createdAt: 'desc' },
        take: 15
      });
      const chronologicalMessages = lastMessages.reverse();
      historyForAI = chronologicalMessages.map((msg) => ({
        role: msg.role === 'user' ? 'user' : 'assistant',
        content: msg.content,
      }));
    }

    // 4. İsim Hafızaya Alma Mantığı
    const lowerMsg = message.toLowerCase();
    if (lowerMsg.includes("benim adım") || lowerMsg.includes("ismim")) {
      const namePart = message.split(/(?:adım|ismim)/i)[1]?.trim();
      if (namePart && currentChatId) {
        try {
          await prisma.memory.upsert({
            where: { userId_key: { userId: Number(userId), key: 'name' } },
            update: { value: namePart },
            create: { userId: Number(userId), key: 'name', value: namePart }
          });
        } catch (e) { }
      }
    }

    // 5. System Mesajını Oluştur
    const systemMessage = {
      role: "system",
      content: `Sen Haliç-AI adında yardımcı bir asistansın.
      ŞU ANKİ KULLANICI HAKKINDA BİLDİKLERİN: ${memoryInfo}
      KURALLAR: Hafızayı kullan, samimi ol. Hava durumu sorulursa tool kullan.`
    };

    // Tüm mesaj listesini hazırla
    const messagesPayload = [systemMessage, ...historyForAI];

    // --- OPENAI TOOL CALLING MANTIĞI BAŞLANGICI ---

    // İlk İSTEK: Model karar verir (Cevap mı verecek, Tool mu çağıracak?)
    const firstRun = await openai.chat.completions.create({
      model: "gpt-4o-mini", // veya gpt-3.5-turbo
      messages: messagesPayload as any,
      tools: tools,
      tool_choice: "auto",
    });

    const responseMessage = firstRun.choices[0].message;
    let finalReply = responseMessage.content; // Eğer tool yoksa bu cevap döner

    // Eğer Model Tool Çağırmak İsterse
    if (responseMessage.tool_calls) {
      // 1. Modelin isteğini geçmişe ekle (Zorunlu)
      messagesPayload.push(responseMessage as any);

      // 2. İstenen tool'ları çalıştır
      for (const toolCall of responseMessage.tool_calls) {
        // Type guard: Ensure toolCall is of type "function"
        if (toolCall.type === "function" && toolCall.function.name === "getWeather") {
          const args = JSON.parse(toolCall.function.arguments);
          const weatherResult = await getWeather(args.location);

          // 3. Sonucu geçmişe ekle
          messagesPayload.push({
            tool_call_id: toolCall.id,
            role: "tool",
            content: weatherResult,
          } as any);
        }
      }

      // 4. İKİNCİ İSTEK: Sonuçlarla beraber tekrar modele sor
      const secondRun = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: messagesPayload as any,
      });

      finalReply = secondRun.choices[0].message.content;
    }
    // --- OPENAI TOOL CALLING MANTIĞI BİTİŞİ ---

    // Null check
    const replyText = finalReply ?? "Hata: Cevap alınamadı.";

    // 6. Asistanın Cevabını DB'ye Kaydet
    if (currentChatId) {
      await prisma.message.create({
        data: { chatId: currentChatId, role: 'assistant', content: replyText },
      });
    }

    return res.json({ reply: replyText, chatId: currentChatId });

  } catch (error: any) {
    console.error("🔥 SERVER HATASI:", error);
    return res.status(500).json({ error: "Sunucu hatası" });
  }
};

export const getChatHistory = async (req: Request, res: Response) => {
  const { userId } = req.params;
  try {
    const chats = await prisma.chat.findMany({
      where: { userId: Number(userId) },
      include: { messages: { take: 1, orderBy: { createdAt: 'asc' } } },
      orderBy: { createdAt: 'desc' },
    });
    return res.json(chats.map(c => ({ id: c.id, title: c.messages[0]?.content.substring(0, 30) || `Sohbet #${c.id}` })));
  } catch (error) { return res.status(500).json({ error: "Hata" }); }
};

export const getChatMessages = async (req: Request, res: Response) => {
  const { chatId } = req.params;
  try {
    const messages = await prisma.message.findMany({ where: { chatId: Number(chatId) }, orderBy: { createdAt: 'asc' } });
    return res.json(messages.map(m => ({ id: m.id, text: m.content, sender: m.role === 'user' ? 'user' : 'bot' })));
  } catch (error) { return res.status(500).json({ error: "Hata" }); }
};

// --- SİLME FONKSİYONU ---
export const deleteChat = async (req: Request, res: Response) => {
  const { chatId } = req.params;
  try {
    await prisma.chat.delete({
      where: { id: Number(chatId) }
    });
    return res.status(200).json({ message: "Sohbet silindi." });
  } catch (error) {
    console.error("Silme Hatası:", error);
    return res.status(500).json({ error: "Sohbet silinemedi." });
  }
};