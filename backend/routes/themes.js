const express = require('express');
const prisma = require('../lib/prisma');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

// GET /api/themes - list with counts, for the theme list / filter dropdowns
router.get('/', async (req, res, next) => {
  try {
    const workspaceId = req.user.workspaceId;
    const [themes, counts] = await Promise.all([
      prisma.theme.findMany({ where: { workspaceId }, orderBy: { name: 'asc' } }),
      prisma.feedbackTheme.groupBy({
        by: ['themeId'],
        where: { theme: { workspaceId } },
        _count: { themeId: true },
      }),
    ]);
    const countMap = Object.fromEntries(counts.map((c) => [c.themeId, c._count.themeId]));
    res.json({ themes: themes.map((t) => ({ ...t, count: countMap[t.id] || 0 })) });
  } catch (err) {
    next(err);
  }
});

// AI2 - Trends: theme volume over time, current vs previous period, spike detection
// GET /api/themes/trends?days=30
router.get('/trends', async (req, res, next) => {
  try {
    const workspaceId = req.user.workspaceId;
    const days = Math.min(180, parseInt(req.query.days, 10) || 30);
    const now = new Date();
    const periodStart = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
    const prevPeriodStart = new Date(periodStart.getTime() - days * 24 * 60 * 60 * 1000);

    const [currentCounts, prevCounts, themes, dailyVolumeRows] = await Promise.all([
      prisma.feedbackTheme.groupBy({
        by: ['themeId'],
        where: { theme: { workspaceId }, feedback: { createdAt: { gte: periodStart } } },
        _count: { themeId: true },
      }),
      prisma.feedbackTheme.groupBy({
        by: ['themeId'],
        where: { theme: { workspaceId }, feedback: { createdAt: { gte: prevPeriodStart, lt: periodStart } } },
        _count: { themeId: true },
      }),
      prisma.theme.findMany({ where: { workspaceId } }),
      // Raw SQL for the daily bucket chart - Prisma's query builder has no
      // native date-truncation helper, so this is the cleanest way to get it.
      prisma.$queryRaw`
        SELECT to_char(date_trunc('day', "createdAt"), 'YYYY-MM-DD') AS date, COUNT(*)::int AS count
        FROM "Feedback"
        WHERE "workspaceId" = ${workspaceId} AND "createdAt" >= ${periodStart}
        GROUP BY date
        ORDER BY date ASC
      `,
    ]);

    const currentMap = Object.fromEntries(currentCounts.map((c) => [c.themeId, c._count.themeId]));
    const prevMap = Object.fromEntries(prevCounts.map((c) => [c.themeId, c._count.themeId]));

    const trends = themes
      .map((t) => {
        const current = currentMap[t.id] || 0;
        const previous = prevMap[t.id] || 0;
        const pctChange = previous === 0 ? (current > 0 ? 100 : 0) : Math.round(((current - previous) / previous) * 100);
        return {
          themeId: t.id,
          name: t.name,
          color: t.color,
          current,
          previous,
          pctChange,
          spiking: pctChange >= 40 && current >= 3,
        };
      })
      .sort((a, b) => b.current - a.current);

    res.json({ trends, dailyVolume: dailyVolumeRows.map((r) => ({ date: r.date, count: r.count })) });
  } catch (err) {
    next(err);
  }
});

// GET /api/themes/dashboard-stats - stat cards + sentiment breakdown for the dashboard
router.get('/dashboard-stats', async (req, res, next) => {
  try {
    const workspaceId = req.user.workspaceId;
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const [total, newThisWeek, sentimentBreakdown] = await Promise.all([
      prisma.feedback.count({ where: { workspaceId } }),
      prisma.feedback.count({ where: { workspaceId, createdAt: { gte: weekAgo } } }),
      prisma.feedback.groupBy({ by: ['sentiment'], where: { workspaceId }, _count: { sentiment: true } }),
    ]);

    const sentimentMap = Object.fromEntries(sentimentBreakdown.map((s) => [s.sentiment, s._count.sentiment]));
    const negPct = total ? Math.round(((sentimentMap.NEG || 0) / total) * 100) : 0;

    res.json({
      totalItems: total,
      newThisWeek,
      negativePct: negPct,
      sentimentBreakdown: {
        POS: sentimentMap.POS || 0,
        NEU: sentimentMap.NEU || 0,
        NEG: sentimentMap.NEG || 0,
        UNCLASSIFIED: sentimentMap.UNCLASSIFIED || 0,
      },
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
