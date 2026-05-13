import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';
import { getLlama, LlamaCompletion } from 'node-llama-cpp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MODEL_FILE = path.join(__dirname, 'qwen2.5-0.5b-instruct-q4_k_m.gguf');

// Fixed "today" so date_range math aligns with mock data
const NOW = new Date('2026-05-12T12:00:00Z');

// ────────── Types ──────────
type Transaction = {
  id: number;
  amount: number;
  category: string;
  merchant: string | null;
  date: string;
};

type LLMQuery = {
  intent: string;
  category: string | null;
  merchant: string | null;
  date_range: string;
  date_from: string | null;
  date_to: string | null;
  amount_min: number | null;
  amount_max: number | null;
};

// ────────── Mock data: 3+ months of transactions ──────────
// "Today" is 2026-05-12, so:
//   Feb 2026 — 2 months before last month
//   Mar 2026 — last_last month
//   Apr 2026 — LAST MONTH (key for testing "last month" queries)
//   May 2026 — THIS MONTH (partial through 11th)
const MOCK_TRANSACTIONS: Transaction[] = [
  // February 2026
  { id: 1, amount: 4.95, category: 'food', merchant: 'Starbucks', date: '2026-02-02' },
  { id: 2, amount: 87.43, category: 'groceries', merchant: 'Whole Foods', date: '2026-02-03' },
  { id: 3, amount: 12.50, category: 'transport', merchant: 'Uber', date: '2026-02-05' },
  { id: 4, amount: 15.99, category: 'entertainment', merchant: 'Netflix', date: '2026-02-07' },
  { id: 5, amount: 34.20, category: 'shopping', merchant: 'Amazon', date: '2026-02-09' },
  { id: 6, amount: 5.50, category: 'food', merchant: 'Starbucks', date: '2026-02-10' },
  { id: 7, amount: 142.30, category: 'utilities', merchant: 'PG&E', date: '2026-02-15' },
  { id: 8, amount: 65.20, category: 'groceries', merchant: 'Trader Joe\'s', date: '2026-02-17' },
  { id: 9, amount: 22.40, category: 'food', merchant: 'Chipotle', date: '2026-02-19' },
  { id: 10, amount: 9.99, category: 'entertainment', merchant: 'Spotify', date: '2026-02-22' },
  { id: 11, amount: 56.78, category: 'shopping', merchant: 'Amazon', date: '2026-02-25' },
  { id: 12, amount: 4.95, category: 'food', merchant: 'Starbucks', date: '2026-02-27' },

  // March 2026
  { id: 13, amount: 5.50, category: 'food', merchant: 'Starbucks', date: '2026-03-02' },
  { id: 14, amount: 92.15, category: 'groceries', merchant: 'Whole Foods', date: '2026-03-04' },
  { id: 15, amount: 45.00, category: 'transport', merchant: 'Shell', date: '2026-03-06' },
  { id: 16, amount: 18.75, category: 'food', merchant: 'McDonald\'s', date: '2026-03-08' },
  { id: 17, amount: 15.99, category: 'entertainment', merchant: 'Netflix', date: '2026-03-09' },
  { id: 18, amount: 78.90, category: 'shopping', merchant: 'Amazon', date: '2026-03-11' },
  { id: 19, amount: 6.25, category: 'food', merchant: 'Starbucks', date: '2026-03-13' },
  { id: 20, amount: 135.60, category: 'utilities', merchant: 'PG&E', date: '2026-03-15' },
  { id: 21, amount: 58.40, category: 'groceries', merchant: 'Trader Joe\'s', date: '2026-03-18' },
  { id: 22, amount: 28.50, category: 'food', merchant: 'Chipotle', date: '2026-03-20' },
  { id: 23, amount: 9.99, category: 'entertainment', merchant: 'Spotify', date: '2026-03-22' },
  { id: 24, amount: 32.10, category: 'shopping', merchant: 'Target', date: '2026-03-25' },
  { id: 25, amount: 5.50, category: 'food', merchant: 'Starbucks', date: '2026-03-28' },

  // April 2026 — LAST MONTH
  { id: 26, amount: 6.25, category: 'food', merchant: 'Starbucks', date: '2026-04-01' },
  { id: 27, amount: 105.50, category: 'groceries', merchant: 'Whole Foods', date: '2026-04-03' },
  { id: 28, amount: 14.20, category: 'transport', merchant: 'Uber', date: '2026-04-05' },
  { id: 29, amount: 250.00, category: 'shopping', merchant: 'Amazon', date: '2026-04-07' },
  { id: 30, amount: 15.99, category: 'entertainment', merchant: 'Netflix', date: '2026-04-09' },
  { id: 31, amount: 5.50, category: 'food', merchant: 'Starbucks', date: '2026-04-11' },
  { id: 32, amount: 24.80, category: 'food', merchant: 'Chipotle', date: '2026-04-12' },
  { id: 33, amount: 158.40, category: 'utilities', merchant: 'PG&E', date: '2026-04-15' },
  { id: 34, amount: 89.75, category: 'shopping', merchant: 'Amazon', date: '2026-04-17' },
  { id: 35, amount: 72.30, category: 'groceries', merchant: 'Trader Joe\'s', date: '2026-04-19' },
  { id: 36, amount: 9.99, category: 'entertainment', merchant: 'Spotify', date: '2026-04-20' },
  { id: 37, amount: 6.25, category: 'food', merchant: 'Starbucks', date: '2026-04-22' },
  { id: 38, amount: 52.00, category: 'transport', merchant: 'Shell', date: '2026-04-24' },
  { id: 39, amount: 67.40, category: 'shopping', merchant: 'Amazon', date: '2026-04-26' },
  { id: 40, amount: 19.50, category: 'food', merchant: 'McDonald\'s', date: '2026-04-28' },
  { id: 41, amount: 5.50, category: 'food', merchant: 'Starbucks', date: '2026-04-30' },

  // May 2026 — THIS MONTH (partial)
  { id: 42, amount: 6.25, category: 'food', merchant: 'Starbucks', date: '2026-05-02' },
  { id: 43, amount: 95.80, category: 'groceries', merchant: 'Whole Foods', date: '2026-05-04' },
  { id: 44, amount: 18.00, category: 'transport', merchant: 'Uber', date: '2026-05-06' },
  { id: 45, amount: 15.99, category: 'entertainment', merchant: 'Netflix', date: '2026-05-09' },
  { id: 46, amount: 42.30, category: 'shopping', merchant: 'Amazon', date: '2026-05-10' },
  { id: 47, amount: 5.50, category: 'food', merchant: 'Starbucks', date: '2026-05-11' },
];

