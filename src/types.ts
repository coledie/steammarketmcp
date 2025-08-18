export interface SteamMarketItem {
  name: string;
  hashName: string;
  appId?: number;
  type?: string;
  marketName?: string;
  sellPrice?: number;
  sellPriceText?: string;
  quantity?: number;
  iconUrl?: string;
  marketable?: boolean;
  tradable?: boolean;
}

export interface SteamPriceData {
  success: boolean;
  lowestPrice?: string;
  volume?: string;
  medianPrice?: string;
  currency: string;
  timestamp: number;
}

export interface SteamPricePoint {
  date: string;
  price: number;
  volume: number;
}

export interface SteamPriceHistory {
  success: boolean;
  itemName: string;
  appId: number;
  prices: SteamPricePoint[];
  period: number;
  totalDataPoints: number;
}

export interface SteamMarketListing {
  listingId: string;
  price: number;
  currencyId: number;
  fee: number;
  steamFee: number;
  publisherFee: number;
  asset: {
    id?: string;
    amount?: string;
    market_actions?: any[];
  };
}

export interface SteamGameInfo {
  appId: number;
  name: string;
  type: string;
  isFree: boolean;
  shortDescription?: string;
  headerImage?: string;
  website?: string;
  developers?: string[];
  publishers?: string[];
  categories?: string[];
  genres?: string[];
  releaseDate?: string;
}

export interface SteamApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  timestamp: number;
}

export interface CacheOptions {
  ttl?: number; // Time to live in seconds
  checkperiod?: number; // Check period for expired keys
  useClones?: boolean; // Clone objects when storing/retrieving
}

export interface LogLevel {
  ERROR: 0;
  WARN: 1;
  INFO: 2;
  DEBUG: 3;
}

export interface ServerConfig {
  steamApiKey?: string;
  port?: number;
  logLevel?: keyof LogLevel;
  cache?: CacheOptions;
  rateLimit?: {
    windowMs: number;
    maxRequests: number;
  };
}

export class SteamApiError extends Error {
  public statusCode: number;
  
  constructor(message: string, statusCode: number = 500) {
    super(message);
    this.name = 'SteamApiError';
    this.statusCode = statusCode;
    
    // Maintains proper stack trace for where our error was thrown
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, SteamApiError);
    }
  }
}

export interface SearchMarketItemsArgs {
  query: string;
  appId?: number;
  category?: string;
  maxResults?: number;
}

export interface GetItemPriceArgs {
  itemName: string;
  appId: number;
  currency?: string;
}

export interface GetPriceHistoryArgs {
  itemName: string;
  appId: number;
  days?: number;
}

export interface GetMarketListingsArgs {
  itemName: string;
  appId: number;
  maxListings?: number;
}

export interface GetPopularItemsArgs {
  appId?: number;
  category?: string;
  limit?: number;
}

// Common Steam App IDs for reference
export const STEAM_APPS = {
  COUNTER_STRIKE_2: 730,
  DOTA_2: 570,
  TEAM_FORTRESS_2: 440,
  RUST: 252490,
  PUBG: 578080,
  FALL_GUYS: 1097150,
  PORTAL_2: 620,
  LEFT_4_DEAD_2: 550,
  GARRY_MOD: 4000,
  DEAD_BY_DAYLIGHT: 381210
} as const;

// Extended game list with market-enabled games
export const MARKET_ENABLED_GAMES = {
  'Counter-Strike 2': { appId: 730, hasMarket: true, categories: ['weapon', 'sticker', 'case', 'key', 'graffiti', 'music'] },
  'Dota 2': { appId: 570, hasMarket: true, categories: ['hero', 'courier', 'ward', 'immortal', 'arcana', 'treasure'] },
  'Team Fortress 2': { appId: 440, hasMarket: true, categories: ['primary', 'secondary', 'melee', 'hat', 'misc', 'action'] },
  'Rust': { appId: 252490, hasMarket: true, categories: ['clothing', 'weapon', 'building', 'misc'] },
  'PUBG: BATTLEGROUNDS': { appId: 578080, hasMarket: true, categories: ['clothing', 'weapon', 'vehicle', 'parachute'] },
  'Fall Guys': { appId: 1097150, hasMarket: true, categories: ['costume', 'pattern', 'color', 'emote'] },
  'Portal 2': { appId: 620, hasMarket: true, categories: ['robot'] },
  'Left 4 Dead 2': { appId: 550, hasMarket: true, categories: ['weapon'] },
  'Garrys Mod': { appId: 4000, hasMarket: true, categories: ['misc'] },
  'Dead by Daylight': { appId: 381210, hasMarket: true, categories: ['character', 'charm', 'outfit'] },
  'Rocket League': { appId: 252950, hasMarket: false, categories: [] }, // Steam trading disabled
  'Age of Empires II: Definitive Edition': { appId: 813780, hasMarket: true, categories: ['portrait', 'cheat'] },
  'Warframe': { appId: 230410, hasMarket: false, categories: [] }, // Steam trading disabled
  'Path of Exile': { appId: 238960, hasMarket: false, categories: [] }, // Steam trading disabled
  'The Elder Scrolls Online': { appId: 306130, hasMarket: false, categories: [] }, // Steam trading disabled
  'Artifact': { appId: 583950, hasMarket: true, categories: ['card'] },
  'Steamworld Dig 2': { appId: 571310, hasMarket: true, categories: ['trading_card'] },
  'PAYDAY 2': { appId: 218620, hasMarket: true, categories: ['weapon', 'mask', 'material', 'pattern', 'color'] },
  'Killing Floor 2': { appId: 232090, hasMarket: true, categories: ['weapon', 'cosmetic'] },
  'Unturned': { appId: 304930, hasMarket: true, categories: ['skin'] },
  'H1Z1': { appId: 433850, hasMarket: true, categories: ['skin'] },
  'Robocraft': { appId: 301520, hasMarket: true, categories: ['part'] },
  'Age of Empires III: Definitive Edition': { appId: 933110, hasMarket: true, categories: ['portrait'] }
} as const;