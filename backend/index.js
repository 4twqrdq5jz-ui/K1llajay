import express from "express";
import dotenv from "dotenv";
import Stripe from "stripe";

dotenv.config();

/* ================= CONFIG ================= */
const {
  PRINTIFY_API_KEY,
  STRIPE_SECRET_KEY,
  STRIPE_WEBHOOK_SECRET,
  SITE_URL = "https://k1llajay.com",
  STORE_PATH = "/laurent.icon.html",
  PORT = 3000,
} = process.env;

const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS ||
  "https://k1llajay.com,https://www.k1llajay.com")
  .split(",").map((s) => s.trim()).filter(Boolean);
const SHIPPING_RATE_CENTS = Number.parseInt(process.env.SHIPPING_RATE_CENTS ?? "799", 10);
const SHIPPING_COUNTRIES = (process.env.SHIPPING_COUNTRIES || "US")
  .split(",").map((s) => s.trim().toUpperCase()).filter(Boolean);
const AUTO_SEND_TO_PRODUCTION = process.env.AUTO_SEND_TO_PRODUCTION === "true";

const PRINTIFY_API = "https://api.printify.com/v1";

const stripe = STRIPE_SECRET_KEY ? new Stripe(STRIPE_SECRET_KEY) : null;

console.log("Printify key:", PRINTIFY_API_KEY ? "✓" : "✗ missing");
console.log("Stripe key:  ", STRIPE_SECRET_KEY ? "✓" : "✗ missing (checkout disabled)");
console.log("Stripe webhook secret:", STRIPE_WEBHOOK_SECRET ? "✓" : "✗ missing (paid orders won't reach Printify)");

/* ================= HELPERS ================= */
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function printify(path, options = {}) {
  if (!PRINTIFY_API_KEY) throw new HttpError(503, "Store is not configured yet");
  const res = await fetch(`${PRINTIFY_API}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${PRINTIFY_API_KEY}`,
      "Content-Type": "application/json",
      "User-Agent": "k1llajay-store",
      ...options.headers,
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(`Printify ${options.method || "GET"} ${path} → ${res.status}`, body);
    throw new HttpError(res.status === 404 ? 404 : 502, "Product service error");
  }
  return body;
}

/* In-memory cache, stale-while-revalidate: once something is loaded it is always answered from memory
   right away. After ttlMs it is reloaded from Printify in the background, so no visitor waits on Printify. */
const cache = new Map();
// Bumped by "Update products". A Printify load that started before the bump finishes without
// touching the cache, so an older product list can never replace the one the admin just pulled.
let productsGeneration = 0;
const isProductKey = (key) => key === "products" || key.startsWith("product:");

async function cached(key, ttlMs, load) {
  const hit = cache.get(key);
  const refresh = () => {
    if (hit?.pending) return hit.pending;
    const generation = productsGeneration;
    const current = () => !isProductKey(key) || generation === productsGeneration;
    const pending = load().then((value) => {
      if (current()) cache.set(key, { value, expires: Date.now() + ttlMs });
      return value;
    }).catch((e) => {
      const entry = cache.get(key);
      if (entry && current()) delete entry.pending;
      throw e;
    });
    cache.set(key, { ...(hit || {}), pending });
    return pending;
  };
  if (hit && "value" in hit) {
    if (hit.expires <= Date.now()) refresh().catch((e) => console.error(`Background refresh of ${key} failed:`, e.message));
    return hit.value;
  }
  return hit?.pending || refresh();
}

const PRODUCTS_TTL = 5 * 60_000;

async function getShop() {
  return cached("shop", 60 * 60_000, async () => {
    const shops = await printify("/shops.json");
    const wanted = process.env.PRINTIFY_SHOP_ID;
    const shop = wanted ? shops.find((s) => String(s.id) === String(wanted)) : shops[0];
    if (!shop) throw new HttpError(503, "No Printify shop found");
    return { id: shop.id, title: shop.title };
  });
}

// Printify keeps a product's mockup addresses when its design changes, so browsers would keep showing
// the old photos. Adding the product's last-update time gives every new version new addresses.
function versionedImage(src, updatedAt) {
  const version = String(updatedAt || "").replace(/\D/g, "");
  if (!src || !version) return src;
  return src + (src.includes("?") ? "&" : "?") + "v=" + version;
}

