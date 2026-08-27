require('dotenv').config();
const bcrypt = require('bcryptjs');
const prisma = require('./lib/prisma');
const { embed } = require('./services/embeddingService');

const THEME_LIBRARY = [
  { name: 'Onboarding friction', color: '#EF4444' },
  { name: 'Billing & invoicing', color: '#F59E0B' },
  { name: 'Performance & speed', color: '#3B82F6' },
  { name: 'Mobile experience', color: '#8B5CF6' },
  { name: 'SSO / Security', color: '#10B981' },
  { name: 'Export & reporting', color: '#EC4899' },
  { name: 'Dashboard UX', color: '#6366F1' },
  { name: 'Search quality', color: '#14B8A6' },
];

const CONTENT_LIBRARY = [
  ['Onboarding took forever - I could not figure out how to invite my team.', 'support_ticket', 'NEG', 'Onboarding friction'],
  ['The new dashboard is gorgeous and finally fast. Huge improvement.', 'app_store_review', 'POS', 'Dashboard UX'],
  ['It does the job, but the mobile experience needs work.', 'nps_survey', 'NEU', 'Mobile experience'],
  ['Prospect wants SSO before they will sign - third time this month.', 'sales_call_note', 'NEG', 'SSO / Security'],
  ['Love the new export feature, saved me an hour today.', 'community_post', 'POS', 'Export & reporting'],
  ['Billing page keeps timing out when I try to download an invoice.', 'support_ticket', 'NEG', 'Billing & invoicing'],
  ['Search is really slow once we hit a few thousand items.', 'support_ticket', 'NEG', 'Search quality'],
  ['Really happy with how quickly the team responded to my ticket.', 'nps_survey', 'POS', 'Onboarding friction'],
  ['Crashes on launch since the last update on iOS, please fix.', 'app_store_review', 'NEG', 'Mobile experience'],
  ['Would love a dark mode option for the dashboard.', 'community_post', 'NEU', 'Dashboard UX'],
  ['Invoice PDF export is broken for workspaces with special characters in the name.', 'support_ticket', 'NEG', 'Export & reporting'],
  ['The onboarding checklist is great, wish it covered SSO setup too.', 'nps_survey', 'NEU', 'Onboarding friction'],
  ['Dashboard takes 8+ seconds to load with a large dataset.', 'support_ticket', 'NEG', 'Performance & speed'],
  ['Sales team keeps hearing that SAML SSO is a blocker for enterprise deals.', 'sales_call_note', 'NEG', 'SSO / Security'],
  ['App store review: five stars, does exactly what we need.', 'app_store_review', 'POS', 'Dashboard UX'],
  ['Reporting exports are clean and easy to share with leadership.', 'community_post', 'POS', 'Export & reporting'],
  ['Mobile app is missing half the filters that the web app has.', 'app_store_review', 'NEU', 'Mobile experience'],
  ['Search returns irrelevant results when I search by customer name.', 'support_ticket', 'NEG', 'Search quality'],
  ['Great onboarding call, the rep was super helpful getting us set up.', 'sales_call_note', 'POS', 'Onboarding friction'],
  ['Billing dashboard does not reflect our annual plan discount correctly.', 'support_ticket', 'NEG', 'Billing & invoicing'],
];

function randomDateWithinDays(days) {
  const now = Date.now();
  const past = now - Math.random() * days * 24 * 60 * 60 * 1000;
  return new Date(past);
}

async function run() {
  console.log('Wiping demo data...');
  // Order matters for foreign keys: children before parents.
  await prisma.feedbackTheme.deleteMany({});
  await prisma.feedback.deleteMany({});
  await prisma.theme.deleteMany({});
  await prisma.report.deleteMany({});
  await prisma.user.deleteMany({});
  await prisma.workspace.deleteMany({});

  const workspace = await prisma.workspace.create({ data: { name: 'Acme Demo Co' } });

  const passwordHash = await bcrypt.hash('Password123!', 10);
  const admin = await prisma.user.create({
    data: { name: 'Ada Admin', email: 'admin@acmedemo.com', passwordHash, role: 'ADMIN', workspaceId: workspace.id },
  });
  const analyst = await prisma.user.create({
    data: { name: 'Alex Analyst', email: 'analyst@acmedemo.com', passwordHash, role: 'ANALYST', workspaceId: workspace.id },
  });
  const viewer = await prisma.user.create({
    data: { name: 'Vic Viewer', email: 'viewer@acmedemo.com', passwordHash, role: 'VIEWER', workspaceId: workspace.id },
  });

  const themeDocs = {};
  for (const t of THEME_LIBRARY) {
    themeDocs[t.name] = await prisma.theme.create({ data: { workspaceId: workspace.id, ...t } });
  }

  console.log('Seeding ~130 feedback items...');
  for (let i = 0; i < 130; i++) {
    const [content, channel, sentiment, themeName] = CONTENT_LIBRARY[i % CONTENT_LIBRARY.length];
    const createdAt = randomDateWithinDays(45);
    const score =
      sentiment === 'POS'
        ? 0.6 + Math.random() * 0.4
        : sentiment === 'NEG'
        ? -(0.6 + Math.random() * 0.4)
        : (Math.random() - 0.5) * 0.4;

    const doc = await prisma.feedback.create({
      data: {
        workspaceId: workspace.id,
        content,
        channel,
        customerLabel: `Customer ${1000 + i}`,
        sentiment,
        sentimentScore: Number(score.toFixed(2)),
        featureArea: themeName,
        classificationRationale: `Seed data classified as ${sentiment} regarding ${themeName}.`,
        status: ['NEW', 'REVIEWED', 'ACTIONED'][i % 3],
        embedding: embed(content),
        createdAt,
        updatedAt: createdAt,
      },
    });

    await prisma.feedbackTheme.create({
      data: { feedbackId: doc.id, themeId: themeDocs[themeName].id, confidence: 0.85 },
    });
  }

  console.log('\nSeed complete!\n');
  console.log('Demo workspace:', workspace.name);
  console.log('Login credentials (all use password: Password123!):');
  console.log('  ADMIN   ->', admin.email);
  console.log('  ANALYST ->', analyst.email);
  console.log('  VIEWER  ->', viewer.email);
}

run()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
