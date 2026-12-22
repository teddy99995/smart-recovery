const getGeminiApiKeys = () => {
  const keys = [
    import.meta.env.VITE_GEMINI_API_KEY,
    import.meta.env.VITE_GEMINI_API_KEY_BACKUP_1,
    import.meta.env.VITE_GEMINI_API_KEY_BACKUP_2
  ]
    .map((k) => (typeof k === 'string' ? k.trim() : ''))
    .filter(Boolean);
  return [...new Set(keys)];
};

export async function callGeminiAPI(prompt, retries = 3, delay = 1000) {
  const keys = getGeminiApiKeys();
  if (keys.length === 0) {
    throw new Error('尚未設定 Gemini API Key');
  }

  let lastError = null;
  for (const apiKey of keys) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
    let currentDelay = delay;

    for (let i = 0; i < retries; i++) {
      try {
        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
        });

        if (response.ok) {
          const data = await response.json();
          const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (text) return text;
          throw new Error('AI 回傳格式異常');
        }

        if (response.status === 503 || response.status === 429) {
          if (i === retries - 1) {
            lastError = new Error('Google 伺服器持續忙碌中，請稍後再試。');
            break;
          }
          await new Promise((resolve) => setTimeout(resolve, currentDelay));
          currentDelay *= 2;
          continue;
        }

        lastError = new Error(`API 錯誤: ${response.status}`);
        break;
      } catch (error) {
        lastError = error;
        if (i < retries - 1) {
          await new Promise((resolve) => setTimeout(resolve, currentDelay));
          currentDelay *= 2;
        }
      }
    }
  }

  throw lastError || new Error('AI 服務暫時無法使用');
}