// Printify products carry print files and mockup settings the store never uses; dropping them
// makes the product list several times smaller.
function slimProduct(p) {
  return {
    id: p.id,
    title: p.title,
    description: p.description || "",
    tags: p.tags || [],
    options: p.options || [],
    visible: p.visible !== false,
    updated_at: p.updated_at,
    images: (p.images || []).map((img) => ({ src: versionedImage(img.src, p.updated_at), variant_ids: img.variant_ids || [], is_default: !!img.is_default })),
    variants: (p.variants || []).map((v) => ({
      id: v.id, title: v.title, price: v.price, options: v.options,
      is_enabled: v.is_enabled, is_available: v.is_available,
    })),
  };
}

// Every product in the shop, hidden ones included. One Printify call per 50 products; each product
// also goes into its own cache entry so opening it needs no extra Printify call.
async function loadAllProducts() {
  const generation = productsGeneration;
  const shop = await getShop();
  const all = [];
  for (let page = 1; ; page++) {
    const res = await printify(`/shops/${shop.id}/products.json?limit=50&page=${page}`);
    all.push(...(res.data || []).map(slimProduct));
    if (!res.last_page || page >= res.last_page) break;
  }
  if (generation === productsGeneration) {
    for (const p of all) cache.set(`product:${p.id}`, { value: p, expires: Date.now() + PRODUCTS_TTL });
  }
  return all;
}

const getAllProducts = () => cached("products", PRODUCTS_TTL, loadAllProducts);
const getProducts = async () => (await getAllProducts()).filter((p) => p.visible);

async function getProduct(productId) {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(productId)) throw new HttpError(400, "Invalid product id");
  const shop = await getShop();
  return cached(`product:${productId}`, PRODUCTS_TTL, async () =>
    slimProduct(await printify(`/shops/${shop.id}/products/${productId}.json`)));
}

// Drops everything cached from Printify and loads the product list again right now.
async function refreshProducts() {
  productsGeneration++;
  for (const key of [...cache.keys()]) if (isProductKey(key)) cache.delete(key);
  return getAllProducts();
}

/* ================= ADMIN SIGN-IN =================
   The store admin page signs in with the same Firebase account as the other editors and sends its ID token.
   Google checks the token; ADMIN_EMAILS (comma-separated) says which accounts may use the admin routes. */
// The main site's public Firebase web key (already in the site's pages); it only names the project.
const FIREBASE_API_KEY = process.env.FIREBASE_API_KEY || "AIzaSyDQwlDjIGA2whvBDhOeLrnseQB4EoP7EcA";
const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || "")
  .split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
const verifiedTokens = new Map(); // token -> { email, expires }

async function requireAdmin(req) {
  if (!ADMIN_EMAILS.length) throw new HttpError(503, "Store admin is not set up: add ADMIN_EMAILS in Render");
  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token) throw new HttpError(401, "Sign in first");

  let hit = verifiedTokens.get(token);
  if (!hit || hit.expires < Date.now()) {
    const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FIREBASE_API_KEY}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken: token }),
    });
    const body = await res.json().catch(() => ({}));
    const email = res.ok ? body.users?.[0]?.email?.toLowerCase() : null;
    if (!email) throw new HttpError(401, "Sign-in expired. Refresh the page and sign in again.");
    hit = { email, expires: Date.now() + 5 * 60_000 };
    verifiedTokens.set(token, hit);
    if (verifiedTokens.size > 100) verifiedTokens.delete(verifiedTokens.keys().next().value);
  }
  if (!ADMIN_EMAILS.includes(hit.email)) throw new HttpError(403, "This account can't manage the store");
}

// A variant's size and color, looked up by option type. Printify lists options in either order
// (most products are "M / Black", some are "Black / M"), so the title's word order can't be trusted.
// Products without a color option (a phone case's surface) use their other option in its place.
function splitVariantTitle(product, variant) {
  const options = product.options || [];
  const parts = (variant.title || "").split(" / ").map((s) => s.trim());
  const valueOf = (i) => {
    const id = (variant.options || [])[i];
    return options[i]?.values?.find((v) => v.id === id)?.title || parts[i];
  };
  if (options.length === 2 && parts.length === 2) {
    let sizeIdx = options.findIndex((o) => o.type === "size");
    if (sizeIdx === -1) sizeIdx = options.findIndex((o) => o.type !== "color");
    if (sizeIdx === -1) sizeIdx = 0;
    return { size: valueOf(sizeIdx), color: valueOf(1 - sizeIdx) };
  }
  return parts.length === 2 ? { size: parts[0], color: parts[1] } : null;
}

