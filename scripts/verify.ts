import { run } from "hardhat";
import * as dotenv from "dotenv";
dotenv.config();

// Run after deploy. Usage: npx hardhat run scripts/verify.ts --network bscTestnet
// Set CONTRACT_ADDRESS in .env before running.

const TESTNET_ARGS = [
  "0xD99D1c33F9fC3444f8101754aBC46c52416550D1", // pancakeRouter
  "0x2E7222e51c0f6e98610A1543Aa3836E092CDe62c", // vBNB
  "0x08e0A5575De71037aE36AbfAfb516595fE68e5e4", // vBUSD
  "0xeD24FC36d5Ee211Ea25A80239Fb8C4Cfd80f12Ee", // BUSD
  "0xae13d989daC2f0dEbFf460aC112a837C89BAa7cd", // WBNB
];

async function main() {
  const address = process.env.CONTRACT_ADDRESS;
  if (!address) throw new Error("Set CONTRACT_ADDRESS in .env");

  console.log(`Verifying ${address} on BscScan...`);
  await run("verify:verify", {
    address,
    constructorArguments: TESTNET_ARGS,
  });
  console.log("Verified!");
}

main().catch(console.error);
