import axios, { AxiosInstance, AxiosError } from 'axios';
import { CacheManager } from './cache.js';
import { Logger } from './logger.js';
import { 
  SteamMarketItem, 
  SteamPriceData, 
  SteamPriceHistory, 
  SteamMarketListing,
  SteamApiError,
  MARKET_ENABLED_GAMES 
} from './types';

export class SteamMarketAPI {
  private client: AxiosInstance;
  private cache: CacheManager;
  private logger: Logger;
  private apiKey?: string;
  private rateLimitDelay = 1000; // 1 second between requests
  private lastRequestTime = 0;

  constructor(apiKey: string | undefined, cache: CacheManager, logger: Logger) {
    this.apiKey = apiKey;
    this.cache = cache;
    this.logger = logger;

    this.client = axios.create({
      timeout: 30000,
      headers: {
        'User-Agent': 'Steam Market MCP Server/1.0.0',
        'Accept': 'application/json',
      },
    });

    this.setupInterceptors();
  }

  private setupInterceptors() {
    // Rate limiting interceptor
    this.client.interceptors.request.use(async (config) => {
      const now = Date.now();
      const timeSinceLastRequest = now - this.lastRequestTime;
      
      if (timeSinceLastRequest < this.rateLimitDelay) {
        const delay = this.rateLimitDelay - timeSinceLastRequest;
        this.logger.debug(`Rate limiting: waiting ${delay}ms`);
        await new Promise(resolve => setTimeout(resolve, delay));
      }
      
      this.lastRequestTime = Date.now();
      return config;
    });

    // Response interceptor for error handling
    this.client.interceptors.response.use(
      (response) => response,
      (error: AxiosError) => {
        this.logger.error('Steam API request failed:', {
          url: error.config?.url,
          status: error.response?.status,
          message: error.message
        });
        
        if (error.response?.status === 429) {
          throw new SteamApiError('Rate limit exceeded. Please try again later.', 429);
        }
        
        if (error.response?.status === 503) {
          throw new SteamApiError('Steam API is temporarily unavailable.', 503);
        }
        
        throw new SteamApiError(`Steam API error: ${error.message}`, error.response?.status || 500);
      }
    );
  }

  async searchMarketItems(
    query: string, 
    appId?: number, 
    category?: string, 
    maxResults: number = 10
  ): Promise<SteamMarketItem[]> {
    const cacheKey = `search:${query}:${appId}:${category}:${maxResults}`;
    const cached = this.cache.get<SteamMarketItem[]>(cacheKey);
    
    if (cached) {
      this.logger.debug(`Cache hit for search: ${query}`);
      return cached;
    }

    try {
      const params: any = {
        query,
        count: maxResults,
        sort_column: 'popular',
        sort_dir: 'desc'
      };

      if (appId) {
        params.appid = appId;
      }

      if (category) {
        params.category = category;
      }

      const response = await this.client.get(
        'https://steamcommunity.com/market/search/render/',
        { params }
      );

      const items: SteamMarketItem[] = response.data.results?.map((item: any) => ({
        name: item.name || item.hash_name,
        hashName: item.hash_name,
        appId: item.asset_description?.appid || appId,
        type: item.asset_description?.type,
        marketName: item.market_name,
        sellPrice: item.sell_price,
        sellPriceText: item.sell_price_text,
        quantity: item.sell_listings,
        iconUrl: item.asset_description?.icon_url,
        marketable: item.asset_description?.marketable === 1,
        tradable: item.asset_description?.tradable === 1
      })) || [];

      this.cache.set(cacheKey, items, 300); // Cache for 5 minutes
      this.logger.info(`Found ${items.length} items for query: ${query}`);
      
      return items;
    } catch (error) {
      this.logger.error(`Search failed for query: ${query}`, error);
      throw error;
    }
  }

  async getItemPrice(itemName: string, appId: number, currency: string = 'USD'): Promise<SteamPriceData> {
    const cacheKey = `price:${itemName}:${appId}:${currency}`;
    const cached = this.cache.get<SteamPriceData>(cacheKey);
    
    if (cached) {
      this.logger.debug(`Cache hit for price: ${itemName}`);
      return cached;
    }

    try {
      const response = await this.client.get(
        `https://steamcommunity.com/market/priceoverview/`,
        {
          params: {
            currency: this.getCurrencyCode(currency),
            appid: appId,
            market_hash_name: itemName
          }
        }
      );

      if (!response.data.success) {
        throw new SteamApiError(`Failed to get price for ${itemName}`, 404);
      }

      const priceData: SteamPriceData = {
        success: response.data.success,
        lowestPrice: response.data.lowest_price,
        volume: response.data.volume,
        medianPrice: response.data.median_price,
        currency,
        timestamp: Date.now()
      };

      this.cache.set(cacheKey, priceData, 60); // Cache for 1 minute
      this.logger.info(`Retrieved price for: ${itemName}`);
      
      return priceData;
    } catch (error) {
      this.logger.error(`Failed to get price for: ${itemName}`, error);
      throw error;
    }
  }

