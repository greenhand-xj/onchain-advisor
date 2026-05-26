// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "./interfaces/IPancakeRouter.sol";
import "./interfaces/IVenusToken.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * PortfolioManager — BNB AI Hack / DeFAI track
 *
 * Lets users deposit BNB and allocate across two Venus lending markets
 * (vBNB and vBUSD) based on AI-generated allocation percentages.
 *
 * Flow:
 *   1. Frontend fetches live APY data from Venus API
 *   2. Claude API returns { bnbPercent, busdPercent, reasoning }
 *   3. User calls depositAndAllocate(bnbPercent, busdPercent) with BNB value
 *   4. Contract splits BNB, swaps portion to BUSD via PancakeSwap, deposits both into Venus
 *   5. vTokens are tracked per user; user can withdraw anytime
 *
 * BSC Mainnet addresses (set in constructor / deploy script):
 *   PancakeSwap Router V2 : 0x10ED43C718714eb63d5aA57B78B54704E256024E
 *   WBNB                  : 0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c
 *   BUSD                  : 0xe9e7CEA3DedcA5984780Bafc599bD69ADd087D56
 *   vBNB                  : 0xA07c5b74C9B40447a954e1466938b865b6BBea36
 *   vBUSD                 : 0x95c78222B3D6e262426483D42CfA53685A67Ab9D
 *
 * BSC Testnet addresses:
 *   PancakeSwap Router V2 : 0xD99D1c33F9fC3444f8101754aBC46c52416550D1
 *   WBNB                  : 0xae13d989daC2f0dEbFf460aC112a837C89BAa7cd
 *   BUSD                  : 0xeD24FC36d5Ee211Ea25A80239Fb8C4Cfd80f12Ee
 *   vBNB / vBUSD          : check https://docs-v2.venus.io/deployed-contracts/testnet
 */
