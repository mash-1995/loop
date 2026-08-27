const Anthropic = require('@anthropic-ai/sdk');
const { z } = require('zod');

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const MODEL = process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-6';

function stripFences(text) {
  return text.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```\s*$/i, '').trim();
}

async function callClaude({ system, messages, maxTokens = 1024 }) {
  const response = await client.messages.create({
    model: MODEL,
    max_tokens: maxTokens,
    system,
    messages,
  });
  return response.content
    .filter((block) => block.type === 'text')
    .map((block) => block.text)
    .join('\n');
}

const classificationSchema = z.object({
  sentiment: z.enum(['POS', 'NEU', 'NEG']),
  sentimentScore: z.number().min(-1).max(1),
  themes: z.array(z.string()).default([]),
  featureArea: z.string().default(''),
  rationale: z.string().default(''),
});

// AI1 - structured classification. Reuses existing theme names so the model
// doesn't invent duplicate themes on every call.
async function classifyFeedback(content, existingThemeNames = []) {
  const system = `You are a customer feedback classification engine for a B2B SaaS product.
Return ONLY valid JSON, no markdown fences, no commentary, matching exactly this schema:
{"sentiment":"POS|NEU|NEG","sentimentScore": number between -1 and 1,"themes": string[] (1-3 short theme names, reuse an existing theme name if it fits),"featureArea": short string,"rationale": one sentence}
Existing themes to reuse when relevant: ${existingThemeNames.join(', ') || '(none yet)'}`;

  const raw = await callClaude({
    system,
    messages: [{ role: 'user', content: `Classify this feedback:\n"""${content}"""` }],
    maxTokens: 400,
  });

  try {
    const parsed = JSON.parse(stripFences(raw));
    return classificationSchema.parse(parsed);
  } catch (err) {
    // one retry with a stricter reminder before giving up and flagging for manual review
    const retryRaw = await callClaude({
      system: system + '\nYour previous response was not valid JSON. Return ONLY the JSON object.',
      messages: [{ role: 'user', content: `Classify this feedback:\n"""${content}"""` }],
      maxTokens: 400,
    });
    const parsed = JSON.parse(stripFences(retryRaw));
    return classificationSchema.parse(parsed);
  }
}

// AI3 - retrieval-grounded Q&A. Caller passes in the already-retrieved feedback items;
// this function never sees the full dataset, only the top-K, and is told to answer
// only from what it's given.
async function answerFromFeedback(question, retrievedItems) {
  const context = retrievedItems
    .map((item, i) => `[${i + 1}] (${item.channel}, ${item.sentiment}) ${item.content}`)
    .join('\n');

  const system = `You are Ask LOOP, a customer-insight assistant. Answer the user's question using ONLY
the numbered feedback items provided below. Cite item numbers like [1], [3] to back up claims.
If the provided feedback does not contain enough information to answer, say so plainly instead of guessing.
Never invent feedback that isn't listed.

FEEDBACK ITEMS:
${context}`;

  const answer = await callClaude({
    system,
    messages: [{ role: 'user', content: question }],
    maxTokens: 700,
  });
  return answer;
}

// AI4 - Voice-of-Customer report narrative. Stats are pre-computed in code (see routes/reports.js)
// so the model writes prose around real numbers instead of inventing figures.
async function generateReportNarrative(stats) {
  const system = `You write concise, professional Voice-of-Customer reports for a Head of Product.
You are given pre-computed statistics as JSON - use ONLY these numbers and quotes, do not invent data.
Return ONLY valid JSON matching:
{"summary": "2-3 sentence executive summary","topThemesNarrative": "short paragraph on top themes and momentum","sentimentNarrative": "short paragraph on sentiment shifts","recommendedActions": ["action 1","action 2","action 3"]}`;

  const raw = await callClaude({
    system,
    messages: [{ role: 'user', content: `Stats:\n${JSON.stringify(stats, null, 2)}` }],
    maxTokens: 900,
  });
  return JSON.parse(stripFences(raw));
}

module.exports = { classifyFeedback, answerFromFeedback, generateReportNarrative };
