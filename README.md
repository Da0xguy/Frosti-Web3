# Frosti

**Five fast 2D arcade games in your browser, starring Lofi the Yeti and crew, with heroes you can own on Sui.**

![The Frosti landing page with the full crew in the snow](docs/images/home.jpg)

Press play and you are in a game within seconds: no install, no account, no wallet. Progress saves online by itself. Players who want more can connect a Sui wallet to use their save on any device, bring in new heroes and store their hero on-chain.

- **Play online:** <https://web3-frosti.vercel.app>
- **Network:** Sui Devnet
- **Contract:** [`0x8b6362affe372549ccf0231e75bf005ec47b4e310430e567b3de9587cc7bf486`](https://suiscan.xyz/devnet/object/0x8b6362affe372549ccf0231e75bf005ec47b4e310430e567b3de9587cc7bf486)
- **Full documentation:** [docs/Frosti-Documentation.pdf](docs/Frosti-Documentation.pdf)

> The online version runs the games without the backend for now, so progress there stays in your browser. For online saves, wallet sign-in and heroes on Sui, [run the full version](#run-it-on-your-computer).

## The games

| Game | What you do |
| --- | --- |
| **Frostwell Quest** | Fight wolves, help villagers and light the beacon in a side-scrolling adventure |
| **Snow Drifter Racing** | Race snow buggies from the driver's seat, behind the buggy or the sky |
| **Shadow Bean: Level Raid** | Raid guarded compounds with slow-motion dives |
| **Frost Station Escape** | Find the clues and reach the airlock before the imposters reach you |
| **Stickman Glacier Run** | Sprint, double-jump and slide across breaking ice |

Each game has 30 levels with a boss every fifth level: 150 levels and 30 boss fights in all.

| | |
| --- | --- |
| ![Racing from the driver's seat](docs/images/racing-driver.jpg) | ![Frostwell Quest](docs/images/frostwell.jpg) |
| ![Shadow Bean](docs/images/shadow-bean.jpg) | ![Frost Station Escape](docs/images/frost-station.jpg) |

## What makes it work

- **Eight heroes**, each with one weapon and one special move of their own.
- **Reasons to return:** daily missions, a seven-day streak, hero mastery, upgrades and a prize chest every third run.
- **Phone and computer:** on-screen joystick or arrows on a phone, keyboard on a computer.
- **Wallet optional:** all five games are free to play without one.
- **Challenge links:** send a friend your score and dare them to beat it.

## How it uses Sui

| Part | What it does |
| --- | --- |
| **Move contract** | Each saved hero is a `PlayerProfile` object owned by the player's wallet |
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
| `DATA_DIR` | Folder that holds the database | `data` |
| `JWT_SECRET` | Long random text that signs player sessions | Created on first start |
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

## Put it online

[`render.yaml`](render.yaml) sets up the website, backend and database on [Render](https://render.com):

1. Push this repository to GitHub.
2. In Render, choose **New > Blueprint** and pick the repository.
3. Enter the contract's package ID when asked.

It uses a paid plan because the database needs a disk that survives restarts.

## Project layout

```
contracts/yeti_flurry_rush/   Move contract and its published address
server.ts                     Web server and hero API
server/                       Database, sign-in, progress and Sui reading
src/games/                    Racing and Frostwell Quest engines
src/components/               Screens, and the three stickman games
src/data/                     Levels, heroes, weapons and rewards
src/lib/                      Drawing, sound, physics, saving, Sui and Walrus
docs/                         Documentation and screenshots
```

## Coming soon

- **Online multiplayer:** race and fight friends live.
- **More games** that use the same heroes, coins and upgrades.

## Good to know

Frosti is a hackathon build on Devnet and hasn't had a security audit. Scores are calculated in the player's browser and only checked for believable values, so they shouldn't decide prizes yet. The [documentation](docs/Frosti-Documentation.pdf) lists every known limit.

Frosti is fan-made. It is not affiliated with Sui or with the projects that inspired its characters.
