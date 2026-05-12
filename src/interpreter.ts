import { queryTransactions, Filters, Transaction } from './db';

export type LLMQuery = {
  intent: string;
  category: string | null;
  merchant: string | null;
  date_range: string;
  date_from: string | null;
  date_to: string | null;
  amount_min: number | null;
  amount_max: number | null;
};

export type QueryResult =
  | { type: 'sum'; total: number; rows: Transaction[] }
  | { type: 'list'; rows: Transaction[] }
  | {
      type: 'top_categories';
      categories: { category: string; total: number }[];
      rows: Transaction[];
    }
  | { type: 'error'; message: string };

function iso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function resolveDateRange(q: LLMQuery): {
  date_from: string | null;
  date_to: string | null;
} {
  if (q.date_range === 'custom') {
    return { date_from: q.date_from, date_to: q.date_to };
  }
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();

  switch (q.date_range) {
    case 'today': {
      const day = iso(now);
      return { date_from: day, date_to: day };
    }
    case 'yesterday': {
      const yd = new Date(y, m, d - 1);
      return { date_from: iso(yd), date_to: iso(yd) };
    }
    case 'this_week': {
      const start = new Date(y, m, d - now.getDay());
      return { date_from: iso(start), date_to: iso(now) };
    }
    case 'last_week': {
      const start = new Date(y, m, d - now.getDay() - 7);
      const end = new Date(y, m, d - now.getDay() - 1);
      return { date_from: iso(start), date_to: iso(end) };
    }
    case 'this_month':
      return { date_from: iso(new Date(y, m, 1)), date_to: iso(now) };
    case 'last_month': {
      const start = new Date(y, m - 1, 1);
      const end = new Date(y, m, 0);
      return { date_from: iso(start), date_to: iso(end) };
    }
    case 'this_year':
      return { date_from: iso(new Date(y, 0, 1)), date_to: iso(now) };
    case 'last_year':
      return {
        date_from: iso(new Date(y - 1, 0, 1)),
        date_to: iso(new Date(y - 1, 11, 31)),
      };
    case 'all_time':
    default:
      return { date_from: null, date_to: null };
  }
}

export function parseLLMOutput(raw: string): LLMQuery {
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start === -1 || end === -1) {
    throw new Error('No JSON object found in LLM output');
  }
  return JSON.parse(raw.slice(start, end + 1)) as LLMQuery;
}

export async function interpretQuery(q: LLMQuery): Promise<QueryResult> {
  const { date_from, date_to } = resolveDateRange(q);
  const filters: Filters = {
    category: q.category,
    merchant: q.merchant,
    date_from,
    date_to,
    amount_min: q.amount_min,
    amount_max: q.amount_max,
  };
  const rows = await queryTransactions(filters);

  switch (q.intent) {
    case 'sum_spending': {
      const total = rows.reduce((s, r) => s + r.amount, 0);
      return { type: 'sum', total, rows };
    }
    case 'top_categories': {
      const map = new Map<string, number>();
      for (const r of rows) {
        map.set(r.category, (map.get(r.category) ?? 0) + r.amount);
      }
      const categories = [...map.entries()]
        .map(([category, total]) => ({ category, total }))
        .sort((a, b) => b.total - a.total);
      return { type: 'top_categories', categories, rows };
    }
    case 'list_transactions':
    case 'filter_by_category':
    case 'filter_by_merchant':
    case 'filter_by_amount_range':
      return { type: 'list', rows };
    default:
      return { type: 'error', message: `Unknown intent: ${q.intent}` };
  }
}
