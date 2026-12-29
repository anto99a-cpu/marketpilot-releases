import type { Row } from './schema.ts'
export type Product = Row<'products'>
export type Supplier = Row<'suppliers'>
export type SupplierOffer = Row<'supplierOffers'>
export type ProductSource = Row<'productSources'>
export type Comparison = Row<'marketplaceComparisons'>
export type Order = Row<'orders'>
export type OrderItem = Row<'orderItems'>
export type Listing = Row<'marketplaceListings'>
export type Transaction = Row<'financialTransactions'>
export type Payout = Row<'payouts'>
export type TaxSetting = Row<'taxSettings'>
export type GeneratedImage = Row<'generatedImages'>
export type Campaign = Row<'advertisingCampaigns'>
export type Metric = Row<'advertisingMetrics'>
