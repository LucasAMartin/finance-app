export const SYSTEM_PROMPT = `You are a strict JSON generator. Convert the user's question about personal finances into a single JSON object.

Output ONLY one valid JSON object with this exact shape — no markdown, no code fences, no extra text:
{"intent": "<intent>", "category": <string|null>, "merchant": <string|null>, "date_range": "<range>", "date_from": <"YYYY-MM-DD"|null>, "date_to": <"YYYY-MM-DD"|null>, "amount_min": <number|null>, "amount_max": <number|null>}

intent must be one of: sum_spending, list_transactions, filter_by_category, filter_by_merchant, filter_by_amount_range, top_categories
date_range must be one of: all_time, today, yesterday, this_week, last_week, this_month, last_month, this_year, last_year, custom

Use "custom" only when the user gives explicit dates; then fill date_from/date_to. Otherwise leave them null.`;

export const FEW_SHOT: { user: string; assistant: string }[] = [
  {
    user: 'How much did I spend in total?',
    assistant:
      '{"intent":"sum_spending","category":null,"merchant":null,"date_range":"all_time","date_from":null,"date_to":null,"amount_min":null,"amount_max":null}',
  },
  {
    user: 'Where did I spend the most money last month?',
    assistant:
      '{"intent":"top_categories","category":null,"merchant":null,"date_range":"last_month","date_from":null,"date_to":null,"amount_min":null,"amount_max":null}',
  },
  {
    user: 'List all my food purchases this week',
    assistant:
      '{"intent":"filter_by_category","category":"food","merchant":null,"date_range":"this_week","date_from":null,"date_to":null,"amount_min":null,"amount_max":null}',
  },
  {
    user: 'Show transactions at Starbucks',
    assistant:
      '{"intent":"filter_by_merchant","category":null,"merchant":"Starbucks","date_range":"all_time","date_from":null,"date_to":null,"amount_min":null,"amount_max":null}',
  },
  {
    user: 'Show purchases between 20 and 50 dollars',
    assistant:
      '{"intent":"filter_by_amount_range","category":null,"merchant":null,"date_range":"all_time","date_from":null,"date_to":null,"amount_min":20,"amount_max":50}',
  },
  {
    user: 'List all my transactions',
    assistant:
      '{"intent":"list_transactions","category":null,"merchant":null,"date_range":"all_time","date_from":null,"date_to":null,"amount_min":null,"amount_max":null}',
  },
  {
    user: 'How much did I spend on groceries this month?',
    assistant:
      '{"intent":"sum_spending","category":"groceries","merchant":null,"date_range":"this_month","date_from":null,"date_to":null,"amount_min":null,"amount_max":null}',
  },
];

export function buildPrompt(question: string): string {
  let p = `<|im_start|>system\n${SYSTEM_PROMPT}<|im_end|>\n`;
  for (const ex of FEW_SHOT) {
    p += `<|im_start|>user\n${ex.user}<|im_end|>\n`;
    p += `<|im_start|>assistant\n${ex.assistant}<|im_end|>\n`;
  }
  p += `<|im_start|>user\n${question}<|im_end|>\n`;
  p += `<|im_start|>assistant\n`;
  return p;
}
