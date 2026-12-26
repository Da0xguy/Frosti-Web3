import { MongoClient, type AnyBulkWriteOperation, type Collection } from 'mongodb';
import './env';

type Table = 'players' | 'game_state';
interface Saved {
  _id: string;
  doc: unknown;
  updatedAt: Date;
}

const uri = process.env.MONGODB_URI?.trim();

/** With MONGODB_URI set, MongoDB is where saves live. Without it, they stay in a file in DATA_DIR. */
export const usesMongo = Boolean(uri);

const tables = {} as Record<Table, Collection<Saved>>;

/** Fails loudly: running without the database would look fine and lose every save. */
async function connect(): Promise<void> {
  try {
    const client = new MongoClient(uri!, { appName: 'frosti', serverSelectionTimeoutMS: 8_000, socketTimeoutMS: 20_000, maxPoolSize: 10 });
    await client.connect();
    const db = client.db(process.env.MONGODB_DB || 'frosti');
    await db.command({ ping: 1 });
    tables.players = db.collection<Saved>('players');
    tables.game_state = db.collection<Saved>('game_state');
    console.log('Saves are kept in MongoDB.');
  } catch (error) {
    // The message only: the full error can carry the connection link
    console.error(`Could not reach MongoDB, so the server stopped. Check MONGODB_URI and the Network Access list in Atlas. (${error instanceof Error ? error.name : 'Error'})`);
    process.exit(1);
  }
}
if (usesMongo) await connect();

/** Counts local writes, so a slow read never replaces something newer. */
const writes = new Map<string, number>();

/** The tables are sent separately, so trouble with one never holds up the other. */
const makeQueue = () => ({
  /** The newest value of everything not yet in MongoDB; null means delete. */
  waiting: new Map<string, { doc: unknown }>(),
  sending: null as Promise<void> | null,
  retry: null as NodeJS.Timeout | null,
});
const queues = { players: makeQueue(), game_state: makeQueue() };

export function mirror(table: Table, id: string, doc: unknown): void {
  const { waiting } = queues[table];
  writes.set(`${table}/${id}`, (writes.get(`${table}/${id}`) ?? 0) + 1);
  // Back of the line, so a merged save is stored before the old one is deleted
  waiting.delete(id);
  waiting.set(id, { doc });
}

async function send(table: Table): Promise<void> {
  const queue = queues[table];
  const batch = [...queue.waiting];
  try {
    await tables[table].bulkWrite(
      batch.map(([id, { doc }]): AnyBulkWriteOperation<Saved> =>
        doc === null
          ? { deleteOne: { filter: { _id: id } } }
          : { replaceOne: { filter: { _id: id }, replacement: { doc: JSON.parse(JSON.stringify(doc)), updatedAt: new Date() }, upsert: true } }
      )
    );
  } catch (error) {
    queue.retry ??= setTimeout(() => {
      queue.retry = null;
      flushSaves(table).catch(() => {});
    }, 5_000);
    console.error('MongoDB did not take a save, trying again soon:', error instanceof Error ? error.name : 'Error');
    throw error;
  }
  // Anything written again while this was sending stays in line
  for (const [id, sent] of batch) if (queue.waiting.get(id) === sent) queue.waiting.delete(id);
}

/** Resolves once every save so far is in MongoDB. */
export async function flushSaves(table: Table): Promise<void> {
  const queue = queues[table];
  while (usesMongo && queue.waiting.size) {
    queue.sending ??= send(table).finally(() => {
      queue.sending = null;
    });
    await queue.sending;
  }
}

/** Reads the current copy, unless this server holds a newer one. */
export async function fetchSaved(table: Table, id: string): Promise<{ doc: unknown } | null | 'newer here'> {
  const key = `${table}/${id}`;
  const before = writes.get(key);
  if (queues[table].waiting.has(id)) return 'newer here';
  const row = await tables[table].findOne({ _id: id });
  return writes.get(key) === before ? row && { doc: row.doc } : 'newer here';
}

if (usesMongo) {
  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    process.once(signal, () => {
      const giveUp = new Promise((done) => setTimeout(done, 8_000));
      void Promise.race([Promise.allSettled([flushSaves('players'), flushSaves('game_state')]), giveUp]).then(() => process.exit(0));
    });
  }
}