  async getPriceHistory(itemName: string, appId: number, days: number = 30): Promise<SteamPriceHistory> {
    const cacheKey = `history:${itemName}:${appId}:${days}`;
    const cached = this.cache.get<SteamPriceHistory>(cacheKey);
    
    if (cached) {
      this.logger.debug(`Cache hit for price history: ${itemName}`);
      return cached;
    }

    try {
      const response = await this.client.get(
        `https://steamcommunity.com/market/pricehistory/`,
        {
          params: {
            appid: appId,
            market_hash_name: itemName
          }
        }
      );

      if (!response.data.success) {
        throw new SteamApiError(`Failed to get price history for ${itemName}`, 404);
      }

      const rawPrices = response.data.prices || [];
      const cutoffDate = Date.now() - (days * 24 * 60 * 60 * 1000);
      
      const filteredPrices = rawPrices
        .filter((price: any[]) => new Date(price[0]).getTime() > cutoffDate)
        .map((price: any[]) => ({
          date: price[0],
          price: parseFloat(price[1]),
          volume: parseInt(price[2])
        }));

      const history: SteamPriceHistory = {
        success: true,
        itemName,
        appId,
        prices: filteredPrices,
        period: days,
        totalDataPoints: filteredPrices.length
      };

      this.cache.set(cacheKey, history, 1800); // Cache for 30 minutes
      this.logger.info(`Retrieved ${filteredPrices.length} price points for: ${itemName}`);
      
      return history;
    } catch (error) {
      this.logger.error(`Failed to get price history for: ${itemName}`, error);
      throw error;
    }
  }

  async getMarketListings(itemName: string, appId: number, maxListings: number = 10): Promise<SteamMarketListing[]> {
    const cacheKey = `listings:${itemName}:${appId}:${maxListings}`;
    const cached = this.cache.get<SteamMarketListing[]>(cacheKey);
    
    if (cached) {
      this.logger.debug(`Cache hit for listings: ${itemName}`);
      return cached;
    }

    try {
      const response = await this.client.get(
        `https://steamcommunity.com/market/listings/${appId}/${encodeURIComponent(itemName)}/render/`,
        {
          params: {
            query: '',
            start: 0,
            count: maxListings,
            currency: 1, // USD
            format: 'json'
          }
        }
      );

      const listings: SteamMarketListing[] = response.data.listinginfo ? 
        Object.values(response.data.listinginfo).map((listing: any) => ({
          listingId: listing.listingid,
          price: listing.converted_price,
          currencyId: listing.converted_currencyid,
          fee: listing.converted_fee,
          steamFee: listing.converted_steam_fee,
          publisherFee: listing.converted_publisher_fee,
          asset: {
            id: listing.asset?.id,
            amount: listing.asset?.amount,
            market_actions: listing.asset?.market_actions
          }
        })) : [];

      this.cache.set(cacheKey, listings, 120); // Cache for 2 minutes
      this.logger.info(`Retrieved ${listings.length} listings for: ${itemName}`);
      
      return listings;
    } catch (error) {
      this.logger.error(`Failed to get listings for: ${itemName}`, error);
      throw error;
    }
  }

