import { initLlama } from 'llama.rn';
import * as FileSystem from 'expo-file-system/legacy';
import { buildPrompt } from './prompt';

const MODEL_URL =
  'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf';
const MODEL_FILE = 'qwen2.5-0.5b-instruct-q4_k_m.gguf';

type LlamaCtx = Awaited<ReturnType<typeof initLlama>>;

let ctx: LlamaCtx | null = null;
let loading: Promise<void> | null = null;

async function ensureModel(
  onProgress?: (pct: number) => void,
): Promise<string> {
  const dest = `${FileSystem.documentDirectory}${MODEL_FILE}`;
  const info = await FileSystem.getInfoAsync(dest);
  if (info.exists) return dest;

  const dl = FileSystem.createDownloadResumable(MODEL_URL, dest, {}, (p) => {
    if (onProgress && p.totalBytesExpectedToWrite > 0) {
      onProgress(p.totalBytesWritten / p.totalBytesExpectedToWrite);
    }
  });
  const res = await dl.downloadAsync();
  if (!res) throw new Error('Model download failed');
  return res.uri;
}

export async function loadLLM(
  onProgress?: (pct: number) => void,
): Promise<void> {
  if (ctx) return;
  if (!loading) {
    loading = (async () => {
      const uri = await ensureModel(onProgress);
      ctx = await initLlama({
        model: uri.replace(/^file:\/\//, ''),
        n_ctx: 2048,
        n_threads: 4,
        n_gpu_layers: 99,
      });
    })();
  }
  await loading;
}

export async function runLocalLLM(
  prompt: string,
  onProgress?: (pct: number) => void,
): Promise<string> {
  await loadLLM(onProgress);
  if (!ctx) throw new Error('LLM not initialized');
  const promptText = buildPrompt(prompt);
  const result = await ctx.completion({
    prompt: promptText,
    n_predict: 256,
    temperature: 0,
    stop: ['<|im_end|>', '<|endoftext|>', '<|im_start|>'],
  });
  return result.text.trim();
}
