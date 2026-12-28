# Frosti

**Six fast arcade games in your browser, starring Lofi the Yeti and crew. Every run you play writes its own lofi song, and your heroes can live on Sui.**

![The Frosti landing page with Lofi and the crew on floating ice](docs/images/home.jpg)

Press play, pick a game and you're in within seconds: no install, no account, no wallet. Progress saves online by itself. Players who want more can connect a Sui wallet to use their save on any device, bring in new heroes and store their hero on-chain.

- **Play online:** <https://web3-frosti.vercel.app>
- **Demo video:** <https://youtu.be/Qfs2Fr80q-Y>
- **Network:** Sui Devnet
- **Contract:** [`0x8b6362affe372549ccf0231e75bf005ec47b4e310430e567b3de9587cc7bf486`](https://suiscan.xyz/devnet/object/0x8b6362affe372549ccf0231e75bf005ec47b4e310430e567b3de9587cc7bf486)
- **Full documentation:** [docs/Frosti-Documentation.pdf](docs/Frosti-Documentation.pdf)

The website runs on Vercel, the backend on Render, and saves are kept in MongoDB Atlas. The backend sleeps when nobody is playing, so the first online save after a quiet spell can take up to a minute.

## Watch the demo

[![Watch the Frosti demo video on YouTube](docs/images/video.jpg)](https://youtu.be/Qfs2Fr80q-Y)

## The games

| Game | What you do |
| --- | --- |
| **Frosti Drift** | Battle a full grid of snow buggies: smash item boxes, fire at rivals who fire back, and drift for bursts of speed |
| **Frosti Orbit** | Fly your hero's own spaceship, grow your crew at the gates and take down boss ships |
| **Frosti Dash** | Outrun an avalanche on three lanes: jump, slide and run along sled roofs |
| **Frosti Quest** | Fight wolves, help villagers and light the beacon in a side-scrolling adventure |
| **Frosti Strike** | Raid guarded compounds with slow-motion dives |
| **Frosti Station** | Twelve furnished, lamp-lit rooms. Each stays locked until you find its clue. Reach the airlock before the imposters reach you |

Each game has 30 levels with a boss every fifth level: 180 levels and 36 boss fights in all. **Play now** and **Launch game** both open one page with all six, and **Continue** takes returning players back to their level.

![The games page with all six games](docs/images/games.jpg)

| | |
| --- | --- |
| ![Frosti Drift, racing for the item boxes](docs/images/racing-items.jpg) | ![Frosti Orbit](docs/images/orbit.jpg) |
| ![Frosti Dash](docs/images/dash.jpg) | ![Frosti Quest](docs/images/frostwell.jpg) |
| ![Frosti Strike](docs/images/shadow-bean.jpg) | ![Frosti Station](docs/images/frost-station.jpg) |

## You play. It writes a song.

Every run in every game becomes a **Frost Tape**: a lofi track made from what happened in that run.

![Frost Tapes on the landing page, each with a hero, a name and its notes](docs/images/tapes.jpg)

- **The run is the music.** Coins, moves, hits, blasts and power-ups become notes, in the order they happened.
- **The hero picks the instrument.** Lofi plays electric piano, Scallop a music box, Walrus a tuba and NODE-X a chip synth.
- **The game sets the mood,** with its own speed, key and chords.
- **Songs travel.** Players can keep 12, download any as a sound file, or send a link that holds the whole song.

## What makes it work

- **Eight heroes**, each with three weapons to choose from, a special move and their own finishing move for bosses.
- **A story to finish:** every level starts quiet and good play brings the music back. Each of the 36 bosses returns a lost song that lights a star over the home page.
- **Boss fights with weight:** entrances, clear warnings, a tougher second half and a slow-motion last hit.
- **Worlds with real light:** solid scenery that runs back to the horizon, soft shadows, cheering race crowds, smooth outlined heroes and enemies in all six games, and a Graphics setting for slower devices.
- **Reasons to return:** daily missions, a seven-day streak, hero mastery, upgrades and a prize chest every third run.
- **Power-ups made for each game:** homing snowballs and oil slicks in the races, a rocket pack in the chase, a cloak on the station.
- **Try before you wear:** every hat, scarf, outfit and trail is shown on your own hero.
- **Phone and computer:** on-screen joystick or arrows on a phone, keyboard on a computer.
- **Older devices:** built to open on phones and browsers from about 2020 on, even when private windows block storage.
- **Wallet optional:** all six games are free to play without one.
- **Challenge links:** send a friend your score and dare them to beat it.
- **Player card:** pick a name, picture, colour and favourite game on the Heroes page, and earn titles by playing.
- **Badges to own:** thirteen achievements, from beating a first boss to winning back all 36 songs, that players can mint as NFTs for their wallet and player card.
- **One save on every device:** sign once with the same wallet on a phone and a computer, and progress, heroes, weapons and settings stay in step by themselves.

## How it uses Sui

| Part | What it does |
| --- | --- |
| **Move contract** | Each saved hero is a `PlayerProfile` object owned by the player's wallet |
| **Achievement badges** | A player mints a `Badge` NFT once the server confirms it was earned. One per wallet, and it can't be sold or sent on |
| **Wallet sign-in** | One free signed message links game progress to a wallet; the server checks the signature |
| **Reading the chain** | The backend loads a wallet's profile from Sui and rebuilds the hero from it |
| **Walrus** | A copy of the hero's data goes to Walrus testnet, and the profile stores its link |

## Run it on your computer

You need [Node.js](https://nodejs.org) 22.13 or newer and [pnpm](https://pnpm.io).

```bash
git clone https://github.com/Da0xguy/Frosti-Web3.git
cd Frosti-Web3
pnpm install
pnpm dev
```

Open <http://localhost:3000>. The games work without any settings.

To load hero profiles from Sui, create a file named `.env.local`, add this line and restart:

```bash
PLAYER_PROFILE_PACKAGE_ID="0x8b6362affe372549ccf0231e75bf005ec47b4e310430e567b3de9587cc7bf486"
```

Set your wallet to **Devnet** before connecting.

### Settings

All of these are optional.

| Name | What it is for | Default |
| --- | --- | --- |
| `PLAYER_PROFILE_PACKAGE_ID` | The published contract | None; on-chain profiles are off |
| `SUI_NETWORK` | Network the server reads | `devnet` |
| `SUI_RPC_URL` | Sui node the server reads | Sui's public Devnet node |
| `MONGODB_URI` | MongoDB connection link for saves. Keep it secret | Saves go to a file in `DATA_DIR` |
| `DATA_DIR` | Folder for the save file when MongoDB isn't used | `data` |
| `JWT_SECRET` | Long random text that signs player sessions and badge approvals | Created on first start |
| `PORT` | Port the server listens on | `3000` |

### Commands

| Command | What it does |
| --- | --- |
| `pnpm dev` | Starts the game and backend together |
| `pnpm build` | Builds the website for production |
| `pnpm start` | Starts the server; set `NODE_ENV=production` to serve the build |
| `pnpm lint` | Checks the types |

## Publish the contract

You need the [Sui CLI](https://docs.sui.io/guides/developer/getting-started/sui-install) with a Devnet address.

```bash
sui client switch --env devnet
sui client faucet
sui client publish contracts/yeti_flurry_rush
```

Copy the **PackageID** from the output into `PLAYER_PROFILE_PACKAGE_ID`. Devnet is wiped from time to time. After a wipe, put the new chain ID from `sui client chain-identifier` into `Move.toml` and publish again.

### Turn on badges

With the backend online, run this once, then commit and push `src/data/badgeContract.json`:

```bash
node scripts/publish-badges.mjs
```

Run it again after a Devnet wipe or a change of `JWT_SECRET`.

## Put it online

[`render.yaml`](render.yaml) sets up the website and backend on [Render](https://render.com):

1. In [MongoDB Atlas](https://cloud.mongodb.com), create a free cluster, a database user and a network access rule that lets Render connect.
2. Push this repository to GitHub.
3. In Render, choose **New > Blueprint** and pick the repository.
4. Enter the contract's package ID and the MongoDB connection link when asked.

Both free plans are enough. Without `MONGODB_URI`, saves go to a file, which Render's free plan erases on every restart.

## Project layout

```
contracts/yeti_flurry_rush/   Move contract and its published address
contracts/frosti_badges/      Badge contract
server.ts                     Web server and hero API
server/                       Database, sign-in, progress and Sui reading
src/games/                    Frosti Drift, Orbit, Dash and Quest engines
src/components/               Screens, and the three stickman games
src/data/                     Levels, heroes, weapons and rewards
legacyCss.ts                  Makes the styling for older browsers
src/lib/                      Drawing, sound, physics, saving, Sui and Walrus
docs/                         Documentation and screenshots
```

## Coming soon

- **Online multiplayer:** race and fight friends live.
- **More games** that use the same heroes, coins and upgrades.

## Good to know

Frosti is a hackathon build on Devnet and hasn't had a security audit. Scores are calculated in the player's browser and only checked for believable values, so they shouldn't decide prizes yet. The [documentation](docs/Frosti-Documentation.pdf) lists every known limit.

Frosti is fan-made. It is not affiliated with Sui or with the projects that inspired its characters.
