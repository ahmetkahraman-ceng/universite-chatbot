import OpenAI from "openai";
import dotenv from "dotenv";

dotenv.config();

// OpenAI istemcisini başlat
const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
});

// --- 1. Gerçek Fonksiyon (Mock Data) ---
async function getWeather(location: string) {
    // Gerçek senaryoda burada axios/fetch ile dış API'ye gidilir.
    console.log(`OpenAI istedi: ${location} için hava durumu getiriliyor...`);
    return JSON.stringify({
        location: location,
        temperature: "19",
        unit: "Celsius",
        condition: "Rüzgarlı",
        humidity: "%60",
    });
}

// --- 2. Tool Tanımlaması ---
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

// --- 3. Ana Servis Fonksiyonu ---
export const processOpenAIChat = async (userMessage: string) => {
    try {
        // Mesaj geçmişini başlat
        const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
            { role: "system", content: "Sen yardımcı bir asistansın. Hava durumu sorularında tool kullan." },
            { role: "user", content: userMessage },
        ];

        // İLK API ÇAĞRISI: Model araç kullanıp kullanmayacağına karar verir
        const firstResponse = await openai.chat.completions.create({
            model: "gpt-4o-mini", // veya "gpt-4"
            messages: messages,
            tools: tools,
            tool_choice: "auto",
        });

        const responseMessage = firstResponse.choices[0].message;

        // Eğer model bir tool çağırmak istiyorsa (tool_calls varsa)
        if (responseMessage.tool_calls) {
            // Modelin "tool çağırma isteğini" geçmişe ekle (bu zorunludur)
            messages.push(responseMessage);

            // İstenen tüm tool çağrılarını işle
            for (const toolCall of responseMessage.tool_calls) {
                // Type guard: Ensure toolCall is of type "function"
                if (toolCall.type === "function" && toolCall.function.name === "getWeather") {

                    // Argümanları parse et
                    const args = JSON.parse(toolCall.function.arguments);

                    // Fonksiyonu çalıştır
                    const weatherResult = await getWeather(args.location);

                    // Sonucu "tool" rolüyle mesaj geçmişine ekle
                    messages.push({
                        tool_call_id: toolCall.id,
                        role: "tool",
                        content: weatherResult,
                    });
                }
            }

            // İKİNCİ API ÇAĞRISI: Fonksiyon sonuçlarıyla birlikte tekrar modele sor
            const secondResponse = await openai.chat.completions.create({
                model: "gpt-4o-mini",
                messages: messages,
            });

            return secondResponse.choices[0].message.content;
        }

        // Tool çağrısı yoksa normal cevabı dön
        return responseMessage.content;

    } catch (error) {
        console.error("OpenAI Service Error:", error);
        throw new Error("OpenAI işlem hatası");
    }
};