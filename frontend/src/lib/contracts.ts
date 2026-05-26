import { parseAbi } from "viem";

export const CONTRACT_ADDRESS = process.env.NEXT_PUBLIC_CONTRACT_ADDRESS as `0x${string}`;

export const PORTFOLIO_MANAGER_ABI = parseAbi([
  // Write
  "function depositAndAllocate(uint256 bnbPercent, uint256 busdPercent) payable",
  "function withdrawAll()",
  // Read
  "function getSupplyRates() view returns (uint256 bnbRate, uint256 busdRate)",
  "function blockRateToAPY(uint256 ratePerBlock) view returns (uint256)",
  "function getUserPosition(address user) view returns (uint256 vBNBShares, uint256 vBUSDShares, uint256 totalDeposited)",
  // Events
  "event Deposited(address indexed user, uint256 bnbAmount, uint256 bnbPercent, uint256 busdPercent)",
  "event Withdrawn(address indexed user, uint256 bnbReturned)",
]);