  async getPopularItems(appId?: number, category?: string, limit: number = 20): Promise<SteamMarketItem[]> {
    const cacheKey = `popular:${appId}:${category}:${limit}`;
    const cached = this.cache.get<SteamMarketItem[]>(cacheKey);
    
    if (cached) {
      this.logger.debug('Cache hit for popular items');
      return cached;
    }

    try {
      const params: any = {
        count: limit,
        sort_column: 'quantity',
        sort_dir: 'desc'
      };

      if (appId) {
        params.appid = appId;
      }

      if (category) {
        params.category = category;
      }

      const response = await this.client.get(
        'https://steamcommunity.com/market/search/render/',
        { params }
      );

      const items: SteamMarketItem[] = response.data.results?.map((item: any) => ({
        name: item.name || item.hash_name,
        hashName: item.hash_name,
        appId: item.asset_description?.appid || appId,
        type: item.asset_description?.type,
        marketName: item.market_name,
        sellPrice: item.sell_price,
        sellPriceText: item.sell_price_text,
        quantity: item.sell_listings,
        iconUrl: item.asset_description?.icon_url,
        marketable: item.asset_description?.marketable === 1,
        tradable: item.asset_description?.tradable === 1
      })) || [];

      this.cache.set(cacheKey, items, 600); // Cache for 10 minutes
      this.logger.info(`Retrieved ${items.length} popular items`);
      
      return items;
    } catch (error) {
      this.logger.error('Failed to get popular items', error);
      throw error;
    }
  }

  private getCurrencyCode(currency: string): number {
    const codes: { [key: string]: number } = {
      'USD': 1,
      'GBP': 2,
      'EUR': 3,
      'CHF': 4,
      'RUB': 5,
      'PLN': 6,
      'BRL': 7,
      'JPY': 8,
      'NOK': 9,
      'IDR': 10,
      'MYR': 11,
      'PHP': 12,
      'SGD': 13,
      'THB': 14,
      'VND': 15,
      'KRW': 16,
      'TRY': 17,
      'UAH': 18,
      'MXN': 19,
      'CAD': 20,
      'AUD': 21,
      'NZD': 22,
      'CNY': 23,
      'INR': 24,
      'CLP': 25,
      'PEN': 26,
      'COP': 27,
      'ZAR': 28,
      'HKD': 29,
      'TWD': 30,
      'SAR': 31,
      'AED': 32
    };
    
    return codes[currency.toUpperCase()] || 1; // Default to USD
  }

  async getAllGameItems(appId: number, limit: number = 100): Promise<SteamMarketItem[]> {
    const cacheKey = `allitems:${appId}:${limit}`;
    const cached = this.cache.get<SteamMarketItem[]>(cacheKey);
    
    if (cached) {
      this.logger.debug(`Cache hit for all items: ${appId}`);
      return cached;
    }

    try {
      // Use the search endpoint with no query to get all items
      const response = await this.client.get(
        'https://steamcommunity.com/market/search/render/',
        {
          params: {
            query: '', // Empty query to get all items
            appid: appId,
            count: limit,
            sort_column: 'quantity',
            sort_dir: 'desc',
            norender: 1 // Get raw data without HTML rendering
          }
        }
      );

      const items: SteamMarketItem[] = response.data.results?.map((item: any) => ({
        name: item.name || item.hash_name,
        hashName: item.hash_name,
        appId: item.asset_description?.appid || appId,
        type: item.asset_description?.type,
        marketName: item.market_name,
        sellPrice: item.sell_price,
        sellPriceText: item.sell_price_text,
        quantity: item.sell_listings,
        iconUrl: item.asset_description?.icon_url,
        marketable: item.asset_description?.marketable === 1,
        tradable: item.asset_description?.tradable === 1
      })) || [];

      this.cache.set(cacheKey, items, 1800); // Cache for 30 minutes
      this.logger.info(`Retrieved ${items.length} items for app ${appId}`);
      
      return items;
    } catch (error) {
      this.logger.error(`Failed to get all items for app ${appId}`, error);
      throw error;
    }
  }

