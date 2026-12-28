// Publishes the badge contract to Devnet with your own Sui wallet and opens minting.
// Run once, after the backend with /api/badges is live. Run again if Devnet is wiped.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const SITE = process.env.FROSTI_SITE || 'https://web3-frosti.vercel.app';
const DIR = 'contracts/frosti_badges';

const sui = (...args) => {
  const out = execFileSync('sui', ['client', ...args, '--json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 1 << 26 });
  return JSON.parse(out.slice(out.indexOf('{')));
};
const check = (result) => {
  const status = result.effects?.status ?? result.effects?.V2?.status;
  if (status !== 'Success' && status?.status !== 'success') throw new Error(`Sui refused the transaction: ${JSON.stringify(status)}`);
  return result;
};

const res = await fetch(`${SITE}/api/badges`);
const { signer } = res.ok ? await res.json().catch(() => ({})) : {};
if (!/^[0-9a-f]{64}$/.test(signer ?? '')) throw new Error(`${SITE} does not have the badge backend yet. Deploy it first, then run this again.`);

console.log('Publishing the badge contract…');
const { objectChanges } = check(sui('publish', DIR));
const packageId = objectChanges.find((c) => c.type === 'published')?.packageId;
const created = (type) => objectChanges.find((c) => c.type === 'created' && c.objectType === `${packageId}::badge::${type}`)?.objectId;
const officeId = created('Office');
const cap = created('AdminCap');
if (!packageId || !officeId || !cap) throw new Error('The publish result was missing an address.');

console.log('Opening minting…');
check(sui('call', '--package', packageId, '--module', 'badge', '--function', 'open', '--args', cap, officeId, `0x${signer}`, '0xd'));

writeFileSync('src/data/badgeContract.json', `${JSON.stringify({ packageId, officeId }, null, 2)}\n`);
console.log(`Done. Saved to src/data/badgeContract.json:\n  contract ${packageId}\n  office   ${officeId}\nCommit and push that file to turn on minting.`);