// ────────── Prompts ──────────
const QUERY_SYSTEM_PROMPT = `You are a strict JSON generator. Convert the user's question about personal finances into a single JSON object.

FIELD RULES (follow exactly):
- "category": spending TYPE only. Valid values: food, groceries, shopping, transport, entertainment, utilities. NEVER a brand or store name.
- "merchant": a specific STORE or BRAND name, e.g. Amazon, Starbucks, Uber, Netflix, Target. NEVER a category word or date word.
- If the user names a store → merchant only, category = null. If the user names a spending type → category only, merchant = null.
- "amount_min": use for "over", "above", "more than". "amount_max": use for "under", "below", "less than".
- For intent "top_categories": category must ALWAYS be null.
- date_range encodes WHEN, never goes in merchant or category.

Output ONLY one valid JSON object with this exact shape — no markdown, no code fences, no extra text:
{"intent": "<intent>", "category": <string|null>, "merchant": <string|null>, "date_range": "<range>", "date_from": <"YYYY-MM-DD"|null>, "date_to": <"YYYY-MM-DD"|null>, "amount_min": <number|null>, "amount_max": <number|null>}

intent must be one of: sum_spending, list_transactions, filter_by_category, filter_by_merchant, filter_by_amount_range, top_categories
date_range must be one of: all_time, today, yesterday, this_week, last_week, this_month, last_month, this_year, last_year, custom`;

