import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';
import { getLlama, LlamaCompletion } from 'node-llama-cpp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const MODEL_URL =
  'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf';
const MODEL_FILE = path.join(__dirname, 'qwen2.5-0.5b-instruct-q4_k_m.gguf');

// ────────── Inlined from src/prompt.ts ──────────
const SYSTEM_PROMPT = `You are a strict JSON generator. Convert the user's question about personal finances into a single JSON object.

Output ONLY one valid JSON object with this exact shape — no markdown, no code fences, no extra text:
{"intent": "<intent>", "category": <string|null>, "merchant": <string|null>, "date_range": "<range>", "date_from": <"YYYY-MM-DD"|null>, "date_to": <"YYYY-MM-DD"|null>, "amount_min": <number|null>, "amount_max": <number|null>}

intent must be one of: sum_spending, list_transactions, filter_by_category, filter_by_merchant, filter_by_amount_range, top_categories
date_range must be one of: all_time, today, yesterday, this_week, last_week, this_month, last_month, this_year, last_year, custom

Use "custom" only when the user gives explicit dates; then fill date_from/date_to. Otherwise leave them null.`;

const FEW_SHOT = [
  { user: 'How much did I spend in total?', assistant: '{"intent":"sum_spending","category":null,"merchant":null,"date_range":"all_time","date_from":null,"date_to":null,"amount_min":null,"amount_max":null}' },
  { user: 'Where did I spend the most money last month?', assistant: '{"intent":"top_categories","category":null,"merchant":null,"date_range":"last_month","date_from":null,"date_to":null,"amount_min":null,"amount_max":null}' },
  { user: 'List all my food purchases this week', assistant: '{"intent":"filter_by_category","category":"food","merchant":null,"date_range":"this_week","date_from":null,"date_to":null,"amount_min":null,"amount_max":null}' },
  { user: 'Show transactions at Starbucks', assistant: '{"intent":"filter_by_merchant","category":null,"merchant":"Starbucks","date_range":"all_time","date_from":null,"date_to":null,"amount_min":null,"amount_max":null}' },
  { user: 'Show purchases between 20 and 50 dollars', assistant: '{"intent":"filter_by_amount_range","category":null,"merchant":null,"date_range":"all_time","date_from":null,"date_to":null,"amount_min":20,"amount_max":50}' },
  { user: 'List all my transactions', assistant: '{"intent":"list_transactions","category":null,"merchant":null,"date_range":"all_time","date_from":null,"date_to":null,"amount_min":null,"amount_max":null}' },
  { user: 'How much did I spend on groceries this month?', assistant: '{"intent":"sum_spending","category":"groceries","merchant":null,"date_range":"this_month","date_from":null,"date_to":null,"amount_min":null,"amount_max":null}' },
];

function buildPrompt(question: string): string {
  let p = `<|im_start|>system\n${SYSTEM_PROMPT}<|im_end|>\n`;
  for (const ex of FEW_SHOT) {
    p += `<|im_start|>user\n${ex.user}<|im_end|>\n`;
    p += `<|im_start|>assistant\n${ex.assistant}<|im_end|>\n`;
  }
  p += `<|im_start|>user\n${question}<|im_end|>\n`;
  p += `<|im_start|>assistant\n`;
  return p;
}

function parseLLMOutput(raw: string) {
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start === -1 || end === -1) throw new Error('No JSON object found');
  return JSON.parse(raw.slice(start, end + 1));
}

// ────────── Test cases ──────────
const TEST_QUESTIONS = [
  'How much did I spend in total?',
  'Where did I spend the most last month?',
  'List all my food purchases this week',
  'Show transactions at Starbucks',
  'Show purchases between $20 and $50',
  'How much did I spend on groceries this month?',
];

async function ensureModel(): Promise<void> {
  if (fs.existsSync(MODEL_FILE)) {
    const size = (fs.statSync(MODEL_FILE).size / 1024 / 1024).toFixed(0);
    console.log(`Model exists (${size}MB)\n`);
    return;
  }
  console.log('Model not found. Download it:\n');
  console.log(`  Invoke-WebRequest -Uri "${MODEL_URL}" -OutFile "${MODEL_FILE}"\n`);
  process.exit(1);
}

async function main() {
  console.log('=== Qwen2.5-0.5B-Instruct LLM Test ===\n');
  await ensureModel();

  console.log('Loading model with llama.cpp...');
  const llama = await getLlama();
  const model = await llama.loadModel({ modelPath: MODEL_FILE });
  const context = await model.createContext();
  const sequence = context.getSequence();
  const completion = new LlamaCompletion({ contextSequence: sequence });
  console.log('Model loaded.\n');

  let successCount = 0;

  for (const question of TEST_QUESTIONS) {
    console.log('\n' + '-'.repeat(50));
    console.log(`Q: "${question}"`);
    console.log('-'.repeat(50));

    const prompt = buildPrompt(question);
    const response = await completion.generateCompletion(prompt, {
      maxTokens: 256,
      temperature: 0,
      customStopTriggers: ['<|im_end|>', '<|endoftext|>', '<|im_start|>'],
    });

    const raw = response.trim();
    console.log(`\nRaw output:\n  ${raw}`);

    try {
      const parsed = parseLLMOutput(raw);
      console.log(`\nParsed:`);
      console.log(`  intent:     ${parsed.intent}`);
      console.log(`  category:   ${parsed.category ?? '(null)'}`);
      console.log(`  merchant:   ${parsed.merchant ?? '(null)'}`);
      console.log(`  date_range: ${parsed.date_range}`);
      if (parsed.amount_min != null || parsed.amount_max != null) {
        console.log(`  amount:     ${parsed.amount_min} - ${parsed.amount_max}`);
      }
      successCount++;
    } catch (e) {
      console.log(`\nParse FAILED: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  console.log('\n' + '='.repeat(50));
  console.log(`Results: ${successCount}/${TEST_QUESTIONS.length} parsed successfully`);
  console.log('='.repeat(50) + '\n');
}

main().catch((e) => {
  console.error('Error:', e);
  process.exit(1);
});
