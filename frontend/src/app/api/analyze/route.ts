import OpenAI from "openai";
import { NextRequest, NextResponse } from "next/server";

// ─── 支持任何 OpenAI 兼容接口 ─────────────────────────────────────────────────
// 在 .env.local 里配置以下三个变量，切换不同的模型服务：
//
//   Ollama（本地）:
//     LLM_BASE_URL=http://localhost:11434/v1
//     LLM_API_KEY=ollama
//     LLM_MODEL=llama3.2
//
//   LM Studio（本地）:
//     LLM_BASE_URL=http://localhost:1234/v1
//     LLM_API_KEY=lmstudio
//     LLM_MODEL=你加载的模型名
//
//   OpenRouter（在线，有免费模型）:
//     LLM_BASE_URL=https://openrouter.ai/api/v1
//     LLM_API_KEY=sk-or-你的key
//     LLM_MODEL=meta-llama/llama-3.1-8b-instruct:free
//
//   Anthropic Claude（通过 OpenRouter 中转）:
//     LLM_BASE_URL=https://openrouter.ai/api/v1
//     LLM_API_KEY=sk-or-你的key
//     LLM_MODEL=anthropic/claude-sonnet-4-5

const client = new OpenAI({
  baseURL: process.env.LLM_BASE_URL ?? "http://localhost:11434/v1",
  apiKey:  process.env.LLM_API_KEY  ?? "ollama",
});

const MODEL = process.env.LLM_MODEL ?? "llama3.2";

export interface AnalyzeRequest {
  bnbSupplyApy: number;
  busdSupplyApy: number;
  bnbPrice: number;
  amountBNB: number;
  riskTolerance: "low" | "medium" | "high";
  currentPosition?: {
    bnbPercent: number;
    busdPercent: number;
  };
}

export interface AnalyzeResponse {
  bnbPercent: number;
  busdPercent: number;
  estimatedApy: number;
  reasoning: string;
  riskLevel: "low" | "medium" | "high";
  warnings: string[];
}

const SYSTEM_PROMPT = `You are an expert DeFi portfolio advisor specializing in BNB Smart Chain (BSC) yield strategies.
Analyze real-time protocol data and provide clear, data-driven allocation recommendations.
Always return ONLY valid JSON with no markdown, no extra text, nothing outside the JSON object.`;

const MOCK_MODE = process.env.LLM_MOCK === "true";

export async function POST(req: NextRequest) {
  try {
    const body: AnalyzeRequest = await req.json();
    const { bnbSupplyApy, busdSupplyApy, bnbPrice, amountBNB, riskTolerance, currentPosition } = body;

    if (MOCK_MODE) {
      const bnbPercent = riskTolerance === "low" ? 30 : riskTolerance === "high" ? 70 : 50;
      const mock: AnalyzeResponse = {
        bnbPercent,
        busdPercent: 100 - bnbPercent,
        estimatedApy: parseFloat(
          ((bnbSupplyApy * bnbPercent + busdSupplyApy * (100 - bnbPercent)) / 100).toFixed(2)
        ),
        riskLevel: riskTolerance,
        reasoning: `[MOCK] With vBNB at ${bnbSupplyApy.toFixed(2)}% and vBUSD at ${busdSupplyApy.toFixed(2)}%, a ${riskTolerance} risk profile suggests ${bnbPercent}% in BNB and ${100 - bnbPercent}% in BUSD for a blended yield.`,
        warnings: bnbPrice < 400 ? ["BNB price is relatively low — consider higher stable allocation"] : [],
      };
      return NextResponse.json(mock);
    }

    const userPrompt = `
Analyze this BSC DeFi portfolio and return an allocation recommendation.

Live Protocol Data:
- Venus vBNB Supply APY: ${bnbSupplyApy.toFixed(2)}%
- Venus vBUSD Supply APY: ${busdSupplyApy.toFixed(2)}%
- BNB Price: $${bnbPrice.toFixed(2)}
- Investment: ${amountBNB} BNB (~$${(amountBNB * bnbPrice).toFixed(2)})

User Context:
- Risk tolerance: ${riskTolerance}
- Current allocation: ${currentPosition ? `${currentPosition.bnbPercent}% BNB / ${currentPosition.busdPercent}% BUSD` : "New position"}

Split the investment between:
1. Venus vBNB — keeps BNB price exposure, earns supply yield
2. Venus vBUSD — stable, no price risk, earns supply yield

Risk guidelines:
- low: 20-40% BNB max
- medium: 40-60% BNB
- high: 60-80% BNB

Return ONLY this JSON:
{"bnbPercent":60,"busdPercent":40,"estimatedApy":3.45,"riskLevel":"medium","reasoning":"2-3 sentences","warnings":[]}
`;

    const completion = await client.chat.completions.create({
      model: MODEL,
      max_tokens: 512,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user",   content: userPrompt },
      ],
    });

    const text = completion.choices[0]?.message?.content ?? "";

    // 剥掉模型可能返回的 ```json 标记
    const cleaned = text.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();

    // 提取第一个 {...} 块，防止模型在 JSON 外加了解释文字
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (!match) throw new Error(`Model returned non-JSON: ${cleaned.slice(0, 200)}`);

    const result: AnalyzeResponse = JSON.parse(match[0]);

    if (result.bnbPercent + result.busdPercent !== 100) {
      result.busdPercent = 100 - result.bnbPercent;
    }

    return NextResponse.json(result);
  } catch (err: any) {
    console.error("analyze error:", err);
    return NextResponse.json({ error: err.message ?? "Unknown error" }, { status: 500 });
  }
}
