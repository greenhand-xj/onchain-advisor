# OnChain Advisor

> AI-powered DeFi yield optimizer on BNB Smart Chain  
> BNB Hack 2026 · AI Track

**GitHub:** https://github.com/greenhand-xj/onchain-advisor

---

## What It Does / 项目简介

OnChain Advisor lets you deposit BNB and get an AI-generated allocation recommendation across two Venus lending markets (vBNB and vBUSD). The AI analyzes live APY data and your risk tolerance, then executes the allocation on-chain with one click.

用户存入 BNB，AI 分析当前 Venus 协议的实时收益率和用户风险偏好，自动给出仓位建议（BNB 和稳定币 BUSD 的比例），并一键在链上执行存款和分配。

---

## How It Works / 工作原理

```
User deposits BNB
      ↓
Frontend fetches live APY from Venus API + BNB price from Binance
      ↓
AI analyzes data → returns { bnbPercent, busdPercent, reasoning }
      ↓
Smart contract splits BNB:
  bnbPercent%  → Venus vBNB (earn BNB supply yield)
  busdPercent% → PancakeSwap BNB→BUSD → Venus vBUSD (earn stable yield)
      ↓
User earns yield automatically. Withdraw anytime.
```

---

## Tech Stack / 技术栈

| Layer | Tech |
|---|---|
| Smart Contract | Solidity 0.8.24 + OpenZeppelin |
| Chain | BNB Smart Chain (BSC) |
| DeFi Protocols | Venus Protocol (lending) + PancakeSwap (swap) |
| Frontend | Next.js 14 + TypeScript + Tailwind CSS |
| Wallet | wagmi v2 + RainbowKit |
| AI | Any OpenAI-compatible API (Ollama / LM Studio / OpenRouter) |
| Dev Tooling | Hardhat + viem |

---

## Project Structure / 项目结构

```
onchain-advisor/
├── contracts/
│   ├── PortfolioManager.sol        # Core contract
│   └── interfaces/
│       ├── IPancakeRouter.sol       # PancakeSwap interface
│       └── IVenusToken.sol          # Venus protocol interface
├── scripts/
│   ├── deploy.ts                    # Deploy to BSC
│   └── verify.ts                    # Verify on BscScan
├── test/
│   └── PortfolioManager.test.ts     # Contract unit tests
├── hardhat.config.ts
└── frontend/
    └── src/
        ├── app/
        │   ├── page.tsx             # Main UI
        │   └── api/analyze/         # AI analysis API route
        └── lib/
            ├── wagmi.tsx            # Wallet provider setup
            ├── contracts.ts         # ABI definitions
            └── protocolData.ts      # Fetch live APY data
```

---

## Quick Start / 快速开始

### Prerequisites / 前置要求

- Node.js 18+
- MetaMask browser extension
- (Optional) Ollama / LM Studio / OpenRouter API key for AI analysis

### 1. Install / 安装依赖

```bash
# Clone the repo
git clone <repo-url>
cd onchain-advisor

# Install contract dependencies
npm install

# Install frontend dependencies
cd frontend && npm install
```

### 2. Configure / 配置环境变量

```bash
cd frontend
cp .env.local.example .env.local
```

Edit `.env.local`:

```env
NEXT_PUBLIC_CONTRACT_ADDRESS=<deployed contract address>
NEXT_PUBLIC_CHAIN_ID=97

# AI — choose one:

# Mock mode (no API key needed, good for UI testing)
LLM_MOCK=true

# Ollama (local, free)
LLM_BASE_URL=http://localhost:11434/v1
LLM_API_KEY=ollama
LLM_MODEL=llama3.2

# LM Studio (local, GUI)
# LLM_BASE_URL=http://localhost:1234/v1
# LLM_API_KEY=lmstudio
# LLM_MODEL=<your loaded model>

# OpenRouter (online, free tier available)
# LLM_BASE_URL=https://openrouter.ai/api/v1
# LLM_API_KEY=sk-or-<your key>
# LLM_MODEL=meta-llama/llama-3.1-8b-instruct:free
```

### 3. Run Frontend / 启动前端

```bash
cd frontend
npm run dev
# Open http://localhost:3000
```

### 4. Deploy Contract / 部署合约

```bash
# Copy and fill in your private key
cp .env.example .env

# Deploy to BSC Testnet (get free BNB at https://testnet.bnbchain.org/faucet-smart)
npm run deploy:testnet

# Deploy to BSC Mainnet
npm run deploy:mainnet
```

After deployment, copy the contract address into `frontend/.env.local`.

部署完成后，将合约地址填入 `frontend/.env.local` 的 `NEXT_PUBLIC_CONTRACT_ADDRESS`。

### 5. Run Contract Tests / 运行合约测试

```bash
npx hardhat test
```

---

## BSC Contract Addresses / BSC 合约地址

| Contract | Mainnet | Testnet |
|---|---|---|
| PancakeSwap Router V2 | `0x10ED43...` | `0xD99D1c...` |
| WBNB | `0xbb4CdB...` | `0xae13d9...` |
| BUSD | `0xe9e7CE...` | `0xeD24FC...` |
| Venus vBNB | `0xA07c5b...` | See [Venus docs](https://docs-v2.venus.io/deployed-contracts/testnet) |
| Venus vBUSD | `0x95c782...` | See [Venus docs](https://docs-v2.venus.io/deployed-contracts/testnet) |

---

## Smart Contract / 智能合约说明

### `depositAndAllocate(bnbPercent, busdPercent)`

Deposit BNB and allocate according to AI recommendation.

- `bnbPercent + busdPercent` must equal 100
- BNB portion is deposited directly into Venus vBNB
- BUSD portion: BNB is swapped to BUSD via PancakeSwap, then deposited into Venus vBUSD
- vToken shares are tracked per user

按 AI 建议的比例存入 BNB。合约自动拆分资金，分别存入 Venus 的 vBNB 和 vBUSD 市场开始生息。

### `withdrawAll()`

Redeem all vTokens and return BNB to caller. BUSD position is swapped back to BNB before transfer.

赎回全部 vToken，BUSD 仓位通过 PancakeSwap 换回 BNB，一次性提取给用户。

### Security / 安全设计

- `ReentrancyGuard` — prevents reentrancy attacks on deposit/withdraw
- CEI pattern (Check-Effect-Interact) — state cleared before external calls
- `emergencyWithdraw` — owner-only function to drain residual ETH, does not touch user vToken positions

---

## AI Analysis / AI 分析说明

The `/api/analyze` route accepts live protocol data and returns a JSON allocation recommendation. It supports any OpenAI-compatible API endpoint — swap providers by changing three environment variables, no code changes needed.

`/api/analyze` 接口接收实时协议数据，返回 JSON 格式的仓位建议。通过环境变量切换任意 OpenAI 兼容的大模型服务，无需修改代码。

**Request:**
```json
{
  "bnbSupplyApy": 2.34,
  "busdSupplyApy": 5.12,
  "bnbPrice": 612,
  "amountBNB": 0.1,
  "riskTolerance": "medium"
}
```

**Response:**
```json
{
  "bnbPercent": 50,
  "busdPercent": 50,
  "estimatedApy": 3.73,
  "riskLevel": "medium",
  "reasoning": "Balanced allocation given equal weight to yield and price upside.",
  "warnings": []
}
```

---

## Hackathon / 参赛信息

- **Competition:** BNB Hack 2026
- **Track:** AI — Artificial Intelligence
- **Category:** DeFi
- **Submission:** https://www.bnbchain.org/en/blog/bnb-hack-expands-now-featuring-ai-desoc-desci-depin-tracks

---

## License

MIT