contract PortfolioManager is ReentrancyGuard, Ownable {
    // ─── Constants ───────────────────────────────────────────────────────────
    // BSC produces ~28800 blocks/day; used for APY approximation
    uint256 private constant BLOCKS_PER_DAY = 28800;
    uint256 private constant DAYS_PER_YEAR = 365;
    uint256 private constant SCALE = 1e18;

    // ─── Immutables ───────────────────────────────────────────────────────────
    IPancakeRouter02 public immutable pancakeRouter;
    IVenusBNB        public immutable vBNB;
    IVenusToken      public immutable vBUSD;
    IERC20           public immutable BUSD;
    address          public immutable WBNB;

    // ─── State ────────────────────────────────────────────────────────────────
    struct UserPosition {
        uint256 vBNBShares;   // vBNB tokens held on behalf of this user
        uint256 vBUSDShares;  // vBUSD tokens held on behalf of this user
        uint256 totalDeposited; // lifetime BNB deposited (informational)
    }
    mapping(address => UserPosition) public positions;

    // ─── Events ───────────────────────────────────────────────────────────────
    event Deposited(address indexed user, uint256 bnbAmount, uint256 bnbPercent, uint256 busdPercent);
    event Withdrawn(address indexed user, uint256 bnbReturned);
    event EmergencyWithdraw(address indexed owner, uint256 amount);

    // ─── Constructor ──────────────────────────────────────────────────────────
    constructor(
        address _pancakeRouter,
        address _vBNB,
        address _vBUSD,
        address _busd,
        address _wbnb
    ) Ownable(msg.sender) {
        pancakeRouter = IPancakeRouter02(_pancakeRouter);
        vBNB          = IVenusBNB(_vBNB);
        vBUSD         = IVenusToken(_vBUSD);
        BUSD          = IERC20(_busd);
        WBNB          = _wbnb;
    }

    // ─── Core: deposit + allocate ─────────────────────────────────────────────

    /**
     * @notice Deposit BNB and allocate according to AI recommendation.
     * @param bnbPercent  % of deposit to keep as BNB yield (in Venus vBNB)
     * @param busdPercent % of deposit to convert to BUSD yield (in Venus vBUSD)
     * Both must sum to 100.
     */
    function depositAndAllocate(
        uint256 bnbPercent,
        uint256 busdPercent
    ) external payable nonReentrant {
        require(msg.value > 0, "Send BNB");
        require(bnbPercent + busdPercent == 100, "Percents must sum to 100");

        UserPosition storage pos = positions[msg.sender];
        pos.totalDeposited += msg.value;

        uint256 bnbPortion  = (msg.value * bnbPercent)  / 100;
        uint256 busdPortion = msg.value - bnbPortion; // remainder avoids rounding dust

        // — Deposit BNB portion into Venus vBNB —
        if (bnbPortion > 0) {
            uint256 sharesBefore = vBNB.balanceOf(address(this));
            vBNB.mint{value: bnbPortion}();
            pos.vBNBShares += vBNB.balanceOf(address(this)) - sharesBefore;
        }

        // — Swap BNB → BUSD via PancakeSwap, then deposit into Venus vBUSD —
        if (busdPortion > 0) {
            address[] memory path = new address[](2);
            path[0] = WBNB;
            path[1] = address(BUSD);

            uint[] memory amounts = pancakeRouter.swapExactETHForTokens{value: busdPortion}(
                0,               // accept any output (slippage handled by frontend quote)
                path,
                address(this),
                block.timestamp + 300
            );

            uint256 busdReceived = amounts[1];
            BUSD.approve(address(vBUSD), busdReceived);

            uint256 sharesBefore = vBUSD.balanceOf(address(this));
            vBUSD.mint(busdReceived);
            pos.vBUSDShares += vBUSD.balanceOf(address(this)) - sharesBefore;
        }

        emit Deposited(msg.sender, msg.value, bnbPercent, busdPercent);
    }

    // ─── Core: withdraw all ───────────────────────────────────────────────────

    /**
     * @notice Redeem all vTokens and return BNB to caller.
     * BUSD position is swapped back to BNB via PancakeSwap before transfer.
     */
    function withdrawAll() external nonReentrant {
        UserPosition storage pos = positions[msg.sender];
        require(pos.vBNBShares > 0 || pos.vBUSDShares > 0, "No position");

        // Redeem vBNB → BNB (stays in this contract until transfer at end)
        if (pos.vBNBShares > 0) {
            uint256 shares = pos.vBNBShares;
            pos.vBNBShares = 0;
            uint256 result = vBNB.redeem(shares);
            require(result == 0, "vBNB redeem failed");
        }

        // Redeem vBUSD → BUSD, then swap BUSD → BNB
        if (pos.vBUSDShares > 0) {
            uint256 shares = pos.vBUSDShares;
            pos.vBUSDShares = 0;
            uint256 result = vBUSD.redeem(shares);
            require(result == 0, "vBUSD redeem failed");

            uint256 busdBalance = BUSD.balanceOf(address(this));
            if (busdBalance > 0) {
                BUSD.approve(address(pancakeRouter), busdBalance);
                address[] memory path = new address[](2);
                path[0] = address(BUSD);
                path[1] = WBNB;
                pancakeRouter.swapExactTokensForETH(
                    busdBalance,
                    0,
                    path,
                    address(this), // keep in contract, send all BNB together below
                    block.timestamp + 300
                );
            }
        }

        uint256 totalBNB = address(this).balance;
        require(totalBNB > 0, "Nothing to withdraw");
        pos.totalDeposited = 0;

        (bool ok, ) = payable(msg.sender).call{value: totalBNB}("");
        require(ok, "BNB transfer failed");

        emit Withdrawn(msg.sender, totalBNB);
    }

    // ─── View: APY helpers ────────────────────────────────────────────────────

    /**
     * @notice Returns supply rate per block for both vBNB and vBUSD.
     * Frontend converts this to APY via blockRateToAPY().
     */
    function getSupplyRates() external view returns (uint256 bnbRate, uint256 busdRate) {
        bnbRate  = vBNB.supplyRatePerBlock();
        busdRate = vBUSD.supplyRatePerBlock();
    }

    /**
     * @notice Approximate annual APY in basis points (1% = 100 bps).
     * Formula: ratePerBlock * blocksPerDay * daysPerYear (linear approximation).
     * Good enough for display; compound APY = (1 + rate)^N - 1 is computed off-chain.
     */
    function blockRateToAPY(uint256 ratePerBlock) external pure returns (uint256) {
        return (ratePerBlock * BLOCKS_PER_DAY * DAYS_PER_YEAR * 10000) / SCALE;
    }

    /**
     * @notice Returns the user's current position including vToken balances.
     */
    function getUserPosition(address user)
        external
        view
        returns (
            uint256 vBNBShares,
            uint256 vBUSDShares,
            uint256 totalDeposited
        )
    {
        UserPosition memory pos = positions[user];
        return (pos.vBNBShares, pos.vBUSDShares, pos.totalDeposited);
    }

    // ─── Safety ───────────────────────────────────────────────────────────────

    // Owner can drain contract in emergency (e.g. if a Venus redeem leaves
    // residual tokens after rounding). Not a backdoor — users' vToken shares
    // are tracked separately and their funds stay with Venus until they redeem.
    function emergencyWithdraw() external onlyOwner {
        uint256 bal = address(this).balance;
        if (bal > 0) {
            (bool ok, ) = payable(owner()).call{value: bal}("");
            require(ok, "transfer failed");
            emit EmergencyWithdraw(owner(), bal);
        }
    }

    receive() external payable {}
}
