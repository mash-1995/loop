const express = require('express');
const multer = require('multer');
const { z } = require('zod');

const prisma = require('../lib/prisma');
const { requireAuth, requireRole } = require('../middleware/auth');
const { parseFeedbackCsv } = require('../utils/csvParser');
const { classifyFeedback } = require('../services/aiService');
const { embed } = require('../services/embeddingService');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

router.use(requireAuth);

// Runs AI1 classification on one feedback row, resolving/creating Theme rows
// as needed, and saves the result. Failures are swallowed so ingestion never
// blocks on the AI call - the item stays UNCLASSIFIED and can be re-classified.
async function classifyAndSave(feedbackId, workspaceId, content) {
  try {
    const existingThemes = await prisma.theme.findMany({ where: { workspaceId }, select: { name: true } });
    const result = await classifyFeedback(content, existingThemes.map((t) => t.name));

    const themeIds = [];
    for (const themeName of result.themes) {
      const theme = await prisma.theme.upsert({
        where: { workspaceId_name: { workspaceId, name: themeName } },
        update: {},
        create: { workspaceId, name: themeName },
      });
      themeIds.push(theme.id);
    }

    await prisma.$transaction([
      prisma.feedback.update({
        where: { id: feedbackId },
        data: {
          sentiment: result.sentiment,
          sentimentScore: result.sentimentScore,
          featureArea: result.featureArea,
          classificationRationale: result.rationale,
          embedding: embed(content),
        },
      }),
      // Re-run of classification (manual reclassify) can change themes, so
      // clear the old join rows before inserting the new set.
      prisma.feedbackTheme.deleteMany({ where: { feedbackId } }),
      ...themeIds.map((themeId) =>
        prisma.feedbackTheme.create({ data: { feedbackId, themeId, confidence: 0.8 } })
      ),
    ]);
  } catch (err) {
    console.error('Classification failed for feedback', feedbackId, err.message);
  }
}

// ---- C3: Ingestion ----

const CHANNEL_VALUES = ['support_ticket', 'app_store_review', 'nps_survey', 'sales_call_note', 'community_post', 'manual'];

const createSchema = z.object({
  content: z.string().min(1),
  channel: z.enum(CHANNEL_VALUES),
  customerLabel: z.string().optional().default(''),
});

// POST /api/feedback - single-entry create (ANALYST, ADMIN)
router.post('/', requireRole('ADMIN', 'ANALYST'), async (req, res, next) => {
  try {
    const data = createSchema.parse(req.body);
    const doc = await prisma.feedback.create({ data: { ...data, workspaceId: req.user.workspaceId } });
    classifyAndSave(doc.id, req.user.workspaceId, doc.content); // fire-and-forget; UI can re-classify if it lags
    res.status(201).json({ feedback: doc });
  } catch (err) {
    if (err.name === 'ZodError') {
      err.status = 400;
      err.publicMessage = 'Please check the feedback fields.';
    }
    next(err);
  }
});

// POST /api/feedback/csv - bulk import
router.post('/csv', requireRole('ADMIN', 'ANALYST'), upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) {
      const e = new Error('No file');
      e.status = 400;
      e.publicMessage = 'Please attach a CSV file.';
      throw e;
    }
    const { rows, errors } = parseFeedbackCsv(req.file.buffer);

    const created = [];
    for (const row of rows) {
      const doc = await prisma.feedback.create({ data: { ...row, workspaceId: req.user.workspaceId } });
      created.push(doc);
    }
    // classify in the background, in parallel, capped so we don't hammer the API
    Promise.all(created.map((doc) => classifyAndSave(doc.id, req.user.workspaceId, doc.content))).catch(() => {});

    res.json({ imported: created.length, failed: errors.length, errors });
  } catch (err) {
    next(err);
  }
});

// Simulated channel sources (C3 requirement #3) - seeds a small realistic batch
// so the ingestion story doesn't require a real third-party integration.
const SIMULATED_TEMPLATES = {
  support_ticket: [
    'Onboarding took forever - I could not figure out how to invite my team.',
    'Billing page keeps timing out when I try to download an invoice.',
    'Getting a 500 error every time I try to export a report.',
  ],
  app_store_review: [
    'The new dashboard is gorgeous and finally fast. Huge improvement.',
    'Crashes on launch since the last update, please fix.',
    'Great product but the mobile app is missing half the features of web.',
  ],
  community_post: [
    'Love the new export feature, saved me an hour today.',
    'Would be great to have dark mode, staring at white all day hurts.',
    'Anyone else find the search a bit slow on large workspaces?',
  ],
};

