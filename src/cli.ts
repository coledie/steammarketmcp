#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import { SteamMarketMCPServer } from './index.js';
import { config, validateConfig, printConfig } from './config.js';
import { SteamMarketAPI } from './steam-api.js';
import { CacheManager } from './cache.js';
import { Logger } from './logger.js';

const program = new Command();

program
  .name('steam-market-mcp')
  .description('Steam Market MCP Server for Claude')
  .version('1.0.0');

program
  .command('start')
  .description('Start the MCP server')
  .option('-p, --port <port>', 'Port to run the server on', '3000')
  .option('-l, --log-level <level>', 'Log level (ERROR, WARN, INFO, DEBUG)', 'INFO')
  .option('--verbose', 'Enable verbose logging')
  .action(async (options) => {
    try {
      if (options.verbose) {
        config.logLevel = 'DEBUG';
      }

      if (options.logLevel) {
        config.logLevel = options.logLevel as any;
      }

      if (options.port) {
        config.port = parseInt(options.port, 10);
      }

      validateConfig();
      
      console.log(chalk.blue('🚀 Starting Steam Market MCP Server...'));
      
      if (options.verbose) {
        printConfig();
      }

      const server = new SteamMarketMCPServer();
      await server.start();
      
      console.log(chalk.green('✅ Server started successfully'));
    } catch (error) {
      console.error(chalk.red('❌ Failed to start server:'), error);
      process.exit(1);
    }
  });

program
  .command('test')
  .description('Test Steam API connectivity')
  .option('-q, --query <query>', 'Test search query', 'AK-47')
  .option('-a, --app-id <appId>', 'Steam App ID', '730')
  .action(async (options) => {
    try {
      console.log(chalk.blue('🧪 Testing Steam API connectivity...'));
      
      const logger = new Logger('INFO');
      const cache = new CacheManager();
      const steamAPI = new SteamMarketAPI(config.steamApiKey, cache, logger);

      const appId = parseInt(options.appId, 10);
      const query = options.query;

      console.log(chalk.yellow(`Searching for "${query}" in app ${appId}...`));
      
      const results = await steamAPI.searchMarketItems(query, appId, undefined, 5);
      
      if (results.length > 0) {
        console.log(chalk.green('✅ API test successful!'));
        console.log(chalk.blue('Sample results:'));
        results.forEach((item, index) => {
          console.log(`  ${index + 1}. ${item.name} - ${item.sellPriceText || 'No price'}`);
        });
      } else {
        console.log(chalk.yellow('⚠️ No results found, but API is working'));
      }
    } catch (error) {
      console.error(chalk.red('❌ API test failed:'), error);
      process.exit(1);
    }
  });

program
  .command('validate')
  .description('Validate configuration')
  .action(() => {
    try {
      console.log(chalk.blue('🔍 Validating configuration...'));
      validateConfig();
      console.log(chalk.green('✅ Configuration is valid'));
      printConfig();
    } catch (error) {
      console.error(chalk.red('❌ Configuration validation failed:'), error);
      process.exit(1);
    }
  });

program
  .command('cache')
  .description('Cache management commands')
  .option('--clear', 'Clear all cached data')
  .option('--stats', 'Show cache statistics')
  .action(async (options) => {
    try {
      const cache = new CacheManager();

      if (options.clear) {
        console.log(chalk.blue('🧹 Clearing cache...'));
        cache.flushAll();
        console.log(chalk.green('✅ Cache cleared'));
      }

      if (options.stats) {
        console.log(chalk.blue('📊 Cache Statistics:'));
        const stats = cache.getStats();
        console.log(`  Keys: ${stats.keys}`);
        console.log(`  Hits: ${stats.hits}`);
        console.log(`  Misses: ${stats.misses}`);
        console.log(`  Hit Rate: ${stats.hits > 0 ? ((stats.hits / (stats.hits + stats.misses)) * 100).toFixed(2) : 0}%`);
        console.log(`  Memory Usage: ${(stats.vsize / 1024 / 1024).toFixed(2)} MB`);
      }
    } catch (error) {
      console.error(chalk.red('❌ Cache operation failed:'), error);
      process.exit(1);
    }
  });

