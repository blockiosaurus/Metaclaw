# Wallet Cleanup Agent

A stateless, non-custodial agent that inspects a Solana wallet and returns a cleanup plan with unsigned transactions for the user to review and sign.

## What it does

1. Scans a wallet's token accounts and digital assets via RPC/DAS
2. Classifies assets using conservative heuristics
3. Returns findings, warnings, and grouped unsigned transactions

### Cleanup categories

| Category | Action | Description |
|----------|--------|-------------|
| Spam NFTs | Burn | NFTs with scammy names, suspicious URIs, no verified creators/collection |
| Spam tokens | Burn | Tiny unsolicited token balances with suspicious metadata |
| Empty token accounts | Close | Zero-balance accounts — reclaims ~0.002 SOL rent each |
| Token delegates | Revoke | SPL token delegate approvals |
| NFT delegates | Revoke | NFT delegate approvals (can transfer/burn) |
| Wrapped SOL | Unwrap/Close | Stray WSOL accounts |

## Safety guarantees

- **Never signs** transactions — returns unsigned txs for the user
- **Never stores** per-user state
- **Conservative heuristics** — prefers false negatives over false positives
- **Confidence thresholds** — low-confidence findings are downgraded to "review only"
- **Destructive actions** (burn, close) require >=80% confidence
- **Warnings** are emitted for all irreversible operations
- Risky and safe operations are **never mixed** in the same transaction

## Usage

### CLI

```bash
npx tsx src/agents/walletCleanup/cli.ts --wallet <PUBKEY>

# Dry run (findings only, no transactions)
npx tsx src/agents/walletCleanup/cli.ts --wallet <PUBKEY> --dry-run

# JSON output
npx tsx src/agents/walletCleanup/cli.ts --wallet <PUBKEY> --json

# Custom RPC
npx tsx src/agents/walletCleanup/cli.ts --wallet <PUBKEY> --rpc-url https://my-rpc.com

# Selective detectors
npx tsx src/agents/walletCleanup/cli.ts --wallet <PUBKEY> --no-spam-nfts --no-spam-tokens
```

### Programmatic

```typescript
import { runWalletCleanup } from './src/agents/walletCleanup/index.js';

const result = await runWalletCleanup({
  wallet: 'YourWalletPublicKey...',
  dryRunOnly: false,
  includeSpamNfts: true,
  includeSpamTokens: true,
  includeEmptyTokenAccounts: true,
  includeDelegateRevocations: true,
  includeWsolCleanup: true,
  maxInstructionsPerTx: 10,
});

// result.summary        — human-readable summary
// result.findings       — structured CleanupFinding[]
// result.proposedTransactions — grouped ProposedTransaction[]
// result.warnings       — string[]
```

## Config options

| Option | Default | Description |
|--------|---------|-------------|
| `wallet` | (required) | Solana wallet public key |
| `rpcUrl` | mainnet-beta | Solana RPC endpoint |
| `includeSpamNfts` | `true` | Scan for spam NFTs |
| `includeSpamTokens` | `true` | Scan for spam fungible tokens |
| `includeEmptyTokenAccounts` | `true` | Scan for closable empty accounts |
| `includeDelegateRevocations` | `true` | Scan for delegate approvals |
| `includeWsolCleanup` | `true` | Scan for stray WSOL |
| `dryRunOnly` | `false` | Return findings without building txs |
| `maxInstructionsPerTx` | `10` | Max instructions per transaction |

## Architecture

```
src/agents/walletCleanup/
  index.ts             — entry point, orchestrates the pipeline
  types.ts             — all type definitions
  config.ts            — defaults and config resolution
  inspectWallet.ts     — chain reads (RPC/DAS), isolated from logic
  classifyAssets.ts    — runs all heuristic detectors
  safety.ts            — validates findings before tx generation
  buildTransactions.ts — groups findings into unsigned Umi transactions
  cli.ts               — CLI wrapper
  heuristics/
    spamNft.ts         — spam NFT detection
    spamToken.ts       — spam token detection
    emptyTokenAccount.ts — empty account detection
    delegates.ts       — delegate/approval detection
    wsol.ts            — wrapped SOL detection
  __tests__/           — unit tests
```

The pipeline: `inspect → classify → validate → build transactions`

Chain reads are fully isolated in `inspectWallet.ts`. Heuristics are in separate files per category. The safety layer gates all findings before transaction building.

## Adding a new cleanup detector

1. Create `heuristics/myDetector.ts` exporting a function that takes `WalletSnapshot` fields and returns `CleanupFinding[]`
2. Add the new category to the `FindingCategory` union in `types.ts`
3. Call your detector from `classifyAssets.ts` (gated by a config toggle)
4. Add a group config entry in `buildTransactions.ts` → `groupConfigs`
5. Add tests in `__tests__/`

## Known limitations

- DAS API may not be available on all RPC endpoints (digital asset metadata will be empty)
- Spam detection is heuristic-based — some spam will be missed, some legitimate low-value assets may be flagged for review
- NFT delegate revocation depends on DAS metadata exposing the delegate field
- Transaction serialization requires a live RPC connection for the latest blockhash
- No Token-2022 extension awareness yet

## Dependencies

Uses Umi (`@metaplex-foundation/umi`) as the primary Solana abstraction for:
- Transaction building (`transactionBuilder`)
- Account reading (`fetchAllTokenByOwner`)
- Instruction construction (`burnToken`, `closeToken`, `revokeTokenDelegate`)
- Digital asset queries (DAS API via `@metaplex-foundation/digital-asset-standard-api`)