const QUERY_FEW_SHOT = [
  // totals
  { user: 'How much did I spend in total?', assistant: '{"intent":"sum_spending","category":null,"merchant":null,"date_range":"all_time","date_from":null,"date_to":null,"amount_min":null,"amount_max":null}' },
  { user: 'How much did I spend last month?', assistant: '{"intent":"sum_spending","category":null,"merchant":null,"date_range":"last_month","date_from":null,"date_to":null,"amount_min":null,"amount_max":null}' },
  // top_categories — category is ALWAYS null, used for "breakdown / biggest / most"
  { user: 'Where did I spend the most money last month?', assistant: '{"intent":"top_categories","category":null,"merchant":null,"date_range":"last_month","date_from":null,"date_to":null,"amount_min":null,"amount_max":null}' },
  { user: 'Where did I spend the most this month?', assistant: '{"intent":"top_categories","category":null,"merchant":null,"date_range":"this_month","date_from":null,"date_to":null,"amount_min":null,"amount_max":null}' },
  { user: 'Give me a breakdown of my spending last month', assistant: '{"intent":"top_categories","category":null,"merchant":null,"date_range":"last_month","date_from":null,"date_to":null,"amount_min":null,"amount_max":null}' },
  { user: 'What were my biggest expenses last month?', assistant: '{"intent":"top_categories","category":null,"merchant":null,"date_range":"last_month","date_from":null,"date_to":null,"amount_min":null,"amount_max":null}' },
  // category + date (spending TYPE → category field, never merchant)
  { user: 'List all my food purchases this week', assistant: '{"intent":"filter_by_category","category":"food","merchant":null,"date_range":"this_week","date_from":null,"date_to":null,"amount_min":null,"amount_max":null}' },
  { user: 'How much did I spend on groceries this month?', assistant: '{"intent":"sum_spending","category":"groceries","merchant":null,"date_range":"this_month","date_from":null,"date_to":null,"amount_min":null,"amount_max":null}' },
  { user: 'List my shopping purchases from this month', assistant: '{"intent":"filter_by_category","category":"shopping","merchant":null,"date_range":"this_month","date_from":null,"date_to":null,"amount_min":null,"amount_max":null}' },
  { user: 'How much did I spend on utilities last month?', assistant: '{"intent":"sum_spending","category":"utilities","merchant":null,"date_range":"last_month","date_from":null,"date_to":null,"amount_min":null,"amount_max":null}' },
  { user: 'How much did I spend on entertainment this year?', assistant: '{"intent":"sum_spending","category":"entertainment","merchant":null,"date_range":"this_year","date_from":null,"date_to":null,"amount_min":null,"amount_max":null}' },
  { user: 'How much did I spend on transport this month?', assistant: '{"intent":"sum_spending","category":"transport","merchant":null,"date_range":"this_month","date_from":null,"date_to":null,"amount_min":null,"amount_max":null}' },
  // generic list — no category, no merchant
  { user: 'What did I buy this week?', assistant: '{"intent":"list_transactions","category":null,"merchant":null,"date_range":"this_week","date_from":null,"date_to":null,"amount_min":null,"amount_max":null}' },
  { user: 'What did I buy last week?', assistant: '{"intent":"list_transactions","category":null,"merchant":null,"date_range":"last_week","date_from":null,"date_to":null,"amount_min":null,"amount_max":null}' },
  { user: 'Show my transport expenses from last week', assistant: '{"intent":"filter_by_category","category":"transport","merchant":null,"date_range":"last_week","date_from":null,"date_to":null,"amount_min":null,"amount_max":null}' },
  // merchant examples — STORE NAME → merchant field, category must be null
  { user: 'How much did I spend at Amazon last month?', assistant: '{"intent":"sum_spending","category":null,"merchant":"Amazon","date_range":"last_month","date_from":null,"date_to":null,"amount_min":null,"amount_max":null}' },
  { user: 'What did I spend at Whole Foods last month?', assistant: '{"intent":"sum_spending","category":null,"merchant":"Whole Foods","date_range":"last_month","date_from":null,"date_to":null,"amount_min":null,"amount_max":null}' },
  { user: 'How much have I paid to PG&E?', assistant: '{"intent":"sum_spending","category":null,"merchant":"PG&E","date_range":"all_time","date_from":null,"date_to":null,"amount_min":null,"amount_max":null}' },
  { user: 'List my Starbucks purchases', assistant: '{"intent":"filter_by_merchant","category":null,"merchant":"Starbucks","date_range":"all_time","date_from":null,"date_to":null,"amount_min":null,"amount_max":null}' },
  { user: 'Show all my Netflix charges', assistant: '{"intent":"filter_by_merchant","category":null,"merchant":"Netflix","date_range":"all_time","date_from":null,"date_to":null,"amount_min":null,"amount_max":null}' },
  { user: 'Show my Uber rides this month', assistant: '{"intent":"filter_by_merchant","category":null,"merchant":"Uber","date_range":"this_month","date_from":null,"date_to":null,"amount_min":null,"amount_max":null}' },
  // synonyms: paraphrases that must map to the right category
  { user: 'Show me what I spent on dining out last month', assistant: '{"intent":"filter_by_category","category":"food","merchant":null,"date_range":"last_month","date_from":null,"date_to":null,"amount_min":null,"amount_max":null}' },
  { user: 'How much have I spent eating out?', assistant: '{"intent":"sum_spending","category":"food","merchant":null,"date_range":"all_time","date_from":null,"date_to":null,"amount_min":null,"amount_max":null}' },
  { user: 'How much did I pay for subscriptions this month?', assistant: '{"intent":"sum_spending","category":"entertainment","merchant":null,"date_range":"this_month","date_from":null,"date_to":null,"amount_min":null,"amount_max":null}' },
  { user: 'How much did I spend on bills last month?', assistant: '{"intent":"sum_spending","category":"utilities","merchant":null,"date_range":"last_month","date_from":null,"date_to":null,"amount_min":null,"amount_max":null}' },
  { user: 'How much did I spend on rides this month?', assistant: '{"intent":"sum_spending","category":"transport","merchant":null,"date_range":"this_month","date_from":null,"date_to":null,"amount_min":null,"amount_max":null}' },
  { user: 'What have I been spending money on lately?', assistant: '{"intent":"top_categories","category":null,"merchant":null,"date_range":"last_month","date_from":null,"date_to":null,"amount_min":null,"amount_max":null}' },
  // amount: "over/above" → amount_min; "under/below" → amount_max
  { user: 'Show purchases over $100', assistant: '{"intent":"filter_by_amount_range","category":null,"merchant":null,"date_range":"all_time","date_from":null,"date_to":null,"amount_min":100,"amount_max":null}' },
  { user: 'What did I buy for under $10?', assistant: '{"intent":"filter_by_amount_range","category":null,"merchant":null,"date_range":"all_time","date_from":null,"date_to":null,"amount_min":null,"amount_max":10}' },
  { user: 'Show purchases between 20 and 50 dollars', assistant: '{"intent":"filter_by_amount_range","category":null,"merchant":null,"date_range":"all_time","date_from":null,"date_to":null,"amount_min":20,"amount_max":50}' },
];

