# Plan 03: Categories, products, images

## Objective
Implement catalog, category management and validated image upload.

## Tasks
- [ ] Add Category model with unique name index; GET any user, write Manager+.
- [ ] Add Product model with uppercase unique SKU, paisa integer prices, stock, lowStockThreshold, image fields.
- [ ] Add StockMovement model and indexes (including partial unique clientRequestId for manual movements).
- [ ] Add product GET/POST/PUT/DELETE with field whitelists, Manager+ writes, DELETE soft-deactivate.
- [ ] Block active product in or moved to inactive category; block deactivating category with active products.
- [ ] Optional opening stock on create: product + opening StockMovement in one transaction.
- [ ] Prevent stock changes on product edit.
- [ ] Add image upload: multer 2 MB, JPEG/PNG/WebP, verify actual bytes, upload to ImageKit, store imageUrl/imageFileId.
- [ ] Hide costPrice from cashier responses.
- [ ] Client: Products page: table/search, add/edit form with image, category manager.
- [ ] Add tests: duplicate SKU, inactive category, upload size/bytes/fake extension, stock hidden/unchanged on edit, cost hiding.

## Done when
Admin/Manager can manage categories and products with images and opening stock; cashiers cannot write or see cost; tests pass.
