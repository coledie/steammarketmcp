import { z } from 'zod';

export const searchMarketItemsArgsSchema = z.object({
	query: z.string().min(1, 'Query cannot be empty'),
	appId: z.number().int().positive().optional(),
	category: z.string().optional(),
	maxResults: z.number().int().min(1).max(100).optional().default(10),
});

export const getItemPriceArgsSchema = z.object({
	itemName: z.string().min(1, 'Item name cannot be empty'),
	appId: z.number().int().positive(),
	currency: z.string().length(3).optional().default('USD'),
});

export const getPriceHistoryArgsSchema = z.object({
	itemName: z.string().min(1, 'Item name cannot be empty'),
	appId: z.number().int().positive(),
	days: z.number().int().min(1).max(365).optional().default(30),
});

export const getMarketListingsArgsSchema = z.object({
	itemName: z.string().min(1, 'Item name cannot be empty'),
	appId: z.number().int().positive(),
	maxListings: z.number().int().min(1).max(50).optional().default(10),
});

export const getPopularItemsArgsSchema = z.object({
	appId: z.number().int().positive().optional(),
	category: z.string().optional(),
	limit: z.number().int().min(1).max(100).optional().default(20),
});

export const getAllGameItemsArgsSchema = z.object({
	appId: z.number().int().positive(),
	limit: z.number().int().min(1).max(1000).optional().default(100),
});

export const searchMarketItemsAdvancedArgsSchema = z.object({
	query: z.string().min(1, 'Query cannot be empty'),
	appId: z.number().int().positive().optional(),
	category: z.string().optional(),
	quality: z.string().optional(),
	exterior: z.string().optional(),
	maxResults: z.number().int().min(1).max(100).optional().default(10),
});