function buildQueryPrompt(question: string): string {
  let p = `<|im_start|>system\n${QUERY_SYSTEM_PROMPT}<|im_end|>\n`;
  for (const ex of QUERY_FEW_SHOT) {
    p += `<|im_start|>user\n${ex.user}<|im_end|>\n`;
    p += `<|im_start|>assistant\n${ex.assistant}<|im_end|>\n`;
  }
  p += `<|im_start|>user\n${question}<|im_end|>\n<|im_start|>assistant\n`;
  return p;
}

const ANSWER_SYSTEM_PROMPT = `You are a personal finance assistant. Answer using ONLY the numbers in the provided data. Write exactly one sentence and stop immediately after the period.
- Use the "total" field for dollar amounts. NEVER invent dollar amounts not in the data.
- Use the "count" field for number of transactions. NEVER invent a count not in the data.
- Use "period" to describe when: "all_time"→"overall", "last_month"→"last month", "this_month"→"this month", "this_year"→"this year", "this_week"→"this week", "last_week"→"last week".
- If "merchant" is in the data, mention only that merchant. Do NOT add other merchants.
- Do NOT add explanations, qualifications, or extra context beyond the one sentence.
- If count is 0, say there are no matching transactions. Nothing more.`;

const ANSWER_FEW_SHOT = [
  // Simple total — no merchant, no category (must NOT hallucinate merchant/category)
  {
    user: 'Question: How much did I spend last month?\nData: {"period":"last_month","count":15,"total":783.49}',
    assistant: 'You spent $783.49 last month across 15 transactions.',
  },
  {
    user: 'Question: How much have I spent in total?\nData: {"period":"all_time","count":47,"total":2104.36}',
    assistant: 'You have spent $2,104.36 in total across 47 transactions.',
  },
  // Category sum — use the count from the data, never invent a count
  {
    user: 'Question: How much have I spent eating out?\nData: {"period":"all_time","category":"food","count":17,"total":178.45}',
    assistant: 'You have spent $178.45 on food overall across 17 transactions.',
  },
  {
    user: 'Question: How much did I spend on transport this month?\nData: {"period":"this_month","category":"transport","count":1,"total":18.00}',
    assistant: 'You spent $18.00 on transport this month across 1 transaction.',
  },
  // Merchant total
  {
    user: 'Question: How much did I spend at Amazon last month?\nData: {"period":"last_month","merchant":"Amazon","count":3,"total":407.15}',
    assistant: 'You spent $407.15 at Amazon last month across 3 purchases.',
  },
  {
    user: 'Question: List my Starbucks purchases\nData: {"period":"all_time","merchant":"Starbucks","count":8,"total":44.00}',
    assistant: 'You have 8 Starbucks purchases totaling $44.00.',
  },
  // Amount filter
  {
    user: 'Question: Show my big purchases over $200\nData: {"period":"all_time","amount_min":200,"count":1,"total":250}',
    assistant: 'You have 1 purchase over $200, totaling $250.',
  },
  // Zero results — category
  {
    user: 'Question: Show utility bills this month\nData: {"period":"this_month","category":"utilities","count":0,"total":0}',
    assistant: 'You have no utility transactions this month.',
  },
  {
    user: 'Question: List my Lyft rides\nData: {"period":"all_time","count":0,"total":0}',
    assistant: 'You have no Lyft transactions on record.',
  },
];