program
  .command('apps')
  .description('List common Steam App IDs')
  .action(() => {
    console.log(chalk.blue('🎮 Common Steam App IDs:'));
    const apps = {
      'Counter-Strike 2': 730,
      'Dota 2': 570,
      'Team Fortress 2': 440,
      'Rust': 252490,
      'PUBG': 578080,
      'Fall Guys': 1097150,
      'Portal 2': 620,
      'Left 4 Dead 2': 550,
      'Garry\'s Mod': 4000,
      'Dead by Daylight': 381210
    };

    Object.entries(apps).forEach(([name, id]) => {
      console.log(`  ${chalk.green(name)}: ${chalk.yellow(id)}`);
    });
  });

program
  .command('search')
  .description('Quick search for items')
  .argument('<query>', 'Search query')
  .option('-a, --app-id <appId>', 'Steam App ID', '730')
  .option('-m, --max <max>', 'Maximum results', '10')
  .action(async (query, options) => {
    try {
      console.log(chalk.blue(`🔍 Searching for "${query}"...`));
      
      const logger = new Logger('WARN'); // Quiet mode
      const cache = new CacheManager();
      const steamAPI = new SteamMarketAPI(config.steamApiKey, cache, logger);

      const appId = parseInt(options.appId, 10);
      const maxResults = parseInt(options.max, 10);

      const results = await steamAPI.searchMarketItems(query, appId, undefined, maxResults);
      
      if (results.length > 0) {
        console.log(chalk.green(`✅ Found ${results.length} results:`));
        results.forEach((item, index) => {
          console.log(`  ${chalk.blue(index + 1)}. ${chalk.white(item.name)}`);
          console.log(`     Price: ${chalk.green(item.sellPriceText || 'No price')}`);
          console.log(`     Quantity: ${chalk.yellow(item.quantity || 'Unknown')}`);
          console.log('');
        });
      } else {
        console.log(chalk.yellow('⚠️ No results found'));
      }
    } catch (error) {
      console.error(chalk.red('❌ Search failed:'), error);
      process.exit(1);
    }
  });

program
  .command('price')
  .description('Get price for a specific item')
  .argument('<itemName>', 'Exact item name')
  .option('-a, --app-id <appId>', 'Steam App ID', '730')
  .option('-c, --currency <currency>', 'Currency code', 'USD')
  .action(async (itemName, options) => {
    try {
      console.log(chalk.blue(`💰 Getting price for "${itemName}"...`));
      
      const logger = new Logger('WARN');
      const cache = new CacheManager();
      const steamAPI = new SteamMarketAPI(config.steamApiKey, cache, logger);

      const appId = parseInt(options.appId, 10);
      const currency = options.currency;

      const priceData = await steamAPI.getItemPrice(itemName, appId, currency);
      
      if (priceData.success) {
        console.log(chalk.green('✅ Price data retrieved:'));
        console.log(`  Lowest Price: ${chalk.green(priceData.lowestPrice || 'N/A')}`);
        console.log(`  Median Price: ${chalk.yellow(priceData.medianPrice || 'N/A')}`);
        console.log(`  Volume: ${chalk.blue(priceData.volume || 'N/A')}`);
        console.log(`  Currency: ${chalk.white(priceData.currency)}`);
      } else {
        console.log(chalk.yellow('⚠️ No price data available'));
      }
    } catch (error) {
      console.error(chalk.red('❌ Price lookup failed:'), error);
      process.exit(1);
    }
  });

// Error handling for unknown commands
program.on('command:*', () => {
  console.error(chalk.red('❌ Invalid command: %s'), program.args.join(' '));
  console.log(chalk.blue('💡 See --help for a list of available commands.'));
  process.exit(1);
});

// Show help if no command provided
if (!process.argv.slice(2).length) {
  program.outputHelp();
}

program.parse();