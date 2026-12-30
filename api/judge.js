
module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res.status(405).json({ why: "Method not allowed" });
  }

  try {
    const { cur, word, hint } = req.body || {};

    if (
      typeof cur !== "string" ||
      cur.length > 40 ||
      (word !== undefined &&
        (typeof word !== "string" || word.length > 40))
    ) {
      return res.status(400).json({ why: "Invalid input" });
    }

    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return res.status(500).json({ why: "API key is missing" });
    }

    const prompt = hint
      ? `Game: What Beats It?

Current creature: ${JSON.stringify(cur)}

Give one short hint for a living creature that could defeat it.
Do not reveal the answer.

Return ONLY JSON:
{"why":"short hint"}`
      : `Game: What Beats It?

Current creature: ${JSON.stringify(cur)}
Player answer: ${JSON.stringify(word)}

RULES:
- Only living creatures are allowed.
- Humans, animals, birds, reptiles, insects, marine animals and dinosaurs are allowed.
- Reject objects, weapons, machines, plants, fictional characters and non-living things.
- Compare one healthy adult creature against one healthy adult creature.
- Assume a direct one-on-one encounter in a neutral natural setting.
- No tools, weapons or outside help.
- Consider size, strength, speed, natural weapons and defensive abilities.
- Bigger does not automatically mean stronger.
- Use realistic biological abilities only.
- If the answer cannot realistically defeat the current creature, return false.
- If the matchup is too uncertain, return false.
- Keep explanations under 12 words.
- Judge quickly and consistently.

Examples:
Human -> Tiger: true
Tiger -> Elephant: false
Crocodile -> Human: true
Human -> Ant: true
Cat -> Dog: depends on size and breed; if unclear, false.

Return ONLY valid JSON:
{
  "win": true,
  "emoji": "one suitable emoji",
  "why": "short explanation"
}`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);

    try {
      const response = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=" +
          encodeURIComponent(apiKey),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            contents: [
              {
                parts: [{ text: prompt }]
              }
            ],
            generationConfig: {
              temperature: 0.1,
              maxOutputTokens: 120
            }
          }),
          signal: controller.signal
        }
      );

      if (!response.ok) {
        return res.status(502).json({
          why: "AI service unavailable. Try again."
        });
      }

      const data = await response.json();

      const raw =
        data.candidates?.[0]?.content?.parts?.[0]?.text || "";

      const cleaned = raw
        .replace(/```json/gi, "")
        .replace(/```/g, "")
        .trim();

      const result = JSON.parse(cleaned);

      if (hint) {
        return res.status(200).json({
          why: String(result.why || "Think of a stronger creature.")
        });
      }

      if (typeof result.win !== "boolean") {
        throw new Error("Invalid AI response");
      }

      return res.status(200).json({
        win: result.win,
        emoji: String(result.emoji || "🐾"),
        why: String(result.why || "Try another creature.")
      });
    } finally {
      clearTimeout(timeout);
    }
  } catch (error) {
    return res.status(500).json({
      why: "Something went wrong. Please try again."
    });
  }
};