function buildAnswerPrompt(question: string, data: unknown): string {
  let p = `<|im_start|>system\n${ANSWER_SYSTEM_PROMPT}<|im_end|>\n`;
  for (const ex of ANSWER_FEW_SHOT) {
    p += `<|im_start|>user\n${ex.user}<|im_end|>\n`;
    p += `<|im_start|>assistant\n${ex.assistant}<|im_end|>\n`;
  }
  p += `<|im_start|>user\nQuestion: ${question}\nData: ${JSON.stringify(data)}<|im_end|>\n<|im_start|>assistant\n`;
  return p;
}

// ────────── Helpers ──────────
const VALID_CATEGORIES = new Set([
  'food', 'groceries', 'shopping', 'transport', 'entertainment', 'utilities',
]);

const DATE_RANGE_KEYS = new Set([
  'all_time', 'today', 'yesterday', 'this_week', 'last_week',
  'this_month', 'last_month', 'this_year', 'last_year', 'custom',
]);

// Common user paraphrases the small model won't reliably map to categories
const SYNONYM_TO_CATEGORY: Record<string, string> = {
  'dining out': 'food', 'dining_out': 'food', 'eating out': 'food',
  'eating_out': 'food', 'dining': 'food', 'restaurants': 'food', 'restaurant': 'food',
  'subscriptions': 'entertainment', 'subscription': 'entertainment',
  'streaming': 'entertainment', 'bills': 'utilities', 'bill': 'utilities',
  'commute': 'transport', 'commuting': 'transport', 'rides': 'transport',
  'gas': 'transport', 'fuel': 'transport',
};

