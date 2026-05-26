export interface ProtocolData {
  bnbSupplyApy: number;   // e.g. 2.34 (percent)
  busdSupplyApy: number;
  bnbPrice: number;       // USD
  timestamp: number;
}

// Venus API returns vToken data including supply APY
const VENUS_API = "https://api.venus.io/api/vtoken";

// BSC mainnet vToken addresses we care about
const VBNB_ADDRESS  = "0xA07c5b74C9B40447a954e1466938b865b6BBea36";
const VBUSD_ADDRESS = "0x95c78222B3D6e262426483D42CfA53685A67Ab9D";

export async function fetchProtocolData(): Promise<ProtocolData> {
  const [venusRes, priceRes] = await Promise.all([
    fetch(VENUS_API).then((r) => r.json()),
    fetch("https://api.binance.com/api/v3/ticker/price?symbol=BNBUSDT").then((r) => r.json()),
  ]);

  const tokens: any[] = venusRes?.data?.markets ?? [];

  const findApy = (address: string): number => {
    const token = tokens.find(
      (t: any) => t.address?.toLowerCase() === address.toLowerCase()
    );
    // Venus API returns supplyApy as a string like "2.345678"
    return token ? parseFloat(token.supplyApy ?? "0") : 0;
  };

  return {
    bnbSupplyApy:  findApy(VBNB_ADDRESS),
    busdSupplyApy: findApy(VBUSD_ADDRESS),
    bnbPrice:      parseFloat(priceRes?.price ?? "0"),
    timestamp:     Date.now(),
  };
}