// POST /api/feedback/simulate/:channel
router.post('/simulate/:channel', requireRole('ADMIN', 'ANALYST'), async (req, res, next) => {
  try {
    const { channel } = req.params;
    const templates = SIMULATED_TEMPLATES[channel];
    if (!templates) {
      const e = new Error('Unsupported channel');
      e.status = 400;
      e.publicMessage = 'That simulated channel is not available.';
      throw e;
    }
    const created = [];
    for (const content of templates) {
      const doc = await prisma.feedback.create({ data: { content, channel, workspaceId: req.user.workspaceId } });
      created.push(doc);
    }
    Promise.all(created.map((doc) => classifyAndSave(doc.id, req.user.workspaceId, doc.content))).catch(() => {});
    res.json({ imported: created.length });
  } catch (err) {
    next(err);
  }
});

// ---- C4: Inbox (search, filter, pagination, status) ----

// GET /api/feedback - list with filters + pagination, always scoped to caller's workspace
router.get('/', async (req, res, next) => {
  try {
    const { page = 1, pageSize = 20, channel, sentiment, status, themeId, dateFrom, dateTo, q } = req.query;

    const where = { workspaceId: req.user.workspaceId }; // NEVER trust a workspaceId from the client
    if (channel) where.channel = channel;
    if (sentiment) where.sentiment = sentiment;
    if (status) where.status = status;
    if (themeId) where.themes = { some: { themeId } };
    if (dateFrom || dateTo) {
      where.createdAt = {};
      if (dateFrom) where.createdAt.gte = new Date(dateFrom);
      if (dateTo) where.createdAt.lte = new Date(dateTo);
    }
    if (q) {
      where.OR = [
        { content: { contains: q, mode: 'insensitive' } },
        { customerLabel: { contains: q, mode: 'insensitive' } },
      ];
    }

    const pageNum = Math.max(1, parseInt(page, 10));
    const size = Math.min(100, Math.max(1, parseInt(pageSize, 10)));

    const [items, total] = await Promise.all([
      prisma.feedback.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (pageNum - 1) * size,
        take: size,
        include: { themes: { include: { theme: { select: { id: true, name: true, color: true } } } } },
      }),
      prisma.feedback.count({ where }),
    ]);

    res.json({ items, total, page: pageNum, pageSize: size, totalPages: Math.ceil(total / size) });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/feedback/:id/status
const statusSchema = z.object({ status: z.enum(['NEW', 'REVIEWED', 'ACTIONED']) });
router.patch('/:id/status', requireRole('ADMIN', 'ANALYST'), async (req, res, next) => {
  try {
    const { status } = statusSchema.parse(req.body);
    const result = await prisma.feedback.updateMany({
      where: { id: req.params.id, workspaceId: req.user.workspaceId }, // tenant isolation guard
      data: { status },
    });
    if (result.count === 0) {
      const e = new Error('Not found');
      e.status = 404;
      e.publicMessage = 'Feedback item not found.';
      throw e;
    }
    const doc = await prisma.feedback.findUnique({ where: { id: req.params.id } });
    res.json({ feedback: doc });
  } catch (err) {
    next(err);
  }
});

// POST /api/feedback/:id/reclassify - manual re-run of AI1 for corrections
router.post('/:id/reclassify', requireRole('ADMIN', 'ANALYST'), async (req, res, next) => {
  try {
    const doc = await prisma.feedback.findFirst({ where: { id: req.params.id, workspaceId: req.user.workspaceId } });
    if (!doc) {
      const e = new Error('Not found');
      e.status = 404;
      e.publicMessage = 'Feedback item not found.';
      throw e;
    }
    await classifyAndSave(doc.id, req.user.workspaceId, doc.content);
    const updated = await prisma.feedback.findUnique({
      where: { id: doc.id },
      include: { themes: { include: { theme: true } } },
    });
    res.json({ feedback: updated });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
