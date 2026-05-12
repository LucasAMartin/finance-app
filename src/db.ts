import * as SQLite from 'expo-sqlite';

export type Transaction = {
  id?: number;
  amount: number;
  category: string;
  merchant?: string | null;
  date: string;
};

export type Filters = {
  category?: string | null;
  merchant?: string | null;
  date_from?: string | null;
  date_to?: string | null;
  amount_min?: number | null;
  amount_max?: number | null;
};

let dbInstance: SQLite.SQLiteDatabase | null = null;

async function db(): Promise<SQLite.SQLiteDatabase> {
  if (!dbInstance) dbInstance = await SQLite.openDatabaseAsync('finance.db');
  return dbInstance;
}

export async function initDb(): Promise<void> {
  const d = await db();
  await d.execAsync(`
    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      amount REAL NOT NULL,
      category TEXT NOT NULL,
      merchant TEXT,
      date TEXT NOT NULL
    );
  `);
}

export async function addTransaction(t: Transaction): Promise<number> {
  const d = await db();
  const r = await d.runAsync(
    'INSERT INTO transactions (amount, category, merchant, date) VALUES (?, ?, ?, ?)',
    t.amount,
    t.category,
    t.merchant ?? null,
    t.date,
  );
  return r.lastInsertRowId;
}

export async function getAllTransactions(): Promise<Transaction[]> {
  const d = await db();
  return d.getAllAsync<Transaction>(
    'SELECT * FROM transactions ORDER BY date DESC, id DESC',
  );
}

export async function queryTransactions(f: Filters): Promise<Transaction[]> {
  const d = await db();
  const where: string[] = [];
  const params: (string | number)[] = [];

  if (f.category) {
    where.push('LOWER(category) = LOWER(?)');
    params.push(f.category);
  }
  if (f.merchant) {
    where.push('LOWER(merchant) = LOWER(?)');
    params.push(f.merchant);
  }
  if (f.date_from) {
    where.push('date >= ?');
    params.push(f.date_from);
  }
  if (f.date_to) {
    where.push('date <= ?');
    params.push(f.date_to);
  }
  if (f.amount_min != null) {
    where.push('amount >= ?');
    params.push(f.amount_min);
  }
  if (f.amount_max != null) {
    where.push('amount <= ?');
    params.push(f.amount_max);
  }

  const sql = `SELECT * FROM transactions${
    where.length ? ' WHERE ' + where.join(' AND ') : ''
  } ORDER BY date DESC, id DESC`;
  return d.getAllAsync<Transaction>(sql, params);
}
