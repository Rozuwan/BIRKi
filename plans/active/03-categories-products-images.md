# Plan 03: Categories, products, images

## Objective
Implement catalog API, category management and validated image upload.

## Tasks
- [x] Add Category model with unique name index; GET any user, write Manager+.
- [x] Add Product model with uppercase unique SKU, paisa integer prices, stock, lowStockThreshold, image fields.
- [x] Add StockMovement model and indexes (including partial unique clientRequestId for manual movements).
- [x] Add product GET/POST/PUT/DELETE with field whitelists, Manager+ writes, DELETE soft-deactivate.
- [x] Block active product in or moved to inactive category; block deactivating category with active products.
- [x] Optional opening stock on create: product + opening StockMovement in one transaction.
- [x] Prevent stock changes on product edit.
- [ ] Add image upload: multer 2 MB, JPEG/PNG/WebP, verify actual bytes, upload to ImageKit, store imageUrl/imageFileId. (deferred: ImageKit later)
- [x] Hide costPrice from cashier responses.
- [ ] Add tests: duplicate SKU, inactive category, upload size/bytes/fake extension, stock hidden/unchanged on edit, cost hiding. (image tests pending with upload; rest covered in `test/catalog.test.js`)

## Done when
Admin/Manager can manage categories and products with images and opening stock; cashiers cannot write or see cost; tests pass.
