const { parse } = require('csv-parse/sync');

// Expects columns: content, channel, customer_label, created_at (per Appendix A)
// Returns { rows, errors } - errors capture the row number and reason so the
// caller can report "N imported / N failed" per the acceptance criteria.
function parseFeedbackCsv(buffer) {
  const rows = [];
  const errors = [];

  let records;
  try {
    records = parse(buffer, { columns: true, skip_empty_lines: true, trim: true });
  } catch (err) {
    return { rows: [], errors: [{ row: 0, reason: `Could not parse CSV: ${err.message}` }] };
  }

  const validChannels = ['support_ticket', 'app_store_review', 'nps_survey', 'sales_call_note', 'community_post', 'manual'];

  records.forEach((record, idx) => {
    const rowNum = idx + 2; // account for header row, 1-indexed
    const content = (record.content || '').trim();
    const channel = (record.channel || '').trim();

    if (!content) {
      errors.push({ row: rowNum, reason: 'Missing content' });
      return;
    }
    if (!channel || !validChannels.includes(channel)) {
      errors.push({ row: rowNum, reason: `Invalid or missing channel "${channel}"` });
      return;
    }

    rows.push({
      content,
      channel,
      customerLabel: record.customer_label || '',
      createdAt: record.created_at ? new Date(record.created_at) : new Date(),
    });
  });

  return { rows, errors };
}

module.exports = { parseFeedbackCsv };