const enabledVariants = (product) =>
  (product.variants || []).filter((v) => v.is_enabled !== false && v.is_available !== false);

// Route params include the shop id; only the configured shop is served
async function checkShop(req) {
  const shop = await getShop();
  if (String(req.params.shopId) !== String(shop.id)) throw new HttpError(404, "Shop not found");
}

const route = (handler) => async (req, res) => {
  try {
    await handler(req, res);
  } catch (e) {
    if (!(e instanceof HttpError)) console.error(e);
    res.status(e.status || 500).json({ error: e instanceof HttpError ? e.message : "Server error" });
  }
};

/* ================= APP ================= */
const app = express();
app.disable("x-powered-by");

app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  }
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

/* ================= STRIPE WEBHOOK =================
   Registered before express.json() because Stripe's signature check needs the raw body. */
app.post("/stripe/webhook", express.raw({ type: "application/json" }), async (req, res) => {
  if (!stripe || !STRIPE_WEBHOOK_SECRET) return res.status(503).send("Webhook not configured");

  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, req.headers["stripe-signature"], STRIPE_WEBHOOK_SECRET);
  } catch (e) {
    console.error("Webhook signature check failed:", e.message);
    return res.status(400).send("Bad signature");
  }

  try {
    if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
      await fulfillOrder(event.data.object.id);
    }
    res.json({ received: true });
  } catch (e) {
    // A non-2xx response makes Stripe retry the webhook later
    console.error("Fulfillment failed:", e);
    res.status(500).send("Fulfillment failed");
  }
});

app.use(express.json({ limit: "20kb" }));

app.get("/health", (req, res) => res.json({ ok: true }));

/* ================= PRINTIFY: READ-ONLY ================= */
app.get("/shops", route(async (req, res) => {
  res.json([await getShop()]);
}));

app.get("/products/:shopId", route(async (req, res) => {
  await checkShop(req);
  res.json({ data: await getProducts() });
}));

// Shop and products in one request, so the store page needs one round trip instead of two.
app.get("/store", route(async (req, res) => {
  const [shop, products] = await Promise.all([getShop(), getProducts()]);
  res.json({ shop, data: products });
}));

app.get("/product/:shopId/:productId", route(async (req, res) => {
  await checkShop(req);
  res.json(await getProduct(req.params.productId));
}));

app.get("/product/:shopId/:productId/options", route(async (req, res) => {
  await checkShop(req);
  const product = await getProduct(req.params.productId);

  const sizes = new Map();
  const colors = new Map();
  const variantsMap = {};
  const allVariants = [];

  for (const v of enabledVariants(product)) {
    const parsed = splitVariantTitle(product, v);
    if (!parsed) continue;
    const { size, color } = parsed;
    allVariants.push({ id: v.id, size, color, title: v.title, price: v.price });
    if (!sizes.has(size)) sizes.set(size, []);
    sizes.get(size).push(v.id);
    if (!colors.has(color)) colors.set(color, []);
    colors.get(color).push(v.id);
    variantsMap[`${size}|${color}`] = v.id;
  }

  res.json({
    success: true,
    productId: product.id,
    totalVariants: (product.variants || []).length,
    enabledVariants: allVariants.length,
    sizes: [...sizes].map(([name, variantIds]) => ({ name, variantIds })),
    colors: [...colors].map(([name, variantIds]) => ({ name, variantIds })),
    variants: variantsMap,
    allVariants,
  });
}));

// Printify tags each image with the variant ids it shows, so colors map to images exactly
app.get("/product/:shopId/:productId/color-images", route(async (req, res) => {
  await checkShop(req);
  const product = await getProduct(req.params.productId);
  const images = product.images || [];

  const colorOfVariant = new Map();
  for (const v of enabledVariants(product)) {
    const parsed = splitVariantTitle(product, v);
    if (parsed) colorOfVariant.set(v.id, parsed.color);
  }

  const colorImageMapping = {};
  for (const color of new Set(colorOfVariant.values())) colorImageMapping[color] = [];
  images.forEach((img, idx) => {
    const imgColors = new Set((img.variant_ids || []).map((id) => colorOfVariant.get(id)).filter(Boolean));
    for (const color of imgColors) colorImageMapping[color].push(idx);
  });

  const imageCounts = Object.fromEntries(
    Object.entries(colorImageMapping).map(([color, idxs]) => [color, idxs.length]));

  res.json({
    success: true,
    productId: product.id,
    totalImages: images.length,
    images: images.map((img) => img.src),
    colorImageMapping,
    colors: Object.keys(colorImageMapping),
    imageCounts,
  });
}));