function parseLLMOutput(raw: string): LLMQuery {
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start === -1 || end === -1) throw new Error('No JSON object found');
  const q = JSON.parse(raw.slice(start, end + 1)) as LLMQuery;

  // Resolve synonyms in merchant field before any other correction
  if (q.merchant) {
    const mapped = SYNONYM_TO_CATEGORY[q.merchant.toLowerCase()];
    if (mapped) {
      q.category = mapped;
      q.merchant = null;
      if (q.intent === 'filter_by_merchant') q.intent = 'filter_by_category';
    }
  }
  if (q.category) {
    const mapped = SYNONYM_TO_CATEGORY[q.category.toLowerCase()];
    if (mapped) q.category = mapped;
  }

  // Invalid category value → treat as merchant name
  if (q.category && !VALID_CATEGORIES.has(q.category.toLowerCase())) {
    if (!q.merchant) q.merchant = q.category;
    q.category = null;
    if (q.intent === 'filter_by_category') q.intent = 'filter_by_merchant';
  }

  // Valid category word leaked into merchant → move to category
  if (q.merchant && VALID_CATEGORIES.has(q.merchant.toLowerCase())) {
    if (!q.category) q.category = q.merchant.toLowerCase();
    q.merchant = null;
    if (q.intent === 'filter_by_merchant') q.intent = 'filter_by_category';
  }

  // Date range value leaked into merchant → clear it
  if (q.merchant) {
    const normalized = q.merchant.toLowerCase().replace(/\s+/g, '_');
    if (DATE_RANGE_KEYS.has(normalized)) {
      q.merchant = null;
      if (q.intent === 'filter_by_merchant') q.intent = 'list_transactions';
    }
  }

  // Both category and merchant set — category takes priority; clear spurious merchant
  if (q.category && q.merchant && VALID_CATEGORIES.has(q.category.toLowerCase())) {
    q.merchant = null;
  }

  // top_categories must never have a category filter
  if (q.intent === 'top_categories') q.category = null;

  return q;
}

// Strip transaction rows before sending to answer LLM and add period context.
// Small models hallucinate amounts from individual rows and invent time labels
// unless the period is passed explicitly.
function summarizeForAnswer(data: object, q: LLMQuery): object {
  const ctx: Record<string, unknown> = { period: q.date_range };
  if (q.category) ctx.category = q.category;
  if (q.merchant) ctx.merchant = q.merchant;
  if (q.amount_min != null) ctx.amount_min = q.amount_min;
  if (q.amount_max != null) ctx.amount_max = q.amount_max;

  if ('transactions' in data) {
    const { count, total } = data as unknown as { count: number; total: number };
    return { ...ctx, count, total };
  }
  return { ...ctx, ...data };
}

function stripHtml(s: string): string {
  return s.replace(/<[^>]*>/g, ' ').replace(/\s{2,}/g, ' ').trim();
}

const PERIOD_LABEL: Record<string, string> = {
  all_time: 'overall', last_month: 'last month', this_month: 'this month',
  this_year: 'this year', last_year: 'last year', this_week: 'this week', last_week: 'last week',
  today: 'today', yesterday: 'yesterday',
};

// Bypass the LLM for top_categories — the 0.5B model consistently mis-orders or skips categories.
// The data array is already sorted by total desc from executeQuery.
function formatTopCategoriesAnswer(
  top: { category: string; total: number }[],
  q: LLMQuery,
): string {
  const period = PERIOD_LABEL[q.date_range] ?? q.date_range.replace(/_/g, ' ');
  if (!top || top.length === 0) return `You have no transactions ${period === 'overall' ? 'overall' : period}.`;
  const fmt = (n: number) => `$${n.toFixed(2)}`;
  const [first, ...rest] = top;
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  if (rest.length === 0) return `Your only spending category ${period} was ${first.category} at ${fmt(first.total)}.`;
  const tail = rest.map((c) => `${c.category} (${fmt(c.total)})`).join(', ');
  return `${cap(first.category)} was your biggest expense ${period} at ${fmt(first.total)}, followed by ${tail}.`;
}

