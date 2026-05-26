"use client";

import { useState, useEffect } from "react";
import { useAccount, useReadContract, useWriteContract, useWaitForTransactionReceipt } from "wagmi";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { parseEther, formatEther } from "viem";
import { CONTRACT_ADDRESS, PORTFOLIO_MANAGER_ABI } from "@/lib/contracts";
import { fetchProtocolData, type ProtocolData } from "@/lib/protocolData";
import type { AnalyzeRequest, AnalyzeResponse } from "./api/analyze/route";

// ─── Sub-components ───────────────────────────────────────────────────────────

function StatCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
      <p className="text-xs text-zinc-500 uppercase tracking-wide mb-1">{label}</p>
      <p className="text-2xl font-bold text-[#F0B90B]">{value}</p>
      {sub && <p className="text-xs text-zinc-400 mt-1">{sub}</p>}
    </div>
  );
}

function AllocationBar({ bnbPercent, busdPercent }: { bnbPercent: number; busdPercent: number }) {
  return (
    <div className="w-full">
      <div className="flex text-xs text-zinc-400 mb-1 justify-between">
        <span>BNB {bnbPercent}%</span>
        <span>BUSD {busdPercent}%</span>
      </div>
      <div className="h-3 rounded-full bg-zinc-800 overflow-hidden flex">
        <div
          className="bg-[#F0B90B] transition-all duration-700"
          style={{ width: `${bnbPercent}%` }}
        />
        <div
          className="bg-blue-500 transition-all duration-700"
          style={{ width: `${busdPercent}%` }}
        />
      </div>
    </div>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────────

export default function Home() {
  const { address, isConnected } = useAccount();

  const [protocolData, setProtocolData] = useState<ProtocolData | null>(null);
  const [protocolLoading, setProtocolLoading] = useState(false);

  const [amountBNB, setAmountBNB] = useState("0.1");
  const [riskTolerance, setRiskTolerance] = useState<"low" | "medium" | "high">("medium");

  const [recommendation, setRecommendation] = useState<AnalyzeResponse | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const [txHash, setTxHash] = useState<`0x${string}` | undefined>();

  // ─── Contract reads ─────────────────────────────────────────────────────────

  const { data: userPosition, refetch: refetchPosition } = useReadContract({
    address: CONTRACT_ADDRESS,
    abi: PORTFOLIO_MANAGER_ABI,
    functionName: "getUserPosition",
    args: address ? [address] : undefined,
    query: { enabled: isConnected && !!address },
  });

  // ─── Contract writes ─────────────────────────────────────────────────────────

  const { writeContractAsync, isPending: writePending } = useWriteContract();
  const { isLoading: txLoading, isSuccess: txSuccess } = useWaitForTransactionReceipt({ hash: txHash });

  // ─── Effects ──────────────────────────────────────────────────────────────────

  useEffect(() => {
    loadProtocolData();
  }, []);

  useEffect(() => {
    if (txSuccess) refetchPosition();
  }, [txSuccess]);

  // ─── Handlers ─────────────────────────────────────────────────────────────────

  async function loadProtocolData() {
    setProtocolLoading(true);
    try {
      const data = await fetchProtocolData();
      setProtocolData(data);
    } catch (e: any) {
      console.error("Failed to fetch protocol data:", e);
    } finally {
      setProtocolLoading(false);
    }
  }

  async function getAIRecommendation() {
    if (!protocolData) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const req: AnalyzeRequest = {
        bnbSupplyApy:  protocolData.bnbSupplyApy,
        busdSupplyApy: protocolData.busdSupplyApy,
        bnbPrice:      protocolData.bnbPrice,
        amountBNB:     parseFloat(amountBNB) || 0.1,
        riskTolerance,
      };
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(req),
      });
      if (!res.ok) throw new Error(`API error ${res.status}`);
      const data: AnalyzeResponse = await res.json();
      setRecommendation(data);
    } catch (e: any) {
      setAiError(e.message ?? "Unknown error");
    } finally {
      setAiLoading(false);
    }
  }

  async function executeRecommendation() {
    if (!recommendation) return;
    try {
      const hash = await writeContractAsync({
        address: CONTRACT_ADDRESS,
        abi: PORTFOLIO_MANAGER_ABI,
        functionName: "depositAndAllocate",
        args: [BigInt(recommendation.bnbPercent), BigInt(recommendation.busdPercent)],
        value: parseEther(amountBNB),
      });
      setTxHash(hash);
    } catch (e: any) {
      setAiError(e.shortMessage ?? e.message ?? "Transaction failed");
    }
  }

  async function withdrawAll() {
    try {
      const hash = await writeContractAsync({
        address: CONTRACT_ADDRESS,
        abi: PORTFOLIO_MANAGER_ABI,
        functionName: "withdrawAll",
      });
      setTxHash(hash);
    } catch (e: any) {
      setAiError(e.shortMessage ?? e.message ?? "Withdraw failed");
    }
  }

  // ─── Derived state ────────────────────────────────────────────────────────────

  const hasPosition = userPosition &&
    (userPosition[0] > 0n || userPosition[1] > 0n);

  const depositedBNB = userPosition
    ? parseFloat(formatEther(userPosition[2])).toFixed(4)
    : "0";

  // ─── Render ───────────────────────────────────────────────────────────────────

  return (
    <main className="min-h-screen bg-zinc-950 text-white">
      {/* Header */}
      <header className="border-b border-zinc-800 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-[#F0B90B] flex items-center justify-center text-black font-bold text-sm">
            AI
          </div>
          <span className="font-semibold text-lg">OnChain Advisor</span>
          <span className="text-xs bg-zinc-800 text-zinc-400 px-2 py-0.5 rounded">BSC DeFAI</span>
        </div>
        <ConnectButton />
      </header>

      <div className="max-w-2xl mx-auto px-4 py-10 space-y-6">

        {/* Protocol Stats */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-zinc-400 uppercase tracking-wide">
              Live Protocol Data
            </h2>
            <button
              onClick={loadProtocolData}
              disabled={protocolLoading}
              className="text-xs text-[#F0B90B] hover:underline disabled:opacity-40"
            >
              {protocolLoading ? "Loading..." : "Refresh"}
            </button>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <StatCard
              label="Venus vBNB APY"
              value={protocolData ? `${protocolData.bnbSupplyApy.toFixed(2)}%` : "—"}
              sub="Supply yield"
            />
            <StatCard
              label="Venus vBUSD APY"
              value={protocolData ? `${protocolData.busdSupplyApy.toFixed(2)}%` : "—"}
              sub="Stable yield"
            />
            <StatCard
              label="BNB Price"
              value={protocolData ? `$${protocolData.bnbPrice.toFixed(0)}` : "—"}
              sub="Binance spot"
            />
          </div>
        </section>

        {/* Current Position */}
        {isConnected && hasPosition && (
          <section className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-semibold text-zinc-400 uppercase tracking-wide">
              Your Position
            </h2>
            <p className="text-zinc-300">
              Total deposited: <span className="text-white font-semibold">{depositedBNB} BNB</span>
            </p>
            <button
              onClick={withdrawAll}
              disabled={writePending || txLoading}
              className="text-sm text-red-400 hover:text-red-300 underline disabled:opacity-40"
            >
              {txLoading ? "Withdrawing..." : "Withdraw All"}
            </button>
          </section>
        )}

        {/* AI Advisor */}
        {isConnected ? (
          <section className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-5">
            <h2 className="text-sm font-semibold text-zinc-400 uppercase tracking-wide">
              AI Portfolio Advisor
            </h2>

            {/* Inputs */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-zinc-500 mb-1">Amount (BNB)</label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={amountBNB}
                  onChange={(e) => setAmountBNB(e.target.value)}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-[#F0B90B]"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-500 mb-1">Risk Tolerance</label>
                <select
                  value={riskTolerance}
                  onChange={(e) => setRiskTolerance(e.target.value as any)}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-[#F0B90B]"
                >
                  <option value="low">Low — prefer stable</option>
                  <option value="medium">Medium — balanced</option>
                  <option value="high">High — maximize BNB</option>
                </select>
              </div>
            </div>

            {/* Ask AI button */}
            <button
              onClick={getAIRecommendation}
              disabled={aiLoading || !protocolData}
              className="w-full bg-[#F0B90B] hover:bg-yellow-400 disabled:opacity-40 text-black font-semibold rounded-xl py-3 transition-colors"
            >
              {aiLoading ? "Analyzing with AI..." : "Ask AI Advisor"}
            </button>

            {/* Error */}
            {aiError && (
              <p className="text-sm text-red-400 bg-red-950 border border-red-800 rounded-lg px-3 py-2">
                {aiError}
              </p>
            )}

            {/* Recommendation */}
            {recommendation && (
              <div className="space-y-4 border-t border-zinc-800 pt-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">AI Recommendation</span>
                  <span className="text-xs bg-zinc-800 text-zinc-300 px-2 py-0.5 rounded">
                    Est. APY: {recommendation.estimatedApy.toFixed(2)}%
                  </span>
                </div>

                <AllocationBar
                  bnbPercent={recommendation.bnbPercent}
                  busdPercent={recommendation.busdPercent}
                />

                <p className="text-sm text-zinc-300 leading-relaxed">
                  {recommendation.reasoning}
                </p>

                {recommendation.warnings.length > 0 && (
                  <ul className="space-y-1">
                    {recommendation.warnings.map((w, i) => (
                      <li key={i} className="text-xs text-yellow-400 flex gap-2">
                        <span>⚠</span>
                        <span>{w}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {/* Execute */}
                <button
                  onClick={executeRecommendation}
                  disabled={writePending || txLoading}
                  className="w-full border border-[#F0B90B] text-[#F0B90B] hover:bg-[#F0B90B] hover:text-black font-semibold rounded-xl py-3 transition-colors disabled:opacity-40"
                >
                  {writePending
                    ? "Waiting for wallet..."
                    : txLoading
                    ? "Confirming on-chain..."
                    : `Execute — Deposit ${amountBNB} BNB`}
                </button>

                {txSuccess && (
                  <p className="text-sm text-green-400 text-center">
                    Transaction confirmed! Position updated.
                  </p>
                )}
              </div>
            )}
          </section>
        ) : (
          <div className="text-center py-16 text-zinc-500">
            <p className="text-lg mb-2">Connect your wallet to get started</p>
            <p className="text-sm">Supports MetaMask, WalletConnect, and more</p>
          </div>
        )}

        {/* Footer */}
        <footer className="text-center text-xs text-zinc-600 pt-4">
          Built for BNB AI Hack 2026 · USDX DeFAI Track · Not financial advice
        </footer>
      </div>
    </main>
  );
}
