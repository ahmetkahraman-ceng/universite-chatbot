import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import http from 'http';
import { Server } from 'socket.io';
import OpenAI from 'openai';
import authRoutes from './routes/authRoutes';
import chatRoutes from './routes/chatRoutes';
import prisma from './config/db';

dotenv.config();

const app = express();
const server = http.createServer(app);
const PORT = process.env.PORT || 3001;

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// --- MOCK WEATHER FUNCTION ---
async function getWeather(location: string, date?: string) {
  const dateStr = date || new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
  console.log(`🌤️ Weather Function Triggered: ${location} for ${dateStr}`);

  return JSON.stringify({
    location: location,
    date: dateStr,
    temperature: "18",
    unit: "Celsius",
    condition: "Parçalı Bulutlu",
    humidity: "%55",
    desc: `(${dateStr} Raporu) Hava mevsim normallerinde, hafif rüzgarlı.`
  });
}

// --- TOOLS DEFINITION ---
const tools: any[] = [
  {
    type: "function",
    function: {
      name: "getWeather",
      description: "Verilen lokasyon ve tarih için hava durumu bilgisini getirir.",
      parameters: {
        type: "object",
        properties: {
          location: {
            type: "string",
            description: "Şehir veya bölge adı (örn: İstanbul, Ankara)",
          },
          date: {
            type: "string",
            description: "Hava durumu istenen tarih (örn: 'bugün', 'yarın' veya '13 Ocak 2026')",
          }
        },
        required: ["location"],
      },
    },
  },
];

const io = new Server(server, {
  cors: {
    origin: "http://localhost:5173",
    methods: ["GET", "POST"]
  }
});

app.use(cors());
app.use(express.json());

app.use('/api/auth', authRoutes);
app.use('/api/chat', chatRoutes);

io.on('connection', (socket) => {
  console.log('Kullanıcı bağlandı:', socket.id);

  socket.on('sendMessage', async (data) => {
    const { message, chatId, userId } = data;
    let activeChatId = chatId;

    try {
      // 1. SOHBET YOKSA OLUŞTUR
      if (!activeChatId) {
        const newChat = await prisma.chat.create({
          data: { userId: Number(userId) }
        });
        activeChatId = newChat.id;
        socket.emit('chatCreated', { chatId: activeChatId, title: message.substring(0, 30) });
      }

      // 2. KULLANICI MESAJINI KAYDET
      await prisma.message.create({
        data: { chatId: Number(activeChatId), role: 'user', content: message }
      });

      // 3. GEÇMİŞİ ÇEK
      const history = await prisma.message.findMany({
        where: { chatId: Number(activeChatId) },
        orderBy: { createdAt: 'asc' }
      });

      // System Prompt & Messages
      const messagesForAI: any[] = [
        {
          role: "system",
          content: "Sen Haliç AI asistanısın. SAKIN 'bilmiyorum' deme. Sana HAVA DURUMU sorulduğunda 'getWeather' toolunu KESİN ÇAĞIR."
        },
        ...history.map(m => ({
          role: m.role,
          content: m.content
        }))
      ];

      socket.emit('stream-start');

      // TOOL STRATEJİSİ
      const isWeatherQuery = message.toLowerCase().includes("hava");
      const toolChoiceStrategy = isWeatherQuery
        ? { type: "function", function: { name: "getWeather" } }
        : "auto";

      // İLK İSTEK (Tool Kontrolü)
      const firstRun = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: messagesForAI as any,
        tools: tools,
        tool_choice: toolChoiceStrategy as any,
      });

      const responseMessage = firstRun.choices[0].message;
      let finalStreamBlob: any = null;
      let fullAIResponse = "";

      // TOOL ÇAĞRISI VARSA
      if (responseMessage.tool_calls) {
        // Tool isteğini geçmişe ekle
        messagesForAI.push(responseMessage);

        for (const toolCall of responseMessage.tool_calls) {
          if (toolCall.type === "function" && toolCall.function.name === "getWeather") {
            const args = JSON.parse(toolCall.function.arguments);

            // KULLANICIYA BİLGİ VER
            const statusMsg = `\n> 🧩 **Sistem:** ${args.date || "Güncel"} tarihli ${args.location} hava durumu taranıyor...\n\n`;
            socket.emit('stream-chunk', statusMsg);
            fullAIResponse += statusMsg;

            // Fonksiyonu çalıştır
            const weatherData = await getWeather(args.location, args.date);

            // Sonucu ekle
            messagesForAI.push({
              tool_call_id: toolCall.id,
              role: "tool",
              content: weatherData
            });
          }
        }

        // İKİNCİ İSTEK (Cevap için) - Stream Olacak
        finalStreamBlob = await openai.chat.completions.create({
          model: "gpt-4o-mini",
          messages: messagesForAI as any,
          stream: true,
        });

      } else {
        // Tool yoksa, cevap normal stream
        // (Eğer tool çağrılmadıysa, ama biz tool beklediysek, responseMessage.content streamable değil)
        // O yüzden tekrar stream isteği atmak yerine, content varsa onu parça parça yollayabiliriz 
        // VEYA direkt stream:true olan bir çağrı daha yapabiliriz. En temizi:

        // Eğer ilk çağrı tool üretmediyse ve content döndüyse onu yollayalım.
        // Ama biz stream istiyoruz. İlk çağrı stream:false idi (tool yakalamak için).
        // Bu yüzden eğer tool yoksa, içeriği manuel stream edelim.
        if (responseMessage.content) {
          const words = responseMessage.content.split(" ");
          for (const w of words) {
            const chunk = w + " ";
            fullAIResponse += chunk;
            socket.emit('stream-chunk', chunk);
            await new Promise(r => setTimeout(r, 50));
          }
        }
      }

      // EĞER İKİNCİ ÇAĞRI (Stream) VARSA
      if (finalStreamBlob) {
        for await (const chunk of finalStreamBlob) {
          const content = chunk.choices[0]?.delta?.content || "";
          if (content) {
            fullAIResponse += content;
            socket.emit('stream-chunk', content);
          }
        }
      }

      // KAYDET
      await prisma.message.create({
        data: {
          chatId: Number(activeChatId),
          role: 'assistant',
          content: fullAIResponse
        }
      });

      socket.emit('stream-end');

    } catch (error) {
      console.error("İşlem hatası:", error);
      socket.emit('stream-chunk', "Bir hata oluştu.");
      socket.emit('stream-end');
    }
  });

  socket.on('disconnect', () => console.log('Kullanıcı ayrıldı'));
});

server.listen(PORT, () => {
  console.log(`🚀 Akıllı Asistan ${PORT} portunda hazır!`);
});