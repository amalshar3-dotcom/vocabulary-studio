const crypto = require("crypto");

function safeEqual(a = "", b = "") {
  const A = Buffer.from(a);
  const B = Buffer.from(b);
  return A.length === B.length && crypto.timingSafeEqual(A, B);
}

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Только POST" });
  }

  // проверка личного кода доступа
  const code = req.headers["x-access-code"] || "";
  const secret = process.env.VOCABULARY_ACCESS_CODE || "";
  if (!secret || !safeEqual(code, secret)) {
    return res.status(401).json({ error: "Неверный код доступа" });
  }

  const { image } = req.body || {};
  if (!image || !image.startsWith("data:image/")) {
    return res.status(400).json({ error: "Нужна картинка" });
  }

  const r = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            'Ты извлекаешь слова для карточек с фото. Верни JSON вида {"cards":[{"word":"английское слово","translation":"перевод на русский","example":"короткий пример или пустая строка"}]}. Если перевода на фото нет, переведи сам. Игнорируй лишний текст.',
        },
        {
          role: "user",
          content: [
            { type: "image_url", image_url: { url: image } },
            { type: "text", text: "Найди все английские слова на фото и сделай карточки." },
          ],
        },
      ],
    }),
  });

  if (!r.ok) {
    return res.status(502).json({ error: "Ошибка OpenAI", status: r.status });
  }

  const data = await r.json();
  try {
    const cards = JSON.parse(data.choices[0].message.content).cards || [];
    return res.status(200).json({ cards });
  } catch {
    return res.status(502).json({ error: "Не удалось разобрать ответ" });
  }
};
