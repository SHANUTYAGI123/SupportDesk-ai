import Groq from "groq-sdk";

const analyzeWithGemini = async (ticket) => {
  const prompt = `You are an expert AI assistant that processes technical support tickets.
Analyze this support ticket and return ONLY a valid raw JSON object (no markdown, no code fences) matching this structure:
{
  "summary": "Short summary of the ticket",
  "priority": "low | medium | high",
  "helpfulNotes": "Here are useful tips...",
  "relatedSkills": ["React", "Node.js"]
}

Ticket:
- Title: ${ticket.title}
- Description: ${ticket.description}`;

  const models = [
    "gemini-3.5-flash-lite",
    "gemini-3.8-flash",
    "gemini-3.6-flash",
    "gemini-3.7-flash",
  ];

  let lastError;
  for (const model of models) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${process.env.GEMINI_API_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: "application/json" },
        }),
        signal: AbortSignal.timeout(8000),
      }
    );

    const data = await res.json();
    if (res.ok) {
      const raw = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
      if (!raw) return null;
      const cleaned = raw.replace(/```json\s*|```/g, "").trim();
      return JSON.parse(cleaned);
    }

    lastError = new Error(data.error?.message || `Gemini API error (${res.status})`);
    if (res.status !== 503 && res.status !== 429) {
      throw lastError;
    }
  }

  throw lastError;
};

const analyzeTicket = async (ticket) => {
  if (!process.env.GROQ_API_KEY) {
    if (process.env.GEMINI_API_KEY) {
      try {
        return await analyzeWithGemini(ticket);
      } catch (err) {
        console.error("❌ Failed Gemini fallback AI analysis:", err.message);
        return null;
      }
    }
    console.warn("⚠️ GROQ_API_KEY and GEMINI_API_KEY are missing. Skipping AI analysis and falling back to defaults.");
    return null;
  }

  const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
  
  const systemPrompt = `You are an expert AI assistant that processes technical support tickets.
Your job is to:
1. Summarize the issue.
2. Estimate its priority (low, medium, high).
3. Provide helpful notes and resource links for human moderators.
4. List relevant technical skills required.

IMPORTANT:
- Respond ONLY with valid raw JSON.
- Do NOT include markdown, code fences, comments, or extra formatting.`;

  const userPrompt = `
Analyze this support ticket and return ONLY a JSON object exactly matching this structure:

{
  "summary": "Short summary of the ticket",
  "priority": "high",
  "helpfulNotes": "Here are useful tips...",
  "relatedSkills": ["React", "Node.js"]
}

Ticket:
- Title: ${ticket.title}
- Description: ${ticket.description}
`;

  try {
    const chatCompletion = await groq.chat.completions.create({
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt }
      ],
      model: "openai/gpt-oss-120b",
      response_format: { type: "json_object" },
    });

    const raw = chatCompletion.choices[0]?.message?.content || "";
    console.log("Raw AI response:", raw);

    if (!raw) {
      console.warn("⚠️ AI returned empty response");
      return null;
    }

    // Strip code fences just in case, though response_format should prevent them
    const cleaned = raw.replace(/```json\s*|```/g, "").trim();
    return JSON.parse(cleaned);
  } catch (err) {
    console.error("❌ Groq AI analysis failed:", err.message);
    if (process.env.GEMINI_API_KEY) {
      try {
        return await analyzeWithGemini(ticket);
      } catch (geminiErr) {
        console.error("❌ Failed Gemini fallback AI analysis:", geminiErr.message);
      }
    }
    return null;
  }
};

export default analyzeTicket;
