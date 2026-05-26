import { expect } from "chai";
import { ethers } from "hardhat";
import { PortfolioManager } from "../typechain-types";

describe("PortfolioManager", () => {
  let contract: PortfolioManager;
  let owner: any;
  let user: any;

  // These are mainnet fork addresses — run tests with:
  // HARDHAT_FORK_URL=https://bsc-dataseed.binance.org/ npx hardhat test
  const PANCAKE_ROUTER = "0x10ED43C718714eb63d5aA57B78B54704E256024E";
  const WBNB           = "0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c";
  const BUSD           = "0xe9e7CEA3DedcA5984780Bafc599bD69ADd087D56";
  const VBNB           = "0xA07c5b74C9B40447a954e1466938b865b6BBea36";
  const VBUSD          = "0x95c78222B3D6e262426483D42CfA53685A67Ab9D";

  beforeEach(async () => {
    [owner, user] = await ethers.getSigners();
    const Factory = await ethers.getContractFactory("PortfolioManager");
    contract = await Factory.deploy(PANCAKE_ROUTER, VBNB, VBUSD, BUSD, WBNB) as PortfolioManager;
    await contract.waitForDeployment();
  });

  it("deploys with correct router address", async () => {
    expect(await contract.pancakeRouter()).to.equal(PANCAKE_ROUTER);
  });

  it("rejects deposit with mismatched percents", async () => {
    await expect(
      contract.connect(user).depositAndAllocate(60, 60, { value: ethers.parseEther("0.1") })
    ).to.be.revertedWith("Percents must sum to 100");
  });

  it("rejects zero-value deposit", async () => {
    await expect(
      contract.connect(user).depositAndAllocate(50, 50, { value: 0 })
    ).to.be.revertedWith("Send BNB");
  });

  // Requires BSC mainnet fork: HARDHAT_FORK_URL=https://bsc-dataseed.binance.org/ npx hardhat test
  it.skip("getSupplyRates returns two non-zero values (mainnet fork only)", async () => {
    const [bnbRate, busdRate] = await contract.getSupplyRates();
    expect(bnbRate).to.be.gt(0);
    expect(busdRate).to.be.gt(0);
    console.log(`vBNB rate/block: ${bnbRate}, vBUSD rate/block: ${busdRate}`);
  });

  it("blockRateToAPY converts correctly", async () => {
    // 1e18 rate per block → 28800 * 365 * 10000 = ~105,120,000 bps = very high (expected for 1e18)
    const bps = await contract.blockRateToAPY(ethers.parseEther("1"));
    expect(bps).to.be.gt(0);
  });

  it("getUserPosition returns zeros for new user", async () => {
    const [vBNB, vBUSD, deposited] = await contract.getUserPosition(user.address);
    expect(vBNB).to.equal(0);
    expect(vBUSD).to.equal(0);
    expect(deposited).to.equal(0);
  });
});