/* ================= STRIPE CHECKOUT =================
   The browser sends only product/variant ids and quantities. Prices always come from Printify,
   so nobody can change what they pay by editing the page. */
const MAX_LINE_ITEMS = 10;
const MAX_QTY = 10;

app.post("/checkout", route(async (req, res) => {
  if (!stripe) throw new HttpError(503, "Checkout is not available yet");

  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  if (items.length === 0) throw new HttpError(400, "Cart is empty");
  if (items.length > MAX_LINE_ITEMS) throw new HttpError(400, `Max ${MAX_LINE_ITEMS} different items per order`);

  const shop = await getShop();
  const lineItems = [];
  const encoded = [];

  for (const item of items) {
    const productId = String(item.product_id ?? "");
    const qty = Number(item.qty);
    const variantId = Number(item.variant_id);
    if (!Number.isInteger(variantId) || !Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) {
      throw new HttpError(400, "Invalid cart item");
    }

    const product = await getProduct(productId);
    const variant = enabledVariants(product).find((v) => v.id === variantId);
    if (!variant) throw new HttpError(400, `${product.title}: that option is no longer available`);

    const image = (product.images || []).find((img) => (img.variant_ids || []).includes(variantId))
      || (product.images || [])[0];

    lineItems.push({
      quantity: qty,
      price_data: {
        currency: "usd",
        unit_amount: variant.price, // Printify prices are in cents
        product_data: {
          name: `${product.title} (${variant.title})`,
          ...(image?.src ? { images: [image.src] } : {}),
        },
      },
    });
    encoded.push(`${productId}:${variantId}:${qty}`);
  }

  const storeUrl = `${SITE_URL}${STORE_PATH}`;
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    line_items: lineItems,
    shipping_address_collection: { allowed_countries: SHIPPING_COUNTRIES },
    ...(SHIPPING_RATE_CENTS > 0 && {
      shipping_options: [{
        shipping_rate_data: {
          type: "fixed_amount",
          display_name: "Standard shipping",
          fixed_amount: { amount: SHIPPING_RATE_CENTS, currency: "usd" },
        },
      }],
    }),
    phone_number_collection: { enabled: true },
    // Read back by the webhook to build the Printify order
    metadata: { shop_id: String(shop.id), items: encoded.join(",") },
    success_url: `${storeUrl}?checkout=success`,
    cancel_url: `${storeUrl}?checkout=cancelled`,
  });

  res.json({ url: session.url });
}));

/* ================= FULFILLMENT (called by the webhook) ================= */
async function fulfillOrder(sessionId) {
  const session = await stripe.checkout.sessions.retrieve(sessionId);
  if (session.payment_status !== "paid") return;
  // Stripe can deliver a webhook more than once; skip sessions already sent to Printify
  if (session.metadata?.printify_order_id) return;

  const shipping = session.collected_information?.shipping_details || session.shipping_details;
  const customer = session.customer_details || {};
  const address = shipping?.address || customer.address;
  if (!address) throw new Error(`Session ${session.id} has no shipping address`);

  const fullName = (shipping?.name || customer.name || "Customer").trim();
  const [firstName, ...rest] = fullName.split(/\s+/);

  const lineItems = (session.metadata?.items || "").split(",").filter(Boolean).map((entry) => {
    const [product_id, variant_id, quantity] = entry.split(":");
    return { product_id, variant_id: Number(variant_id), quantity: Number(quantity) };
  });
  if (lineItems.length === 0) throw new Error(`Session ${session.id} has no items`);

  const order = await printify(`/shops/${session.metadata.shop_id}/orders.json`, {
    method: "POST",
    body: JSON.stringify({
      external_id: session.id,
      label: `Stripe ${session.id.slice(-8)}`,
      line_items: lineItems,
      shipping_method: 1,
      send_shipping_notification: true,
      address_to: {
        first_name: firstName,
        last_name: rest.join(" ") || "-",
        email: customer.email || "",
        phone: customer.phone || "",
        country: address.country,
        region: address.state || "",
        address1: address.line1,
        address2: address.line2 || "",
        city: address.city,
        zip: address.postal_code,
      },
    }),
  });

  await stripe.checkout.sessions.update(session.id, {
    metadata: { ...session.metadata, printify_order_id: String(order.id) },
  });
  console.log(`Printify order ${order.id} created for Stripe session ${session.id}`);

  if (AUTO_SEND_TO_PRODUCTION) {
    await printify(`/shops/${session.metadata.shop_id}/orders/${order.id}/send_to_production.json`, { method: "POST" });
    console.log(`Printify order ${order.id} sent to production`);
  }
}

