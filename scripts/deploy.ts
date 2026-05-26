import { ethers } from "hardhat";

// ─── Network addresses ────────────────────────────────────────────────────────
// Switch ADDRESSES to the testnet block when deploying to bscTestnet.

const MAINNET = {
  pancakeRouter: "0x10ED43C718714eb63d5aA57B78B54704E256024E",
  wbnb:          "0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c",
  busd:          "0xe9e7CEA3DedcA5984780Bafc599bD69ADd087D56",
  vBNB:          "0xA07c5b74C9B40447a954e1466938b865b6BBea36",
  vBUSD:         "0x95c78222B3D6e262426483D42CfA53685A67Ab9D",
};

const TESTNET = {
  pancakeRouter: "0xD99D1c33F9fC3444f8101754aBC46c52416550D1",
  wbnb:          "0xae13d989daC2f0dEbFf460aC112a837C89BAa7cd",
  busd:          "0xeD24FC36d5Ee211Ea25A80239Fb8C4Cfd80f12Ee",
  // Venus testnet — confirm at https://docs-v2.venus.io/deployed-contracts/testnet
  vBNB:          "0x2E7222e51c0f6e98610A1543Aa3836E092CDe62c",
  vBUSD:         "0x08e0A5575De71037aE36AbfAfb516595fE68e5e4",
};

async function main() {
  const [deployer] = await ethers.getSigners();
  const network = await ethers.provider.getNetwork();
  const isTestnet = network.chainId === 97n;

  console.log(`Deploying on ${isTestnet ? "BSC Testnet" : "BSC Mainnet"}`);
  console.log(`Deployer: ${deployer.address}`);
  console.log(`Balance:  ${ethers.formatEther(await ethers.provider.getBalance(deployer.address))} BNB`);

  const ADDR = isTestnet ? TESTNET : MAINNET;

  const PortfolioManager = await ethers.getContractFactory("PortfolioManager");
  const contract = await PortfolioManager.deploy(
    ADDR.pancakeRouter,
    ADDR.vBNB,
    ADDR.vBUSD,
    ADDR.busd,
    ADDR.wbnb
  );

  await contract.waitForDeployment();
  const address = await contract.getAddress();

  console.log(`\nPortfolioManager deployed to: ${address}`);
  console.log(`\nAdd this to your .env.local:`);
  console.log(`NEXT_PUBLIC_CONTRACT_ADDRESS=${address}`);
  console.log(`NEXT_PUBLIC_CHAIN_ID=${network.chainId}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
