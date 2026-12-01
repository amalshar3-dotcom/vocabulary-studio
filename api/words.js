
module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Используй POST" });
  }

  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) {
    return res.status(500).json({
      error: "OPENAI_API_KEY не настроен в Vercel"
    });
  }

  try {
    const { image } = req.body || {};

    if (
      typeof image !== "string" ||
      !/^data:image\/(jpeg|jpg|png|webp);base64,/.test(image)
    ) {
      return res.status(400).json({
        error: "Не удалось прочитать изображение"
      });
    }

    if (image.length > 4000000) {
      return res.status(413).json({
        error: "Фото слишком большое. Выбери изображение поменьше."
      });
    }

    const response = await fetch(
      "https://api.openai.com/v1/responses",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: "gpt-5.4-mini",
          store: false,
          max_output_tokens: 3500,
          text: {
            format: { type: "json_object" }
          },
          input: [{
            role: "user",
            content: [
              {
                type: "input_text",
                text: `
Ты помощник для создания карточек английской лексики.

Изучи фотографию и найди английские слова и выражения,
которые предназначены для изучения.

Для каждого слова верни:
- en: английское слово или выражение
- ru: точный перевод на русский
- ipa: транскрипция IPA
- partOfSpeech: часть речи
- example: естественное предложение на английском
- exampleTranslation: перевод предложения

Правила:
1. Не придумывай слова, которых нет на фотографии.
2. Не включай случайные слова из обычного текста.
3. Сохраняй устойчивые выражения целиком.
4. Если слово неразборчиво, пропусти его.
5. Перевод должен учитывать контекст.
6. Примеры должны соответствовать значению слова.
7. Максимум 30 карточек.

Верни только JSON следующего вида:
{
  "words": [
    {
      "en": "hesitate",
      "ru": "колебаться",
      "ipa": "/ˈhezɪteɪt/",
      "partOfSpeech": "verb",
      "example": "She hesitated before answering.",
      "exampleTranslation": "Она замешкалась перед ответом."
    }
  ]
}
`
              },
              {
                type: "input_image",
                image_url: image,
                detail: "high"
              }
            ]
          }]
        })
      }
    );

    const result = await response.json();

    if (!response.ok) {
      console.error("OpenAI API error:", result);
      return res.status(502).json({
        error: "GPT не смог обработать фотографию. Проверь API и баланс."
      });
    }

    const outputText =
      result.output
        ?.flatMap(item => item.content || [])
        .filter(item => item.type === "output_text")
        .map(item => item.text)
        .join("\n") || "";

    const parsed = JSON.parse(outputText);

    if (!Array.isArray(parsed.words)) {
      throw new Error("Некорректный формат ответа GPT");
    }

    const words = parsed.words
      .filter(w => w.en && w.ru)
      .slice(0, 30)
      .map(w => ({
        en: String(w.en).trim(),
        ru: String(w.ru).trim(),
        ipa: String(w.ipa || "").trim(),
        partOfSpeech: String(w.partOfSpeech || "").trim(),
        example: String(w.example || "").trim(),
        exampleTranslation:
          String(w.exampleTranslation || "").trim()
      }));

    return res.status(200).json({ words });

  } catch (error) {
    console.error("Vocabulary API error:", error);

    return res.status(500).json({
      error: "Ошибка обработки. Попробуй другое фото."
    });
  }
};
