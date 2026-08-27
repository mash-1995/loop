// Lightweight retrieval layer standing in for pgvector / a hosted embeddings
// provider (MongoDB has no first-class vector type outside Atlas Vector Search,
// which needs an Atlas cluster). This module builds a simple bag-of-words
// term-frequency vector per feedback item and ranks by cosine similarity,
// which is enough to power "Ask LOOP" retrieval end-to-end without an extra
// paid service. Swap this out for Atlas Vector Search or a real embeddings
// API by replacing embed() and keeping the same call sites.

const STOPWORDS = new Set([
  'the','a','an','and','or','but','is','are','was','were','be','been','to','of','in','on','for',
  'it','this','that','with','as','at','by','from','i','we','you','they','my','our','your','their',
  'have','has','had','do','does','did','not','so','if','then','than','too','very','can','could',
  'would','should','will','just','about','into','over','after','before','again','more','most',
]);

function tokenize(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t && !STOPWORDS.has(t));
}

// Builds a fixed-length hashed term-frequency vector (256 dims) so every
// document produces a comparable-length vector without keeping a global vocabulary.
const DIMS = 256;

function embed(text) {
  const vec = new Array(DIMS).fill(0);
  const tokens = tokenize(text);
  for (const token of tokens) {
    let hash = 0;
    for (let i = 0; i < token.length; i++) {
      hash = (hash * 31 + token.charCodeAt(i)) >>> 0;
    }
    vec[hash % DIMS] += 1;
  }
  // L2 normalize
  const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0)) || 1;
  return vec.map((v) => v / norm);
}

function cosineSim(a, b) {
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  return dot; // already normalized, so dot product == cosine similarity
}

// Returns the top-K feedback docs (each must already have an `embedding` field)
// most similar to the question.
function retrieveTopK(question, feedbackDocs, k = 8) {
  const qVec = embed(question);
  return feedbackDocs
    .map((doc) => ({ doc, score: cosineSim(qVec, doc.embedding && doc.embedding.length ? doc.embedding : embed(doc.content)) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, k)
    .map((r) => r.doc);
}

module.exports = { embed, retrieveTopK };
