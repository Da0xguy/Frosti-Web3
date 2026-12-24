import path from 'path';
import { config } from 'dotenv';

// Loaded before anything else reads process.env; the first file wins
config({ path: ['.env.local', '.env'], quiet: true });

/** Saves live here. Hosts wipe the app folder on every deploy, so point this at a persistent disk there. */
export const DATA_DIR = path.resolve(process.env.DATA_DIR || 'data');
