import { config } from 'dotenv';

// Loaded before anything else reads process.env; the first file wins
config({ path: ['.env.local', '.env'], quiet: true });