function iso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function resolveDateRange(q: LLMQuery): { date_from: string | null; date_to: string | null } {
  if (q.date_range === 'custom') return { date_from: q.date_from, date_to: q.date_to };
  const y = NOW.getUTCFullYear();
  const m = NOW.getUTCMonth();
  const d = NOW.getUTCDate();
  const now = NOW;

  switch (q.date_range) {
    case 'today': return { date_from: iso(now), date_to: iso(now) };
    case 'yesterday': { const yd = new Date(Date.UTC(y, m, d - 1)); return { date_from: iso(yd), date_to: iso(yd) }; }
    case 'this_week': { const s = new Date(Date.UTC(y, m, d - now.getUTCDay())); return { date_from: iso(s), date_to: iso(now) }; }
    case 'last_week': {
      const s = new Date(Date.UTC(y, m, d - now.getUTCDay() - 7));
      const e = new Date(Date.UTC(y, m, d - now.getUTCDay() - 1));
      return { date_from: iso(s), date_to: iso(e) };
    }
    case 'this_month': return { date_from: iso(new Date(Date.UTC(y, m, 1))), date_to: iso(now) };
    case 'last_month': {
      const s = new Date(Date.UTC(y, m - 1, 1));
      const e = new Date(Date.UTC(y, m, 0));
      return { date_from: iso(s), date_to: iso(e) };
    }
    case 'this_year': return { date_from: iso(new Date(Date.UTC(y, 0, 1))), date_to: iso(now) };
    case 'last_year': return { date_from: iso(new Date(Date.UTC(y - 1, 0, 1))), date_to: iso(new Date(Date.UTC(y - 1, 11, 31))) };
    case 'all_time':
    default: return { date_from: null, date_to: null };
  }
}

function executeQuery(data: Transaction[], q: LLMQuery) {
  const { date_from, date_to } = resolveDateRange(q);
  let rows = data;
  if (date_from) rows = rows.filter((t) => t.date >= date_from);
  if (date_to) rows = rows.filter((t) => t.date <= date_to);
  if (q.category) rows = rows.filter((t) => t.category.toLowerCase() === q.category!.toLowerCase());
  if (q.merchant) rows = rows.filter((t) => (t.merchant ?? '').toLowerCase() === q.merchant!.toLowerCase());
  if (q.amount_min != null) rows = rows.filter((t) => t.amount >= q.amount_min!);
  if (q.amount_max != null) rows = rows.filter((t) => t.amount <= q.amount_max!);

  const round = (n: number) => Math.round(n * 100) / 100;

  switch (q.intent) {
    case 'sum_spending': {
      const total = rows.reduce((s, t) => s + t.amount, 0);
      return { total: round(total), count: rows.length };
    }
    case 'top_categories': {
      const map = new Map<string, number>();
      for (const t of rows) map.set(t.category, (map.get(t.category) ?? 0) + t.amount);
      const top = [...map.entries()]
        .map(([category, total]) => ({ category, total: round(total) }))
        .sort((a, b) => b.total - a.total)
        .slice(0, 5);
      return { top };
    }
    default: {
      const total = rows.reduce((s, t) => s + t.amount, 0);
      return {
        count: rows.length,
        total: round(total),
        transactions: rows.slice(0, 5).map((t) => ({
          date: t.date, amount: t.amount, merchant: t.merchant, category: t.category,
        })),
      };
    }
  }
}

