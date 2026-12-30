# Database

MongoDB collections for BIRKi POS. All main models have timestamps. Money fields are integer paisa. Update when schema changes.

## User

| Field | Type | Rules |
|---|---|---|
| _id | ObjectId | Primary key |
| name | String | Required, trim |
| email | String | Required, unique, lowercase, trim |
| passwordHash | String | Required, bcrypt cost 12 |
| role | String | `admin` or `manager` or `cashier` |
| isActive | Boolean | Default true |
| tokenVersion | Number | Default 0; increments on password reset |
| createdAt / updatedAt | Date | Timestamps |

Only seed creates `admin`. API creates only `manager` or `cashier`. Admin cannot be deactivated, demoted, deleted or reset through API.

## Category

| Field | Type | Rules |
|---|---|---|
| _id | ObjectId | Primary key |
| name | String | Required, unique |
| isActive | Boolean | Default true |
| createdAt / updatedAt | Date | Timestamps |

Deactivate instead of delete. Cannot deactivate when active products reference it.

## Product

| Field | Type | Rules |
|---|---|---|
| _id | ObjectId | Primary key |
| name | String | Required |
| sku | String | Required, unique, uppercase |
| category | ObjectId | Ref Category, required |
| costPrice | Integer | Paisa, >= 0 |
| sellingPrice | Integer | Paisa, >= 0 |
| stock | Integer | >= 0, default 0 |
| lowStockThreshold | Integer | >= 0, default 10 |
| imageUrl | String | Optional |
| imageFileId | String | Optional ImageKit id |
| isActive | Boolean | Default true |
| createdAt / updatedAt | Date | Timestamps |

Status is derived: `stock === 0` is out, `0 < stock <= lowStockThreshold` is low, else in stock. Edit cannot change stock. Active product cannot use an inactive category.

## Customer

| Field | Type | Rules |
|---|---|---|
| _id | ObjectId | Primary key |
| fullName | String | Required |
| phone | String | Unique, normalized |
| email | String | Optional |
| address | String | Optional |
| pointsBalance | Integer | Default 0, never negative |
| createdAt / updatedAt | Date | Timestamps |

Duplicate phone returns 409. Points balance changes only through billing and cancel transactions.

## Bill

| Field | Type | Rules |
|---|---|---|
| _id | ObjectId | Primary key |
| billNumber | String | Required, unique, format `BILL-000001` |
| clientRequestId | String | Required, unique |
| customer | ObjectId | Ref Customer, optional |
| cashier | ObjectId | Ref User, required |
| items | Array | Required, non-empty; fields below |
| total | Integer | Paisa; server-calculated |
| paymentMethod | String | `cash` only |
| cashPaid | Integer | Paisa, >= cashDue |
| change | Integer | Paisa; `cashPaid - cashDue` |
| cashDue | Integer | Paisa; `total - pointsValue` |
| pointsRedeemed | Integer | >= 0; 0 without customer |
| pointsValue | Integer | Paisa; `pointsRedeemed * 100` |
| pointsEarned | Integer | `floor(total / 10000)` only with customer |
| status | String | `completed` or `cancelled`, default `completed` |
| lockedAt | Date | Null until locked |
| cancelledAt | Date | Null unless cancelled |
| cancelledBy | ObjectId | Ref User, set on cancel |
| storeSnapshot | Object | `{ storeName, address, phone, email, receiptSettings: { footerMessage } }` at sale time |
| createdAt / updatedAt | Date | Timestamps |

### Bill item snapshot
| Field | Type | Rules |
|---|---|---|
| product | ObjectId | Ref Product |
| name | String | Snapshot |
| sku | String | Snapshot |
| costPrice | Integer | Paisa snapshot; hidden from cashiers |
| sellingPrice | Integer | Paisa snapshot |
| quantity | Integer | > 0 |
| lineTotal | Integer | Paisa; `sellingPrice * quantity` |

## StockMovement

| Field | Type | Rules |
|---|---|---|
| _id | ObjectId | Primary key |
| product | ObjectId | Ref Product, required |
| type | String | `opening`, `sale`, `cancel`, `manual_in`, `manual_out` |
| quantityDelta | Integer | Signed change |
| reason | String | Required for manual in/out; reason for other types |
| clientRequestId | String | Required for `manual_in`/`manual_out`; unique |
| bill | ObjectId | Ref Bill, set for sale/cancel |
| user | ObjectId | Ref User |
| stockAfter | Integer | Resulting stock, >= 0 |
| createdAt | Date | Timestamp |

## Settings

Single document with unique `key: 'store'`.

| Field | Type | Rules |
|---|---|---|
| _id | ObjectId | Primary key |
| key | String | `store`, unique |
| storeName | String | Store name, default `""`, trim |
| address | String | Store address, default `""`, trim |
| phone | String | Store phone, default `""`, trim |
| email | String | Store email, default `""`, trim |
| receiptSettings.footerMessage | String | Receipt footer message, default `""`, trim |
| createdAt / updatedAt | Date | Timestamps |

Seed creates the `store` document with empty fields if absent; re-running seed keeps existing settings. Bills store `storeSnapshot` so old bills keep details shown at sale time.

## Counter

| Field | Type | Rules |
|---|---|---|
| _id | String | `bill` |
| seq | Number | Incremented atomically in the billing transaction |

`billNumber = "BILL-" + String(seq).padStart(6, "0")`.

## Relationships
- Product.category -> Category
- Bill.customer -> Customer
- Bill.cashier -> User
- Bill.items.product -> Product
- Bill.cancelledBy -> User
- StockMovement.product -> Product
- StockMovement.bill -> Bill
- StockMovement.user -> User

## Constraints and indexes
Unique indexes required before server listens (`Model.init()` for every model):
- User.email
- Category.name
- Product.sku
- Customer.phone
- Bill.billNumber
- Bill.clientRequestId
- StockMovement.clientRequestId (partial unique, manual movements only)
- Settings.key

Additional query indexes: bills by cashier + billNumber and createdAt/status for history and reports. Startup fails if index build fails.

## Integrity rules
- All multi-step writes use MongoDB transactions.
- Stock decrement uses conditional update `stock >= quantity`; stock never negative.
- Duplicate product IDs in a bill are merged before validation.
- Manual stock movements are idempotent by `clientRequestId`; a repeated request applies the stock change once.
- Cancel restores stock even for inactive products; points reversal rejects if balance would go below 0.
- Cancelled bills excluded from lists, history, dashboard, reports and direct fetch returns 404.
