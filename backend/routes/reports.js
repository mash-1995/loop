const express = require('express');
const { z } = require('zod');

const prisma = require('../lib/prisma');
const { requireAuth } = require('../middleware/auth');
const { generateReportNarrative } = require('../services/aiService');

const router = express.Router();
router.use(requireAuth);

// Pre-computes the period's hard numbers in code so the AI narrative can never
// hallucinate a figure - it only ever writes prose around numbers we already trust.
async function computeStats(workspaceId, periodStart, periodEnd) {
  const where = { workspaceId, createdAt: { gte: periodStart, lte: periodEnd } };

  const [items, byTheme, bySentiment] = await Promise.all([
    prisma.feedback.findMany({ where, select: { content: true, sentiment: true, channel: true }, take: 500 }),
    prisma.feedbackTheme.groupBy({
      by: ['themeId'],
      where: { feedback: where },
      _count: { themeId: true },
      orderBy: { _count: { themeId: 'desc' } },
      take: 5,
    }),
    prisma.feedback.groupBy({ by: ['sentiment'], where, _count: { sentiment: true } }),
  ]);

  const themeIds = byTheme.map((t) => t.themeId);
  const themeRows = await prisma.theme.findMany({ where: { id: { in: themeIds } }, select: { id: true, name: true } });
  const themeNameMap = Object.fromEntries(themeRows.map((t) => [t.id, t.name]));
  const topThemes = byTheme.map((t) => ({ name: themeNameMap[t.themeId] || 'Unknown', count: t._count.themeId }));

  const total = items.length;
  const sentimentMap = Object.fromEntries(bySentiment.map((s) => [s.sentiment, s._count.sentiment]));
  const negPct = total ? Math.round(((sentimentMap.NEG || 0) / total) * 100) : 0;

  const quotes = items.filter((i) => i.content.length < 220).slice(0, 6).map((i) => i.content);

  return {
    totalItems: total,
    negativePct: negPct,
    sentimentBreakdown: { POS: sentimentMap.POS || 0, NEU: sentimentMap.NEU || 0, NEG: sentimentMap.NEG || 0 },
    topThemes,
    sampleQuotes: quotes,
  };
}

const genSchema = z.object({
  periodStart: z.string(),
  periodEnd: z.string(),
  title: z.string().optional(),
});

// POST /api/reports - AI4 Voice-of-Customer report generation
router.post('/', async (req, res, next) => {
  try {
    const { periodStart, periodEnd, title } = genSchema.parse(req.body);
    const start = new Date(periodStart);
    const end = new Date(periodEnd);

    const stats = await computeStats(req.user.workspaceId, start, end);
    const narrative = await generateReportNarrative(stats);

    const report = await prisma.report.create({
      data: {
        workspaceId: req.user.workspaceId,
        title: title || `Voice of Customer — ${start.toLocaleDateString()} to ${end.toLocaleDateString()}`,
        periodStart: start,
        periodEnd: end,
        contentJson: { stats, narrative },
        generatedById: req.user.id,
      },
    });

    res.status(201).json({ report });
  } catch (err) {
    if (err.name === 'ZodError') {
      err.status = 400;
      err.publicMessage = 'Please provide a valid date range.';
    }
    next(err);
  }
});

// GET /api/reports - list saved reports
router.get('/', async (req, res, next) => {
  try {
    const reports = await prisma.report.findMany({
      where: { workspaceId: req.user.workspaceId },
      orderBy: { createdAt: 'desc' },
      include: { generatedBy: { select: { name: true } } },
    });
    res.json({ reports });
  } catch (err) {
    next(err);
  }
});

// GET /api/reports/:id
router.get('/:id', async (req, res, next) => {
  try {
    const report = await prisma.report.findFirst({
      where: { id: req.params.id, workspaceId: req.user.workspaceId },
      include: { generatedBy: { select: { name: true } } },
    });
    if (!report) {
      const e = new Error('Not found');
      e.status = 404;
      e.publicMessage = 'Report not found.';
      throw e;
    }
    res.json({ report });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