/* ================= STORE ADMIN (editor/edit-store.html) ================= */
const adminRoute = (handler) => route(async (req, res) => {
  await requireAdmin(req);
  await handler(req, res);
});

function adminProductSummary(p) {
  const enabled = enabledVariants(p);
  const prices = enabled.map((v) => v.price).filter((n) => Number.isFinite(n));
  const colors = new Set(enabled.map((v) => splitVariantTitle(p, v)?.color).filter(Boolean));
  return {
    id: p.id,
    title: p.title,
    description: p.description,
    tags: p.tags,
    visible: p.visible,
    updated_at: p.updated_at,
    image: (p.images.find((img) => img.is_default) || p.images[0])?.src || "",
    images: p.images.length,
    variants: enabled.length,
    colors: colors.size,
    min_price: prices.length ? Math.min(...prices) : 0,
    max_price: prices.length ? Math.max(...prices) : 0,
  };
}

// Every product, hidden ones included, as the store currently has it cached.
app.get("/admin/products", adminRoute(async (req, res) => {
  const all = await getAllProducts();
  res.json({ data: all.map(adminProductSummary), cached_until: cache.get("products")?.expires || null });
}));

// "Update products": pull everything from Printify again so the store shows changes right away.
app.post("/admin/refresh", adminRoute(async (req, res) => {
  const all = await refreshProducts();
  console.log(`Products refreshed from Printify: ${all.length}`);
  res.json({ data: all.map(adminProductSummary), refreshed_at: new Date().toISOString() });
}));

app.get("/admin/orders", adminRoute(async (req, res) => {
  const shop = await getShop();
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const result = await printify(`/shops/${shop.id}/orders.json?limit=20&page=${page}`);
  res.json({
    page,
    last_page: result.last_page || 1,
    data: (result.data || []).map((o) => ({
      id: o.id,
      label: o.label || "",
      status: o.status,
      created_at: o.created_at,
      total_price: o.total_price || 0,
      total_shipping: o.total_shipping || 0,
      customer: [o.address_to?.first_name, o.address_to?.last_name].filter((s) => s && s !== "-").join(" "),
      email: o.address_to?.email || "",
      city: [o.address_to?.city, o.address_to?.region, o.address_to?.country].filter(Boolean).join(", "),
      items: (o.line_items || []).map((li) => ({
        title: li.metadata?.title || li.product_id,
        variant: li.metadata?.variant_label || "",
        quantity: li.quantity,
        status: li.status,
      })),
    })),
  });
}));

// Orders wait "on-hold" in Printify until approved (AUTO_SEND_TO_PRODUCTION=false); this approves one.
app.post("/admin/orders/:orderId/send", adminRoute(async (req, res) => {
  if (!/^[A-Za-z0-9]{1,64}$/.test(req.params.orderId)) throw new HttpError(400, "Invalid order id");
  const shop = await getShop();
  await printify(`/shops/${shop.id}/orders/${req.params.orderId}/send_to_production.json`, { method: "POST" });
  console.log(`Printify order ${req.params.orderId} sent to production from the store admin`);
  res.json({ ok: true });
}));

app.use((req, res) => res.status(404).json({ error: "Not found" }));

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Store backend running on port ${PORT}`);
  // Load the products as soon as the server wakes, so the first visitor doesn't also wait on Printify
  if (PRINTIFY_API_KEY) getAllProducts().then(
    (all) => console.log(`Products loaded: ${all.length}`),
    (e) => console.error("Initial product load failed:", e.message));
});
