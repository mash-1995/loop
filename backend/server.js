require('dotenv').config();
const express = require('express');
const cors = require('cors');
const prisma = require('./lib/prisma');

const authRoutes = require('./routes/auth');
const feedbackRoutes = require('./routes/feedback');
const themeRoutes = require('./routes/themes');
const insightRoutes = require('./routes/insights');
const reportRoutes = require('./routes/reports');
const workspaceRoutes = require('./routes/workspace');

const app = express();

app.use(cors({ origin: process.env.CLIENT_URL || '*', credentials: true }));
app.use(express.json({ limit: '5mb' }));

app.get('/api/health', (req, res) => res.json({ ok: true, service: 'LOOP API' }));

app.use('/api/auth', authRoutes);
app.use('/api/feedback', feedbackRoutes);
app.use('/api/themes', themeRoutes);
app.use('/api/insights', insightRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/workspace', workspaceRoutes);

// Centralized error handler - never leak stack traces to the client
app.use((err, req, res, next) => {
  console.error(err);
  const status = err.status || 500;
  res.status(status).json({ error: err.publicMessage || 'Something went wrong.' });
});

const PORT = process.env.PORT || 5000;

async function start() {
  try {
    await prisma.$connect();
    console.log('PostgreSQL connected (via Prisma)');
    const server = app.listen(PORT, '0.0.0.0', () => console.log(`LOOP API listening on port ${PORT}`));

    const shutdown = async () => {
      console.log('Shutting down...');
      await prisma.$disconnect();
      server.close(() => process.exit(0));
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (err) {
    console.error('Database connection failed', err);
    process.exit(1);
  }
}

start();
