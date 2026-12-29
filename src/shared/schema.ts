import { sqliteTable, text, integer, real, index, uniqueIndex, check } from 'drizzle-orm/sqlite-core'
import { sql } from 'drizzle-orm'

const base = () => ({
  id: text('id').primaryKey(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull()
})
const bool = (n: string, d = false) => integer(n, { mode: 'boolean' }).notNull().default(d)

export const PRODUCT_STATUS = ['a_rechercher', 'incomplet', 'analyse', 'contacter', 'echantillon', 'valide', 'pret', 'publie', 'pause', 'rejete'] as const
export const ORDER_STATUS = ['recue', 'payee', 'fournisseur_a_payer', 'fournisseur_passee', 'preparation', 'expediee', 'transit', 'livree', 'retour', 'remboursee', 'litige'] as const
export const RISK = ['faible', 'moyen', 'eleve'] as const
export const MARKETS = ['ebay', 'amazon'] as const
export const SOURCE_KINDS = ['aliexpress', 'alibaba', 'cj', 'eu_supplier', 'amazon', 'ebay', 'ebay_sold', 'supplier_info', 'autre'] as const

export const suppliers = sqliteTable('suppliers', {
  ...base(),
  name: text('name').notNull(), website: text('website'), contact: text('contact'), country: text('country'),
  warehouses: text('warehouses'), catalog: text('catalog'),
  isRetailer: bool('is_retailer'), status: text('status', { enum: ['a_verifier', 'contacte', 'valide', 'rejete'] }).notNull().default('a_verifier'),
  returnPolicy: text('return_policy'), minQty: integer('min_qty'), singleUnit: integer('single_unit', { mode: 'boolean' }),
  blindDropship: integer('blind_dropship', { mode: 'boolean' }), whiteLabel: integer('white_label', { mode: 'boolean' }),
  customPackaging: integer('custom_packaging', { mode: 'boolean' }), customLabel: integer('custom_label', { mode: 'boolean' }),
  invoicing: text('invoicing'), contract: integer('contract', { mode: 'boolean' }), deferredPayment: text('deferred_payment'),
  stockSync: integer('stock_sync', { mode: 'boolean' }), apiAvailable: integer('api_available', { mode: 'boolean' }),
  ebayOk: integer('ebay_ok', { mode: 'boolean' }), amazonOk: integer('amazon_ok', { mode: 'boolean' }),
  complianceDocs: text('compliance_docs'), reliability: integer('reliability'), sourceNote: text('source_note'),
  verifiedAt: text('verified_at'), notes: text('notes')
}, (t) => [uniqueIndex('suppliers_name').on(t.name), check('suppliers_rel', sql`${t.reliability} is null or ${t.reliability} between 0 and 100`)])

export const products = sqliteTable('products', {
  ...base(),
  ref: text('ref').notNull(), name: text('name').notNull(), category: text('category').notNull(),
  status: text('status', { enum: PRODUCT_STATUS }).notNull().default('a_rechercher'),
  favorite: bool('favorite'), archived: bool('archived'),
  imageUrl: text('image_url'), description: text('description'), features: text('features'), dimensions: text('dimensions'),
  weightG: real('weight_g'), materials: text('materials'), keywords: text('keywords'),
  sellPrice: real('sell_price'), amazonFeePct: real('amazon_fee_pct'), ebayFeePct: real('ebay_fee_pct'), adPct: real('ad_pct'),
  vatRate: real('vat_rate'), customsCost: real('customs_cost'), returnCost: real('return_cost'),
  originCountry: text('origin_country'),
  observedSales: integer('observed_sales'), reviewsCount: integer('reviews_count'), rating: real('rating'),
  competitorsCount: integer('competitors_count'), demandIndex: integer('demand_index'), seasonality: text('seasonality'),
  returnRisk: text('return_risk', { enum: RISK }), regulatoryRisk: text('regulatory_risk', { enum: RISK }), regulatoryNote: text('regulatory_note'),
  blockRegulatory: bool('block_regulatory'), blockCounterfeit: bool('block_counterfeit'), blockPolicy: bool('block_policy'),
  selectedOfferId: text('selected_offer_id'), verifiedAt: text('verified_at'), notes: text('notes')
}, (t) => [
  uniqueIndex('products_ref').on(t.ref), index('products_status').on(t.status), index('products_category').on(t.category),
  check('products_price', sql`${t.sellPrice} is null or ${t.sellPrice} >= 0`)
])
const productRef = () => text('product_id').notNull().references(() => products.id, { onDelete: 'cascade' })

export const productVariants = sqliteTable('product_variants', {
  ...base(), productId: productRef(), name: text('name').notNull(), sku: text('sku'), ean: text('ean'), extraCost: real('extra_cost'), stock: integer('stock')
}, (t) => [index('variants_product').on(t.productId)])

export const productSources = sqliteTable('product_sources', {
  ...base(), productId: productRef(), kind: text('kind', { enum: SOURCE_KINDS }).notNull(), url: text('url').notNull(), title: text('title'),
  isSearch: bool('is_search'), status: text('status', { enum: ['non_verifie', 'ok', 'casse', 'non_verifiable'] }).notNull().default('non_verifie'),
  price: real('price'), currency: text('currency'), packQty: integer('pack_qty'), rating: real('rating'), reviews: integer('reviews'),
  checkedAt: text('checked_at'), note: text('note')
}, (t) => [index('sources_product').on(t.productId)])

export const supplierOffers = sqliteTable('supplier_offers', {
  ...base(), productId: productRef(), supplierId: text('supplier_id').notNull().references(() => suppliers.id, { onDelete: 'restrict' }),
  url: text('url'), unitPrice: real('unit_price'), regularPrice: real('regular_price'), shipping: real('shipping'), packaging: real('packaging'),
  customization: real('customization'), currency: text('currency').notNull().default('EUR'), fxToEur: real('fx_to_eur').notNull().default(1),
  packQty: integer('pack_qty').notNull().default(1), minQty: integer('min_qty'), stock: integer('stock'),
  deliveryMin: integer('delivery_min'), deliveryMax: integer('delivery_max'), shipsFrom: text('ships_from'), returnAddress: text('return_address'),
  neutralPack: integer('neutral_pack', { mode: 'boolean' }), brandedPack: integer('branded_pack', { mode: 'boolean' }),
  externalRef: text('external_ref'), checkedAt: text('checked_at'), note: text('note')
}, (t) => [index('offers_product').on(t.productId), index('offers_supplier').on(t.supplierId), check('offers_fx', sql`${t.fxToEur} > 0`)])

export const supplierAgreements = sqliteTable('supplier_agreements', {
  ...base(), supplierId: text('supplier_id').notNull().references(() => suppliers.id, { onDelete: 'cascade' }),
  productId: text('product_id').references(() => products.id, { onDelete: 'set null' }),
  status: text('status', { enum: ['brouillon', 'envoye', 'repondu', 'accord_signe', 'refuse'] }).notNull().default('brouillon'),
  sentAt: text('sent_at'), message: text('message'), response: text('response'),
  sellerOfRecord: bool('seller_of_record'), neutralInvoice: bool('neutral_invoice'), returnsAccepted: bool('returns_accepted'), documentRef: text('document_ref')
}, (t) => [index('agreements_supplier').on(t.supplierId)])

export const marketplaceListings = sqliteTable('marketplace_listings', {
  ...base(), productId: productRef(), marketplace: text('marketplace', { enum: MARKETS }).notNull(), language: text('language').notNull().default('fr'),
  country: text('country').notNull().default('BE'), title: text('title').notNull(), description: text('description'), bullets: text('bullets'),
  keywords: text('keywords'), category: text('category'), price: real('price'), url: text('url'), externalId: text('external_id'),
  status: text('status', { enum: ['brouillon', 'prete', 'active', 'suspendue', 'terminee'] }).notNull().default('brouillon'),
  publishedAt: text('published_at'), adRate: real('ad_rate')
}, (t) => [index('listings_product').on(t.productId), index('listings_status').on(t.status)])

export const marketplaceComparisons = sqliteTable('marketplace_comparisons', {
  ...base(), productId: productRef(), marketplace: text('marketplace', { enum: MARKETS }).notNull(), url: text('url'), title: text('title'),
  price: real('price'), shipping: real('shipping'), packQty: integer('pack_qty').notNull().default(1), soldCount: integer('sold_count'),
  reviews: integer('reviews'), rating: real('rating'), matchConfirmed: bool('match_confirmed'), observedAt: text('observed_at'), note: text('note')
}, (t) => [index('comparisons_product').on(t.productId)])

export const priceHistory = sqliteTable('price_history', {
  ...base(), productId: productRef(), offerId: text('offer_id').references(() => supplierOffers.id, { onDelete: 'cascade' }),
  kind: text('kind', { enum: ['achat', 'vente', 'livraison', 'stock', 'delai'] }).notNull(), oldValue: real('old_value'), newValue: real('new_value')
}, (t) => [index('history_product').on(t.productId)])

export const productScores = sqliteTable('product_scores', {
  ...base(), productId: productRef(), total: integer('total').notNull(), confidence: integer('confidence').notNull(), blocked: bool('blocked'), detail: text('detail').notNull()
}, (t) => [index('scores_product').on(t.productId)])

export const orders = sqliteTable('orders', {
  ...base(), number: text('number').notNull(), marketplace: text('marketplace', { enum: MARKETS }).notNull(),
  status: text('status', { enum: ORDER_STATUS }).notNull().default('recue'), orderedAt: text('ordered_at').notNull(), dueAt: text('due_at'),
  supplierId: text('supplier_id').references(() => suppliers.id, { onDelete: 'set null' }), supplierOrderRef: text('supplier_order_ref'),
  revenue: real('revenue').notNull().default(0), goodsCost: real('goods_cost').notNull().default(0), shippingCost: real('shipping_cost').notNull().default(0),
  marketplaceFees: real('marketplace_fees').notNull().default(0), adCost: real('ad_cost').notNull().default(0), vat: real('vat').notNull().default(0),
  otherCost: real('other_cost').notNull().default(0), refunded: real('refunded').notNull().default(0),
  tracking: text('tracking'), carrier: text('carrier'), payoutId: text('payout_id'), shipTo: text('ship_to'), notes: text('notes')
}, (t) => [uniqueIndex('orders_number').on(t.marketplace, t.number), index('orders_date').on(t.orderedAt), index('orders_status').on(t.status)])

export const orderItems = sqliteTable('order_items', {
  ...base(), orderId: text('order_id').notNull().references(() => orders.id, { onDelete: 'cascade' }),
  productId: text('product_id').references(() => products.id, { onDelete: 'set null' }), title: text('title').notNull(),
  quantity: integer('quantity').notNull().default(1), unitPrice: real('unit_price').notNull().default(0), unitCost: real('unit_cost').notNull().default(0)
}, (t) => [index('items_order').on(t.orderId), index('items_product').on(t.productId), check('items_qty', sql`${t.quantity} > 0`)])

const orderRef = () => text('order_id').references(() => orders.id, { onDelete: 'cascade' })
export const shipments = sqliteTable('shipments', {
  ...base(), orderId: orderRef(), carrier: text('carrier'), tracking: text('tracking'), trackingUrl: text('tracking_url'),
  packaging: text('packaging', { enum: ['neutre', 'logo', 'etiquette', 'fournisseur'] }).notNull().default('neutre'), thankYouCard: bool('thank_you_card'),
  customizationCost: real('customization_cost'), returnAddressOk: bool('return_address_ok'), shippedAt: text('shipped_at'), expectedAt: text('expected_at'), deliveredAt: text('delivered_at'),
  status: text('status', { enum: ['a_expedier', 'expediee', 'transit', 'livree', 'probleme'] }).notNull().default('a_expedier'), notes: text('notes')
}, (t) => [index('shipments_order').on(t.orderId)])

export const returns = sqliteTable('returns', {
  ...base(), orderId: orderRef(), reason: text('reason').notNull(), requestedAt: text('requested_at').notNull(), refundAmount: real('refund_amount').notNull().default(0),
  returnCost: real('return_cost').notNull().default(0), supplierCredit: real('supplier_credit').notNull().default(0),
  status: text('status', { enum: ['demande', 'accepte', 'recu', 'rembourse', 'refuse', 'litige'] }).notNull().default('demande'), notes: text('notes')
}, (t) => [index('returns_order').on(t.orderId)])

export const advertisingCampaigns = sqliteTable('advertising_campaigns', {
  ...base(), name: text('name').notNull(), marketplace: text('marketplace', { enum: MARKETS }).notNull(),
  type: text('type', { enum: ['generale', 'prioritaire', 'sp_auto', 'sp_manuelle'] }).notNull(), productId: text('product_id').references(() => products.id, { onDelete: 'set null' }),
  adRate: real('ad_rate'), dailyBudget: real('daily_budget'), bid: real('bid'), startAt: text('start_at'), endAt: text('end_at'),
  status: text('status', { enum: ['brouillon', 'active', 'suspendue', 'terminee'] }).notNull().default('brouillon'), notes: text('notes')
})
export const advertisingMetrics = sqliteTable('advertising_metrics', {
  ...base(), campaignId: text('campaign_id').notNull().references(() => advertisingCampaigns.id, { onDelete: 'cascade' }), date: text('date').notNull(),
  keyword: text('keyword'), negative: bool('negative'), impressions: integer('impressions').notNull().default(0), clicks: integer('clicks').notNull().default(0),
  spend: real('spend').notNull().default(0), orders: integer('orders').notNull().default(0), revenue: real('revenue').notNull().default(0)
}, (t) => [index('metrics_campaign').on(t.campaignId)])

export const financialTransactions = sqliteTable('financial_transactions', {
  ...base(), date: text('date').notNull(), kind: text('kind', { enum: ['revenu', 'depense'] }).notNull(),
  category: text('category', { enum: ['abonnement', 'publicite', 'echantillon', 'logiciel', 'comptable', 'cotisations', 'impots', 'tva', 'banque', 'apport', 'retrait', 'autre'] }).notNull(),
  label: text('label').notNull(), amount: real('amount').notNull(), vatAmount: real('vat_amount'), receiptRef: text('receipt_ref'), notes: text('notes')
}, (t) => [index('transactions_date').on(t.date), check('transactions_amount', sql`${t.amount} >= 0`)])

export const payouts = sqliteTable('payouts', {
  ...base(), marketplace: text('marketplace', { enum: MARKETS }).notNull(), reference: text('reference'), amount: real('amount').notNull(),
  expectedAt: text('expected_at'), receivedAt: text('received_at'), status: text('status', { enum: ['attendu', 'recu', 'retenu'] }).notNull().default('attendu'), notes: text('notes')
})

export const taxSettings = sqliteTable('tax_settings', {
  ...base(), year: integer('year').notNull(), key: text('key').notNull(), label: text('label').notNull(), value: real('value'), unit: text('unit').notNull(),
  sourceName: text('source_name'), sourceUrl: text('source_url'), verifiedAt: text('verified_at'), note: text('note')
}, (t) => [uniqueIndex('tax_year_key').on(t.year, t.key)])

export const generatedImages = sqliteTable('generated_images', {
  ...base(), productId: text('product_id').references(() => products.id, { onDelete: 'cascade' }),
  kind: text('kind', { enum: ['reference', 'ia', 'locale'] }).notNull(), mode: text('mode'), prompt: text('prompt'), provider: text('provider'), model: text('model'), file: text('file').notNull(),
  mime: text('mime').notNull(), width: integer('width'), height: integer('height'), parentId: text('parent_id'), estimatedCost: real('estimated_cost'),
  status: text('status', { enum: ['a_valider', 'validee', 'rejetee'] }).notNull().default('a_valider')
}, (t) => [index('images_product').on(t.productId)])

export const aiConfigurations = sqliteTable('ai_configurations', {
  ...base(), purpose: text('purpose', { enum: ['texte', 'image'] }).notNull(), provider: text('provider').notNull(), model: text('model'), baseUrl: text('base_url'),
  costPerCall: real('cost_per_call'), monthlyLimit: real('monthly_limit')
}, (t) => [uniqueIndex('ai_purpose').on(t.purpose)])

export const guideSteps = sqliteTable('guide_steps', { ...base(), done: bool('done'), notes: text('notes'), verifiedAt: text('verified_at') })

export const notifications = sqliteTable('notifications', {
  ...base(), kind: text('kind').notNull(), severity: text('severity', { enum: ['info', 'attention', 'critique'] }).notNull(), title: text('title').notNull(), body: text('body'),
  route: text('route'), dedupe: text('dedupe').notNull(), read: bool('read')
}, (t) => [uniqueIndex('notifications_dedupe').on(t.dedupe)])

export const goals = sqliteTable('goals', {
  ...base(), name: text('name').notNull(), metric: text('metric', { enum: ['marge', 'chiffre', 'commandes', 'produits'] }).notNull(), target: real('target').notNull(),
  period: text('period', { enum: ['mois', 'trimestre', 'annee'] }).notNull().default('mois'), deadline: text('deadline'), notes: text('notes')
})
export const bookmarks = sqliteTable('bookmarks', {
  ...base(), kind: text('kind', { enum: ['favori', 'historique'] }).notNull(), url: text('url').notNull(), title: text('title')
}, (t) => [index('bookmarks_kind').on(t.kind)])
export const userSettings = sqliteTable('user_settings', { ...base(), value: text('value').notNull() })
export const auditLogs = sqliteTable('audit_logs', {
  ...base(), entity: text('entity').notNull(), entityId: text('entity_id'), action: text('action').notNull(), detail: text('detail')
}, (t) => [index('audit_entity').on(t.entity, t.entityId)])

export const tables = {
  suppliers, products, productVariants, productSources, supplierOffers, supplierAgreements, marketplaceListings, marketplaceComparisons, priceHistory,
  productScores, orders, orderItems, shipments, returns, advertisingCampaigns, advertisingMetrics, financialTransactions, payouts, taxSettings,
  generatedImages, aiConfigurations, guideSteps, notifications, goals, bookmarks, userSettings, auditLogs
}
export type Tables = typeof tables
export type Entity = keyof Tables
export type Row<E extends Entity> = Tables[E]['$inferSelect']
