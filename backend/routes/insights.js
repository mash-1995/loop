const express = require('express');
const { z } = require('zod');

const prisma = require('../lib/prisma');
const { requireAuth } = require('../middleware/auth');
const { answerFromFeedback } = require('../services/aiService');
const { retrieveTopK } = require('../services/embeddingService');

const router = express.Router();
router.use(requireAuth);

const askSchema = z.object({ question: z.string().min(3) });

// POST /api/insights/ask - AI3 Ask LOOP (retrieve, then answer)
router.post('/ask', async (req, res, next) => {
  try {
    const { question } = askSchema.parse(req.body);

    // Retrieval step - only ever pulls from this workspace's own feedback
    const candidates = await prisma.feedback.findMany({
      where: { workspaceId: req.user.workspaceId },
      select: { id: true, content: true, channel: true, sentiment: true, embedding: true },
      take: 1000, // cap for a lightweight in-memory rank; fine at intern-project scale
    });

    if (candidates.length === 0) {
      return res.json({
        answer: 'There is no feedback in this workspace yet, so I have nothing to answer from.',
        sources: [],
      });
    }

    const topK = retrieveTopK(question, candidates, 8);

    // Answer step - grounded strictly in the retrieved items
    const answer = await answerFromFeedback(question, topK);

    res.json({
      answer,
      sources: topK.map((doc) => ({ id: doc.id, content: doc.content, channel: doc.channel, sentiment: doc.sentiment })),
    });
  } catch (err) {
    if (err.name === 'ZodError') {
      err.status = 400;
      err.publicMessage = 'Please ask a real question.';
    }
    next(err);
  }
});

module.exports = router;
