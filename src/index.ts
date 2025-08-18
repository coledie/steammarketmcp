#!/usr/bin/env node

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ErrorCode,
  ListToolsRequestSchema,
  McpError,
} from '@modelcontextprotocol/sdk/types.js';
import { SteamMarketAPI } from './steam-api';
import { CacheManager } from './cache';
import { Logger } from './logger';
import { config } from './config';
import { 
  searchMarketItemsArgsSchema,
  getItemPriceArgsSchema,
  getPriceHistoryArgsSchema,
  getMarketListingsArgsSchema,
  getPopularItemsArgsSchema,
  getAllGameItemsArgsSchema,
  searchMarketItemsAdvancedArgsSchema
} from './schemas';

class SteamMarketMCPServer {
  private safeStringify(obj: any): string {
    try {
      return JSON.stringify(obj, (key, value) => {
        // Handle circular references and non-serializable values
        if (typeof value === 'function') return '[Function]';
        if (typeof value === 'undefined') return null;
        if (value instanceof Date) return value.toISOString();
        if (value instanceof Error) return { name: value.name, message: value.message };
        return value;
      }, 2);
    } catch (error) {
      this.logger.error('JSON serialization error:', error);
      return JSON.stringify({
        error: 'Failed to serialize response',
        message: error instanceof Error ? error.message : 'Unknown error'
      }, null, 2);
    }
  }

  private server: Server;
  private steamAPI: SteamMarketAPI;
  private cache: CacheManager;
  private logger: Logger;

  constructor() {
    this.server = new Server(
      {
        name: 'steam-market-mcp-server',
        version: '1.0.0',
      },
      {
        capabilities: {
          tools: {},
        },
      }
    );

    this.logger = new Logger(config.logLevel || 'INFO');
    this.cache = new CacheManager(config.cache);
    this.steamAPI = new SteamMarketAPI(config.steamApiKey, this.cache, this.logger);

    this.setupToolHandlers();
    this.setupErrorHandling();
  }