  async searchMarketItemsAdvanced(
    query: string,
    appId?: number,
    category?: string,
    quality?: string,
    exterior?: string,
    maxResults: number = 10
  ): Promise<SteamMarketItem[]> {
    const cacheKey = `search_advanced:${query}:${appId}:${category}:${quality}:${exterior}:${maxResults}`;
    const cached = this.cache.get<SteamMarketItem[]>(cacheKey);
    
    if (cached) {
      this.logger.debug(`Cache hit for advanced search: ${query}`);
      return cached;
    }

    try {
      // Build enhanced search query
      let searchQuery = query;
      
      // Add quality filters (Factory New, Minimal Wear, etc.)
      if (exterior) {
        const exteriorMap: { [key: string]: string } = {
          'fn': 'Factory New',
          'factory new': 'Factory New',
          'mw': 'Minimal Wear',
          'minimal wear': 'Minimal Wear',
          'ft': 'Field-Tested',
          'field tested': 'Field-Tested',
          'ww': 'Well-Worn',
          'well worn': 'Well-Worn',
          'bs': 'Battle-Scarred',
          'battle scarred': 'Battle-Scarred'
        };
        
        const exteriorFull = exteriorMap[exterior.toLowerCase()] || exterior;
        searchQuery = `${searchQuery} (${exteriorFull})`;
      }

      // Add quality filters for specific items
      if (quality) {
        searchQuery = `${searchQuery} ${quality}`;
      }

      const params: any = {
        query: searchQuery,
        count: maxResults,
        sort_column: 'popular',
        sort_dir: 'desc',
        norender: 1
      };

      if (appId) {
        params.appid = appId;
      }

      if (category) {
        params.category = category;
      }

      const response = await this.client.get(
        'https://steamcommunity.com/market/search/render/',
        { params }
      );

      const items: SteamMarketItem[] = response.data.results?.map((item: any) => ({
        name: item.name || item.hash_name,
        hashName: item.hash_name,
        appId: item.asset_description?.appid || appId,
        type: item.asset_description?.type,
        marketName: item.market_name,
        sellPrice: item.sell_price,
        sellPriceText: item.sell_price_text,
        quantity: item.sell_listings,
        iconUrl: item.asset_description?.icon_url,
        marketable: item.asset_description?.marketable === 1,
        tradable: item.asset_description?.tradable === 1
      })) || [];

      this.cache.set(cacheKey, items, 300); // Cache for 5 minutes
      this.logger.info(`Found ${items.length} items for advanced search: ${searchQuery}`);
      
      return items;
    } catch (error) {
      this.logger.error(`Advanced search failed for query: ${query}`, error);
      throw error;
    }
  }

  // Get all supported games
  public getSupportedGames(): Array<{
    appId: number;
    name: string;
    hasMarket: boolean;
    categories: string[];
  }> {
    return Object.entries(MARKET_ENABLED_GAMES).map(([name, data]) => ({
      appId: data.appId,
      name,
      hasMarket: data.hasMarket,
      categories: [...data.categories] // Convert readonly array to mutable array
    }));
  }

  // Get all items for a specific game
  public async getGameItems(gameName: string, limit: number = 100): Promise<SteamMarketItem[]> {
    const game = (MARKET_ENABLED_GAMES as any)[gameName];
    if (!game) {
      throw new SteamApiError(`Game "${gameName}" not found. Use getSupportedGames() to see available games.`);
    }

    if (!game.hasMarket) {
      throw new SteamApiError(`Game "${gameName}" does not have marketplace support.`);
    }

    const cacheKey = `game_items_${gameName}_${limit}`;
    const cached = this.cache.get<SteamMarketItem[]>(cacheKey);
    if (cached) {
      this.logger.info(`Cache hit for game items: ${gameName}`);
      return cached;
    }

    try {
      const response = await this.client.get(
        'https://steamcommunity.com/market/search/render/',
        {
          params: {
            query: '',
            count: limit,
            start: 0,
            appid: game.appId,
            sort_column: 'quantity',
            sort_dir: 'desc',
            norender: 1
          }
        }
      );

      this.logger.info(`Fetching game items for ${gameName} (App ID: ${game.appId})`);

      if (!response.data.success) {
        throw new SteamApiError('Steam API returned unsuccessful response for game items');
      }

      const items: SteamMarketItem[] = (response.data.results || []).map((item: any) => ({
        name: item.name,
        hashName: item.hash_name || item.market_name,
        sellPrice: item.sell_price,
        sellPriceText: item.sell_price_text,
        appId: game.appId,
        type: item.type,
        iconUrl: item.asset_description?.icon_url ? 
          `https://community.cloudflare.steamstatic.com/economy/image/${item.asset_description.icon_url}` : '',
        tradable: item.asset_description?.tradable === 1,
        marketable: item.asset_description?.marketable === 1,
        quantity: item.sell_listings || 0,
        marketName: item.market_name
      }));

      this.cache.set(cacheKey, items, 300); // Cache for 5 minutes
      this.logger.info(`Found ${items.length} items for ${gameName}`);
      return items;

    } catch (error) {
      this.logger.error(`Error fetching game items for ${gameName}:`, error);
      if (error instanceof SteamApiError) {
        throw error;
      }
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      throw new SteamApiError(`Failed to fetch game items for ${gameName}: ${errorMessage}`);
    }
  }

