import { Server, Socket } from 'socket.io';
import prisma from '../config/db';
import OpenAI from 'openai';
import dotenv from 'dotenv';

dotenv.config();

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// --- 1. MOCK HAVA DURUMU FONKSİYONU ---
async function getWeather(location: string) {
  console.log(`🌤️ FONKSİYON TETİKLENDİ: ${location} için hava durumu isteniyor...`);
  return JSON.stringify({
    location: location,
    temperature: "18",
    unit: "Celsius",
    condition: "Parçalı Bulutlu",
    humidity: "%55",
    desc: "Hava güzel, hafif rüzgarlı."
  });
}

// --- 2. OPENAI TOOL TANIMI ---
const tools: any[] = [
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

export const setupSocket = (io: Server) => {
  io.on('connection', (socket: Socket) => {
    console.log(`🔌 Kullanıcı bağlandı: ${socket.id}`);

    socket.on('join_chat', (chatId) => {
      socket.join(`chat_${chatId}`);
    });

    socket.on('send_message', async ({ chatId, content }) => {
      console.log("📩 MESAJ GELDİ:", content);

      try {
        const currentChatId = Number(chatId);
        let fullResponseAccumulator = ""; // Accumulator defined early to capture tool logs

        // 1. Kullanıcı mesajını DB'ye kaydet
        await prisma.message.create({
          data: { chatId: currentChatId, role: 'user', content }
        });

        // 2. Geçmiş mesajları hazırla
        const lastMessages = await prisma.message.findMany({
          where: { chatId: currentChatId },
          orderBy: { createdAt: 'desc' },
          take: 10
        });

        const history = lastMessages.reverse().map(m => ({
          role: m.role === 'user' ? 'user' : 'assistant',
          content: m.content
        }));

        // System mesajına "Tool kullan" emrini ekliyoruz
        const messagesPayload: any[] = [
          {
            role: "system",
            content: "Sen Haliç AI'sın. Sana HAVA DURUMU sorulduğunda SAKIN bilmiyorum deme. 'getWeather' fonksiyonunu KESİN çağır. Verilen değerleri oku ve söyle."
          },
          ...history
        ];

        // 3. OpenAI'a İlk İstek
        console.log("🤖 OpenAI'a soruluyor...");

        // Hava durumu soruluyorsa ZORLA tool çağır
        const isWeatherQuery = content.toLowerCase().includes("hava");
        const toolChoiceStrategy = isWeatherQuery
          ? { type: "function", function: { name: "getWeather" } }
          : "auto";

        const firstRun = await openai.chat.completions.create({
          model: "gpt-4o-mini",
          messages: messagesPayload as any,
          tools: tools,
          tool_choice: toolChoiceStrategy as any,
        });

        const responseMessage = firstRun.choices[0].message;
        let finalResponseText = responseMessage.content || "";

        // --- TOOL KONTROLÜ (TypeScript hatasını yok saydık) ---
        if (responseMessage.tool_calls) {
          console.log("🛠️ TOOL ÇAĞRISI ALGILANDI!");

          // Mesaj geçmişine tool isteğini ekle
          messagesPayload.push(responseMessage);

          // 'as any' diyerek TypeScript hatasını engelliyoruz
          const toolCalls = responseMessage.tool_calls as any[];

          for (const toolCall of toolCalls) {
            if (toolCall.function.name === "getWeather") {
              console.log("📍 Lokasyon aranıyor...");

              const args = JSON.parse(toolCall.function.arguments);

              // KULLANICIYA BİLGİ VER (Canlı Akış)
              const infoMsg = `\n> 🧩 **Sistem:** ${args.location || "Konum"} için hava durumu verileri taranıyor...\n\n`;
              io.to(`chat_${chatId}`).emit('ai_stream', { chunk: infoMsg });
              fullResponseAccumulator += infoMsg;

              const weatherData = await getWeather(args.location); // Fonksiyonu çalıştır

              // Sonucu geçmişe ekle
              messagesPayload.push({
                tool_call_id: toolCall.id,
                role: "tool",
                content: weatherData,
              });
            }
          }

          // İKİNCİ İSTEK (Sonuçlarla beraber)
          console.log("🔄 Sonuçlarla tekrar OpenAI'a gidiliyor...");
          const secondRun = await openai.chat.completions.create({
            model: "gpt-4o-mini",
            messages: messagesPayload as any,
          });

          finalResponseText = secondRun.choices[0].message.content || "Hava durumu bilgisi alınamadı.";
        }

        console.log("✅ YANIT ÜRETİLDİ:", finalResponseText);

        // 4. Yanıtı Stream Efektiyle Gönder
        const words = finalResponseText.split(" ");

        for (const word of words) {
          await new Promise(r => setTimeout(r, 50));
          const chunk = word + " ";
          fullResponseAccumulator += chunk;
          io.to(`chat_${chatId}`).emit('ai_stream', { chunk });
        }

        // 5. DB'ye kaydet
        await prisma.message.create({
          data: { chatId: currentChatId, role: 'assistant', content: fullResponseAccumulator }
        });

        io.to(`chat_${chatId}`).emit('stream_end', { fullResponse: fullResponseAccumulator });

      } catch (error) {
        console.error("🔥 HATA:", error);
        io.to(`chat_${chatId}`).emit('ai_stream', { chunk: "Bir hata oluştu." });
        io.to(`chat_${chatId}`).emit('stream_end', { fullResponse: "Hata." });
      }
    });
  });
};