  private setupToolHandlers() {
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      return {
        tools: [
          {
            name: 'search_market_items',
            description: 'Search for items in the Steam Community Market',
            inputSchema: {
              type: 'object',
              properties: {
                query: { type: 'string', description: 'Search query for Steam market items' },
                appId: { type: 'number', description: 'Steam App ID to search within (optional)' },
                category: { type: 'string', description: 'Item category to filter by (optional)' },
                maxResults: { type: 'number', description: 'Maximum number of results (1-100, default: 10)', minimum: 1, maximum: 100 }
              },
              required: ['query']
            },
          },
          {
            name: 'get_item_price',
            description: 'Get current price information for a specific Steam market item',
            inputSchema: {
              type: 'object',
              properties: {
                itemName: { type: 'string', description: 'Exact market hash name of the item' },
                appId: { type: 'number', description: 'Steam App ID the item belongs to' },
                currency: { type: 'string', description: 'Currency code (default: USD)', default: 'USD' }
              },
              required: ['itemName', 'appId']
            },
          },
          {
            name: 'get_price_history',
            description: 'Get historical price data for a Steam market item',
            inputSchema: {
              type: 'object',
              properties: {
                itemName: { type: 'string', description: 'Exact market hash name of the item' },
                appId: { type: 'number', description: 'Steam App ID the item belongs to' },
                days: { type: 'number', description: 'Number of days of history (1-365, default: 30)', minimum: 1, maximum: 365 }
              },
              required: ['itemName', 'appId']
            },
          },
          {
            name: 'get_market_listings',
            description: 'Get current market listings for a specific item',
            inputSchema: {
              type: 'object',
              properties: {
                itemName: { type: 'string', description: 'Exact market hash name of the item' },
                appId: { type: 'number', description: 'Steam App ID the item belongs to' },
                maxListings: { type: 'number', description: 'Maximum number of listings (1-50, default: 10)', minimum: 1, maximum: 50 }
              },
              required: ['itemName', 'appId']
            },
          },
          {
            name: 'get_popular_items',
            description: 'Get popular/trending items from Steam market',
            inputSchema: {
              type: 'object',
              properties: {
                appId: { type: 'number', description: 'Steam App ID to filter by (optional)' },
                category: { type: 'string', description: 'Item category to filter by (optional)' },
                limit: { type: 'number', description: 'Maximum items to return (1-100, default: 20)', minimum: 1, maximum: 100 }
              },
              required: []
            },
          },
          {
            name: 'get_all_game_items',
            description: 'Get all available items for a specific Steam game',
            inputSchema: {
              type: 'object',
              properties: {
                appId: { type: 'number', description: 'Steam App ID (e.g., 730 for CS2)' },
                limit: { type: 'number', description: 'Maximum items to return (1-1000, default: 100)', minimum: 1, maximum: 1000 }
              },
              required: ['appId']
            },
          },
          {
            name: 'search_market_items_advanced',
            description: 'Advanced search for Steam market items with quality and exterior filters',
            inputSchema: {
              type: 'object',
              properties: {
                query: { type: 'string', description: 'Search query for items' },
                appId: { type: 'number', description: 'Steam App ID to search within (optional)' },
                category: { type: 'string', description: 'Item category to filter by (optional)' },
                quality: { type: 'string', description: 'Item quality filter (optional)' },
                exterior: { type: 'string', description: 'Item exterior condition (Factory New, Minimal Wear, Field-Tested, Well-Worn, Battle-Scarred)', enum: ['Factory New', 'Minimal Wear', 'Field-Tested', 'Well-Worn', 'Battle-Scarred', 'fn', 'mw', 'ft', 'ww', 'bs'] },
                maxResults: { type: 'number', description: 'Maximum results (1-100, default: 10)', minimum: 1, maximum: 100 }
              },
              required: ['query']
            },
          },
          {
            name: 'get_supported_games',
            description: 'Get list of all supported Steam games with marketplace data',
            inputSchema: {
              type: 'object',
              properties: {},
              required: []
            },
          },
          {
            name: 'get_game_items',
            description: 'Get all available items for a specific game by name',
            inputSchema: {
              type: 'object',
              properties: {
                gameName: { type: 'string', description: 'Game name (e.g., "Counter-Strike 2", "Dota 2")' },
                limit: { type: 'number', description: 'Maximum items to return (1-1000, default: 100)', minimum: 1, maximum: 1000 }
              },
              required: ['gameName']
            },
          },
          {
            name: 'search_game_items',
            description: 'Search items within a specific game with advanced filters',
            inputSchema: {
              type: 'object',
              properties: {
                gameName: { type: 'string', description: 'Game name (e.g., "Counter-Strike 2", "Dota 2")' },
                query: { type: 'string', description: 'Search query for items' },
                limit: { type: 'number', description: 'Maximum results (1-100, default: 50)', minimum: 1, maximum: 100 },
                category: { type: 'string', description: 'Item category to filter by (optional)' },
                exterior: { type: 'string', description: 'Item exterior condition (Factory New, Minimal Wear, etc.)', enum: ['Factory New', 'Minimal Wear', 'Field-Tested', 'Well-Worn', 'Battle-Scarred', 'StatTrak', 'Souvenir'] },
                quality: { type: 'string', description: 'Item quality filter (optional)' },
                minPrice: { type: 'number', description: 'Minimum price in USD (optional)' },
                maxPrice: { type: 'number', description: 'Maximum price in USD (optional)' }
              },
              required: ['gameName', 'query']
            },
          },
        ],
      };
    });

    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;

      try {
        switch (name) {
          case 'search_market_items':
            return await this.handleSearchMarketItems(args);
          
          case 'get_item_price':
            return await this.handleGetItemPrice(args);
          
          case 'get_price_history':
            return await this.handleGetPriceHistory(args);
          
          case 'get_market_listings':
            return await this.handleGetMarketListings(args);
          
          case 'get_popular_items':
            return await this.handleGetPopularItems(args);
          
          case 'get_all_game_items':
            return await this.handleGetAllGameItems(args);
          
          case 'search_market_items_advanced':
            return await this.handleSearchMarketItemsAdvanced(args);
          
          case 'get_supported_games':
            return await this.handleGetSupportedGames(args);
          
          case 'get_game_items':
            return await this.handleGetGameItems(args);
          
          case 'search_game_items':
            return await this.handleSearchGameItems(args);
          
          default:
            throw new McpError(
              ErrorCode.MethodNotFound,
              `Unknown tool: ${name}`
            );
        }
      } catch (error) {
        this.logger.error(`Error in tool ${name}:`, error);
        
        // Handle Zod validation errors specifically
        if (error && typeof error === 'object' && 'issues' in error) {
          throw new McpError(
            ErrorCode.InvalidParams,
            `Invalid parameters: ${JSON.stringify(error.issues)}`
          );
        }
        
        if (error instanceof McpError) {
          throw error;
        }
        
        throw new McpError(
          ErrorCode.InternalError,
          `Tool execution failed: ${error instanceof Error ? error.message : 'Unknown error'}`
        );
      }
    });
  }

  private async handleSearchMarketItems(args: any) {
    const validatedArgs = searchMarketItemsArgsSchema.parse(args);
    const { query, appId, category, maxResults = 10 } = validatedArgs;
    
    this.logger.info(`Searching market items: ${query}`);
    const results = await this.steamAPI.searchMarketItems(query, appId, category, maxResults);
    
    return {
      content: [
        {
          type: 'text',
          text: this.safeStringify({
            query,
            totalResults: results.length,
            items: results
          })
        }
      ]
    };
  }

  private async handleGetItemPrice(args: any) {
    const validatedArgs = getItemPriceArgsSchema.parse(args);
    const { itemName, appId, currency = 'USD' } = validatedArgs;
    
    this.logger.info(`Getting price for item: ${itemName}`);
    const priceData = await this.steamAPI.getItemPrice(itemName, appId, currency);
    
    return {
      content: [
        {
          type: 'text',
          text: this.safeStringify({
            item: itemName,
            appId,
            currency,
            priceData
          })
        }
      ]
    };
  }

  private async handleGetPriceHistory(args: any) {
    const validatedArgs = getPriceHistoryArgsSchema.parse(args);
    const { itemName, appId, days = 30 } = validatedArgs;
    
    this.logger.info(`Getting price history for: ${itemName}`);
    const history = await this.steamAPI.getPriceHistory(itemName, appId, days);
    
    return {
      content: [
        {
          type: 'text',
          text: this.safeStringify({
            item: itemName,
            appId,
            period: `${days} days`,
            history
          })
        }
      ]
    };
  }

  private async handleGetMarketListings(args: any) {
    const validatedArgs = getMarketListingsArgsSchema.parse(args);
    const { itemName, appId, maxListings = 10 } = validatedArgs;
    
    this.logger.info(`Getting market listings for: ${itemName}`);
    const listings = await this.steamAPI.getMarketListings(itemName, appId, maxListings);
    
    return {
      content: [
        {
          type: 'text',
          text: this.safeStringify({
            item: itemName,
            appId,
            totalListings: listings.length,
            listings
          })
        }
      ]
    };
  }

  private async handleGetPopularItems(args: any) {
    const validatedArgs = getPopularItemsArgsSchema.parse(args);
    const { appId, category, limit = 20 } = validatedArgs;
    
    this.logger.info('Getting popular items');
    const items = await this.steamAPI.getPopularItems(appId, category, limit);
    
    return {
      content: [
        {
          type: 'text',
          text: this.safeStringify({
            appId,
            category,
            totalItems: items.length,
            items
          })
        }
      ]
    };
  }

  private async handleGetAllGameItems(args: any) {
    const validatedArgs = getAllGameItemsArgsSchema.parse(args);
    const { appId, limit = 100 } = validatedArgs;
    
    this.logger.info(`Getting all items for app ${appId}`);
    const items = await this.steamAPI.getAllGameItems(appId, limit);
    
    return {
      content: [
        {
          type: 'text',
          text: this.safeStringify({
            appId,
            totalItems: items.length,
            limit,
            items
          })
        }
      ]
    };
  }

  private async handleSearchMarketItemsAdvanced(args: any) {
    const validatedArgs = searchMarketItemsAdvancedArgsSchema.parse(args);
    const { query, appId, category, quality, exterior, maxResults = 10 } = validatedArgs;
    
    this.logger.info(`Advanced search: ${query} with filters`);
    const results = await this.steamAPI.searchMarketItemsAdvanced(
      query, appId, category, quality, exterior, maxResults
    );
    
    return {
      content: [
        {
          type: 'text',
          text: this.safeStringify({
            query,
            appId,
            category,
            quality,
            exterior,
            totalResults: results.length,
            items: results
          })
        }
      ]
    };
  }

  private async handleGetSupportedGames(args: any) {
    this.logger.info('Getting supported games list');
    const games = this.steamAPI.getSupportedGames();
    
    return {
      content: [
        {
          type: 'text',
          text: this.safeStringify({
            totalGames: games.length,
            games
          })
        }
      ]
    };
  }

  private async handleGetGameItems(args: any) {
    const { gameName, limit = 100 } = args;
    
    this.logger.info(`Getting items for game: ${gameName}`);
    const items = await this.steamAPI.getGameItems(gameName, limit);
    
    return {
      content: [
        {
          type: 'text',
          text: this.safeStringify({
            game: gameName,
            limit,
            totalItems: items.length,
            items
          })
        }
      ]
    };
  }

  private async handleSearchGameItems(args: any) {
    const { 
      gameName, 
      query, 
      limit = 50, 
      category, 
      exterior, 
      quality, 
      minPrice, 
      maxPrice 
    } = args;
    
    this.logger.info(`Searching game items: ${gameName} - "${query}"`);
    const items = await this.steamAPI.searchGameItems(gameName, query, {
      limit,
      category,
      exterior,
      quality,
      minPrice,
      maxPrice
    });
    
    return {
      content: [
        {
          type: 'text',
          text: this.safeStringify({
            game: gameName,
            query,
            filters: { category, exterior, quality, minPrice, maxPrice },
            totalResults: items.length,
            items
          })
        }
      ]
    };
  }

  private setupErrorHandling() {
    this.server.onerror = (error) => {
      this.logger.error('Server error:', error);
    };

    process.on('SIGINT', async () => {
      this.logger.info('Received SIGINT, shutting down gracefully...');
      await this.server.close();
      process.exit(0);
    });

    process.on('SIGTERM', async () => {
      this.logger.info('Received SIGTERM, shutting down gracefully...');
      await this.server.close();
      process.exit(0);
    });
  }

  async start() {
    const transport = new StdioServerTransport();
    
    // Ensure stdout is properly configured for JSON transport
    if (process.stdout.setEncoding) {
      process.stdout.setEncoding('utf8');
    }
    
    await this.server.connect(transport);
    this.logger.info('Steam Market MCP Server started successfully');
  }
}

// Start the server if this file is run directly
if (require.main === module) {
  const server = new SteamMarketMCPServer();
  server.start().catch((error) => {
    console.error('Failed to start server:', error);
    process.exit(1);
  });
}

export { SteamMarketMCPServer };
