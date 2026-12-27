
const Groq = require("groq-sdk");

const groq = new Groq({
  apiKey: process.env.GROQ_API_KEY,
});

const MODEL = process.env.GROQ_MODEL || "openai/gpt-oss-20b";

// Common function to communicate with Groq
const createAIResponse = async (systemPrompt, userPrompt) => {
  const completion = await groq.chat.completions.create({
    model: MODEL,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
    temperature: 0.4,
    max_completion_tokens: 250,
  });

  return completion.choices[0]?.message?.content?.trim() || "";
};

// 1. Generate ball-by-ball cricket commentary
const generateBallCommentary = async (ball) => {
  const prompt = `
    Write one short, exciting cricket commentary line.
    Use ONLY the following ball data. Do not invent match details.

    Batter: ${ball.batter}
    Bowler: ${ball.bowler}
    Runs: ${ball.runs_batter}
    Extras: ${ball.extras}
    Total runs: ${ball.total_runs}
    Wicket: ${ball.is_wicket ? "Yes" : "No"}
    Wicket type: ${ball.wicket_type || "None"}
  `;

  return createAIResponse(
    "You are a professional live cricket commentator. Keep commentary concise and factual.",
    prompt
  );
};

// 2. Moderate fan chat messages
const moderateChat = async (message) => {
  const response = await createAIResponse(
    `You are a cricket fan chat moderator.
     Detect abusive, hateful, threatening, sexually explicit,
     or seriously harassing messages.
     Normal cricket banter and criticism are allowed.
     Reply with only ALLOW or BLOCK.`,
    message
  );

  const decision = response.toUpperCase();

  if (decision.includes("BLOCK")) {
    return { allowed: false, reason: "Message violates chat guidelines" };
  }

  if (decision.includes("ALLOW")) {
    return { allowed: true, reason: null };
  }

  // Fail closed if the AI response is unclear
  throw new Error("Unable to verify chat message");
};

// 3. Answer questions using supplied match data only
const answerMatchQuestion = async (question, matchContext) => {
  const prompt = `
    MATCH DATA:
    ${JSON.stringify(matchContext)}

    FAN QUESTION:
    ${question}

    Answer using ONLY the supplied match data.
    Do not invent scores, players, events, or statistics.
    If the answer is not available in the data, say:
    "I don't have enough match data to answer that yet."
    Keep the answer short and clear.
  `;

  return createAIResponse(
    "You are Krikbuzz Live's cricket assistant. Never invent match facts.",
    prompt
  );
};

module.exports = {
  generateBallCommentary,
  moderateChat,
  answerMatchQuestion,
};
