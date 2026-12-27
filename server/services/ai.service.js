
const Groq = require("groq-sdk");

const groq = new Groq({
  apiKey: process.env.GROQ_API_KEY,
});

const MODEL = process.env.GROQ_MODEL || "openai/gpt-oss-20b";

let groqQuotaExhausted = false;

const createAIResponse = async (systemPrompt, userPrompt) => {
  if (groqQuotaExhausted) {
    throw new Error("Groq daily quota exhausted");
  }

  try {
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
  } catch (error) {
    if (
      error.status === 429 ||
      /rate.?limit|requests per day|quota/i.test(error.message || "")
    ) {
      groqQuotaExhausted = true;
      console.error("Groq quota exhausted. AI requests paused.");
    }

    throw error;
  }
};

// Local fallback based only on actual ball data.
const generateLocalCommentary = (ball) => {
  const batter = ball.batter || "The batter";
  const bowler = ball.bowler || "The bowler";
  const runs = Number(ball.runs_batter || 0);
  const extras = Number(ball.extras || 0);
  const total = Number(ball.total_runs || runs + extras);

  if (ball.is_wicket) {
    return `Local live update: WICKET! ${batter} is dismissed by ${bowler}.`;
  }

  if (extras > 0 && runs === 0) {
    return `Local live update: ${bowler} concedes ${extras} extra run(s). Total from the delivery: ${total}.`;
  }

  if (runs === 6) {
    return `Local live update: SIX! ${batter} smashes ${bowler} for six.`;
  }

  if (runs === 4) {
    return `Local live update: FOUR! ${batter} finds the boundary against ${bowler}.`;
  }

  if (total === 0) {
    return `Local live update: Dot ball. ${bowler} keeps ${batter} scoreless.`;
  }

  return `Local live update: ${batter} scores ${total} run(s) off ${bowler}.`;
};

// 1. Ball-by-ball commentary
const generateBallCommentary = async (ball) => {
  const prompt = `
Write one short, exciting cricket commentary line.
Use ONLY this ball data.

Batter: ${ball.batter}
Bowler: ${ball.bowler}
Runs: ${ball.runs_batter}
Extras: ${ball.extras}
Total runs: ${ball.total_runs}
Wicket: ${ball.is_wicket ? "Yes" : "No"}
Wicket type: ${ball.wicket_type || "None"}
  `;

  try {
    return await createAIResponse(
      "You are a professional cricket commentator. Keep commentary concise and factual.",
      prompt
    );
  } catch (error) {
    console.warn("Using local commentary fallback:", error.message);
    return generateLocalCommentary(ball);
  }
};

// 2. Fan chat moderation
const moderateChat = async (message) => {
  const response = await createAIResponse(
    `You are a cricket fan chat moderator.
Detect abusive, hateful, threatening, sexually explicit,
or seriously harassing messages.
Normal cricket banter and criticism are allowed.
Reply with only ALLOW or BLOCK.`,
    message
  );

  const decision = response.trim().toUpperCase();

  if (decision === "BLOCK") {
    return {
      allowed: false,
      reason: "Message violates chat guidelines",
    };
  }

  if (decision === "ALLOW") {
    return {
      allowed: true,
      reason: null,
    };
  }

  throw new Error("Unable to verify chat message");
};

// 3. Match-data-grounded Q&A
const answerMatchQuestion = async (question, matchContext) => {
  const prompt = `
MATCH DATA:
${JSON.stringify(matchContext)}

FAN QUESTION:
${question}

Answer using ONLY the supplied match data.
Never invent scores, players, events, or statistics.
If unavailable, say:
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
