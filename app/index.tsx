import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Button,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  addTransaction,
  getAllTransactions,
  initDb,
  Transaction,
} from '../src/db';
import {
  interpretQuery,
  parseLLMOutput,
  QueryResult,
} from '../src/interpreter';
import { runLocalLLM } from '../src/llm';

export default function Index() {
  const [ready, setReady] = useState(false);
  const [txs, setTxs] = useState<Transaction[]>([]);

  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('');
  const [merchant, setMerchant] = useState('');

  const [question, setQuestion] = useState('');
  const [thinking, setThinking] = useState(false);
  const [downloadPct, setDownloadPct] = useState<number | null>(null);
  const [rawLLM, setRawLLM] = useState('');
  const [result, setResult] = useState<QueryResult | null>(null);
  const [askError, setAskError] = useState('');

  useEffect(() => {
    (async () => {
      await initDb();
      setTxs(await getAllTransactions());
      setReady(true);
    })();
  }, []);

  async function refresh() {
    setTxs(await getAllTransactions());
  }

  async function onSave() {
    const a = parseFloat(amount);
    if (!a || !category.trim()) return;
    await addTransaction({
      amount: a,
      category: category.trim(),
      merchant: merchant.trim() || null,
      date: new Date().toISOString().slice(0, 10),
    });
    setAmount('');
    setCategory('');
    setMerchant('');
    await refresh();
  }

  async function onAsk() {
    if (!question.trim()) return;
    setThinking(true);
    setRawLLM('');
    setResult(null);
    setAskError('');
    setDownloadPct(null);
    try {
      const raw = await runLocalLLM(question, (pct) =>
        setDownloadPct(Math.round(pct * 100)),
      );
      setDownloadPct(null);
      setRawLLM(raw);
      const parsed = parseLLMOutput(raw);
      setResult(await interpretQuery(parsed));
    } catch (e) {
      setAskError(e instanceof Error ? e.message : String(e));
    } finally {
      setThinking(false);
    }
  }

  if (!ready) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
        <Text>Initializing…</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.h1}>Finance Tracker MVP</Text>

        <Text style={styles.h2}>Add transaction</Text>
        <TextInput
          placeholder="Amount"
          keyboardType="decimal-pad"
          value={amount}
          onChangeText={setAmount}
          style={styles.input}
        />
        <TextInput
          placeholder="Category (e.g. food)"
          value={category}
          onChangeText={setCategory}
          style={styles.input}
        />
        <TextInput
          placeholder="Merchant (optional)"
          value={merchant}
          onChangeText={setMerchant}
          style={styles.input}
        />
        <Button title="Save" onPress={onSave} />

        <Text style={styles.h2}>Transactions ({txs.length})</Text>
        {txs.length === 0 ? (
          <Text style={styles.muted}>No transactions yet.</Text>
        ) : (
          txs.map((t) => (
            <Text key={t.id} style={styles.row}>
              {t.date} · ${t.amount.toFixed(2)} · {t.category}
              {t.merchant ? ` · ${t.merchant}` : ''}
            </Text>
          ))
        )}

        <Text style={styles.h2}>Ask</Text>
        <TextInput
          placeholder="e.g. Where did I spend the most last month?"
          value={question}
          onChangeText={setQuestion}
          style={[styles.input, { minHeight: 60 }]}
          multiline
        />
        <Button
          title={thinking ? 'Thinking…' : 'Ask'}
          onPress={onAsk}
          disabled={thinking}
        />

        {downloadPct !== null && (
          <Text style={styles.muted}>Downloading model… {downloadPct}%</Text>
        )}
        {thinking && downloadPct === null && (
          <ActivityIndicator style={{ marginTop: 12 }} />
        )}

        {!!rawLLM && (
          <View style={styles.block}>
            <Text style={styles.muted}>LLM raw output:</Text>
            <Text style={styles.mono}>{rawLLM}</Text>
          </View>
        )}

        {!!askError && (
          <View style={styles.block}>
            <Text style={{ color: 'red' }}>{askError}</Text>
          </View>
        )}

        {result && (
          <View style={styles.block}>
            <Text style={styles.muted}>Result:</Text>
            <Text style={styles.mono}>{JSON.stringify(result, null, 2)}</Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 8 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  h1: { fontSize: 22, fontWeight: '700' },
  h2: { fontSize: 16, fontWeight: '600', marginTop: 16 },
  input: {
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 8,
    padding: 10,
  },
  row: {
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderColor: '#eee',
  },
  muted: { color: '#666' },
  mono: { fontFamily: 'Courier', fontSize: 12 },
  block: {
    marginTop: 12,
    padding: 8,
    backgroundColor: '#f5f5f5',
    borderRadius: 8,
  },
});