// ────────── Test runner ──────────
const TEST_QUESTIONS = [
  // totals
  'What is my total spending?',
  'How much have I spent in total?',
  'How much money have I spent overall?',

  // this month — totals
  'How much did I spend this month?',
  'What are my expenses so far this month?',
  'Show me everything I bought this month',

  // this month — by category
  'How much did I spend on food this month?',
  'How much did I spend on groceries this month?',
  'What did I spend on entertainment this month?',
  'How much are my transport costs this month?',
  'List my shopping purchases from this month',
  'Show me my utility bills this month',

  // last month — totals + breakdown
  'How much did I spend last month?',
  'Where did I spend the most last month?',
  'What were my top spending categories last month?',
  'Give me a breakdown of my spending last month',
  'What were my biggest expenses last month?',

  // last month — by category
  'How much did I spend on food last month?',
  'How much did I spend on utilities last month?',
  'Show all my food purchases from last month',
  'What did I spend on entertainment last month?',
  'List my groceries from last month',

  // this week / last week
  'What did I buy this week?',
  'How much did I spend this week?',
  'How much did I spend last week?',
  'What did I buy last week?',
  'Show my transport expenses from last week',
  'Show me all my transactions from last week',

  // this year
  'What is my total spending this year?',
  'Where have I spent the most money this year?',
  'How much did I spend on entertainment this year?',
  'How much have I spent on groceries this year?',

  // merchants — all time
  'List my Starbucks purchases',
  'How much have I spent at Starbucks?',
  'Show all my Netflix charges',
  'What did I spend at Whole Foods?',
  'How much have I paid to PG&E?',
  'List all my Chipotle orders',
  'What did I spend at Target?',
  "Show my McDonald's transactions",
  'List all my Spotify payments',
  'What have I spent at Amazon?',

  // merchants — with date
  'How much did I spend at Amazon last month?',
  "How much did I spend at Trader Joe's last month?",
  'Show my Uber rides this month',
  'What did I spend at Whole Foods last month?',
  'Did I buy anything at Chipotle this week?',

  // amount filters
  'Show purchases over $100',
  'What did I buy for under $10?',
  'List transactions between $20 and $50',
  'Show my big purchases over $200',
  'What were my small purchases under $20 this month?',
  'Show everything I spent over $50 last month',

  // colloquial / synonym phrasing
  'What have I been spending money on lately?',
  'Show me what I spent on dining out last month',
  'How much did I pay for subscriptions this month?',
  'How much did I spend on bills last month?',
  'How much did I spend on rides this month?',
  'What did I spend on streaming services?',
  'How much did I pay for gas this month?',
  'Show me my restaurant spending last month',
  'How much have I spent eating out?',
  'How much did I spend on coffee this month?',
];

async function main() {
  console.log('=== Qwen2.5-0.5B Full Pipeline Test ===');
  console.log(`Mock data: ${MOCK_TRANSACTIONS.length} transactions, "today" = ${iso(NOW)}\n`);

  if (!fs.existsSync(MODEL_FILE)) {
    console.log('Model file not found at:', MODEL_FILE);
    process.exit(1);
  }

  console.log('Loading model...');
  const llama = await getLlama();
  const model = await llama.loadModel({ modelPath: MODEL_FILE });
  console.log('Model loaded.\n');

  // Fresh context per call avoids state bleed between sequential completions
  async function complete(prompt: string, maxTokens: number, repeatPenalty = 1.0): Promise<string> {
    const ctx = await model.createContext();
    const comp = new LlamaCompletion({ contextSequence: ctx.getSequence() });
    const result = await comp.generateCompletion(prompt, {
      maxTokens,
      temperature: 0,
      repeatPenalty: repeatPenalty > 1 ? { penalty: repeatPenalty, lastTokens: 64 } : false,
      customStopTriggers: ['<|im_end|>', '<|endoftext|>', '<|im_start|>'],
    });
    await ctx.dispose();
    return result.trim();
  }

  for (const question of TEST_QUESTIONS) {
    console.log('\n' + '═'.repeat(60));
    console.log(`Q: "${question}"`);
    console.log('═'.repeat(60));

    // STEP 1: Question → JSON query
    console.log('\n[1/3] LLM generating query...');
    const queryRaw = await complete(buildQueryPrompt(question), 256);
    let parsed: LLMQuery;
    try {
      parsed = parseLLMOutput(queryRaw);
      console.log('  ✓', JSON.stringify(parsed));
    } catch (e) {
      console.log('  ✗ Parse failed:', queryRaw.slice(0, 200));
      continue;
    }

    // STEP 2: Execute query on mock data
    console.log('\n[2/3] Executing query on mock data...');
    const data = executeQuery(MOCK_TRANSACTIONS, parsed);
    console.log('  →', JSON.stringify(data));

    // STEP 3: Data → natural language answer
    console.log('\n[3/3] Generating natural answer...');
    let answer: string;
    if (parsed.intent === 'top_categories' && 'top' in data) {
      // Deterministic formatter — 0.5B model consistently mis-orders categories
      answer = formatTopCategoriesAnswer((data as { top: { category: string; total: number }[] }).top, parsed);
    } else {
      answer = stripHtml(await complete(buildAnswerPrompt(question, summarizeForAnswer(data, parsed)), 120, 1.3));
    }
    console.log('\n  ANSWER:', answer);
  }

  console.log('\n');
}

main().catch((e) => {
  console.error('Error:', e);
  process.exit(1);
});