  // Search items within a specific game with advanced filters
  public async searchGameItems(
    gameName: string,
    query: string,
    options: {
      limit?: number;
      category?: string;
      exterior?: string;
      quality?: string;
      minPrice?: number;
      maxPrice?: number;
    } = {}
  ): Promise<SteamMarketItem[]> {
    const game = (MARKET_ENABLED_GAMES as any)[gameName];
    if (!game) {
      throw new SteamApiError(`Game "${gameName}" not found. Use getSupportedGames() to see available games.`);
    }

    if (!game.hasMarket) {
      throw new SteamApiError(`Game "${gameName}" does not have marketplace support.`);
    }

    const {
      limit = 50,
      category,
      exterior,
      quality,
      minPrice,
      maxPrice
    } = options;

    // Build search query with filters
    let searchQuery = query;
    
    if (exterior) {
      const mappedExterior = this.mapExteriorCondition(exterior);
      searchQuery = searchQuery ? `${searchQuery} ${mappedExterior}` : mappedExterior;
    }

    if (quality) {
      searchQuery = searchQuery ? `${searchQuery} ${quality}` : quality;
    }

    if (category && game.categories.includes(category)) {
      // Some games have specific category filters
      if (gameName === 'Counter-Strike 2' || gameName === 'Counter-Strike: Global Offensive') {
        const categoryMap: Record<string, string> = {
          'weapon': 'weapon',
          'knife': 'knife',
          'gloves': 'gloves',
          'sticker': 'sticker',
          'case': 'case',
          'key': 'key'
        };
        if (categoryMap[category.toLowerCase()]) {
          searchQuery = searchQuery ? `${searchQuery} ${categoryMap[category.toLowerCase()]}` : categoryMap[category.toLowerCase()];
        }
      }
    }

    const cacheKey = `game_search_${gameName}_${searchQuery}_${JSON.stringify(options)}`;
    const cached = this.cache.get<SteamMarketItem[]>(cacheKey);
    if (cached) {
      this.logger.info(`Cache hit for game search: ${gameName} - ${searchQuery}`);
      return cached;
    }

    try {
      const response = await this.client.get(
        'https://steamcommunity.com/market/search/render/',
        {
          params: {
            query: searchQuery,
            count: limit,
            start: 0,
            appid: game.appId,
            sort_column: 'quantity',
            sort_dir: 'desc',
            norender: 1
          }
        }
      );

      this.logger.info(`Searching game items: ${gameName} - "${searchQuery}"`);

      if (!response.data.success) {
        throw new SteamApiError('Steam API returned unsuccessful response for game search');
      }

      let items: SteamMarketItem[] = (response.data.results || []).map((item: any) => ({
        name: item.name,
        hashName: item.hash_name || item.market_name,
        sellPrice: item.sell_price,
        sellPriceText: item.sell_price_text,
        appId: game.appId,
        type: item.type,
        iconUrl: item.asset_description?.icon_url ? 
          `https://community.cloudflare.steamstatic.com/economy/image/${item.asset_description.icon_url}` : '',
        tradable: item.asset_description?.tradable === 1,
        marketable: item.asset_description?.marketable === 1,
        quantity: item.sell_listings || 0,
        marketName: item.market_name
      }));

      // Apply price filters
      if (minPrice !== undefined) {
        items = items.filter(item => item.sellPrice && item.sellPrice >= minPrice * 100); // Convert to cents
      }
      if (maxPrice !== undefined) {
        items = items.filter(item => item.sellPrice && item.sellPrice <= maxPrice * 100); // Convert to cents
      }

      this.cache.set(cacheKey, items, 300); // Cache for 5 minutes
      this.logger.info(`Found ${items.length} items for search: ${gameName} - "${searchQuery}"`);
      return items;

    } catch (error) {
      this.logger.error(`Error searching game items: ${gameName} - "${searchQuery}":`, error);
      if (error instanceof SteamApiError) {
        throw error;
      }
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      throw new SteamApiError(`Failed to search game items: ${errorMessage}`);
    }
  }

  private mapExteriorCondition(condition: string): string {
    const mapping: Record<string, string> = {
      'Factory New': 'Factory New',
      'Minimal Wear': 'Minimal Wear',
      'Field-Tested': 'Field-Tested',
      'Well-Worn': 'Well-Worn',
      'Battle-Scarred': 'Battle-Scarred',
      'StatTrak': 'StatTrak™',
      'Souvenir': 'Souvenir',
      'Sticker': 'Sticker |',
      'Graffiti': 'Sealed Graffiti |',
      'Music Kit': 'Music Kit |',
      'Patch': 'Patch |'
    };
    
    return mapping[condition] || condition;
  }
}
