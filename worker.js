var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// worker.js
var worker_default = {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;
    if (/^\/magnet-print-studio/i.test(path)) {
      const headers = {
        "Cache-Control": "private, no-store",
        "X-Robots-Tag": "noindex, nofollow"
      };
      if (!env.MAGNET_STUDIO_PASSWORD) {
        return new Response("Studio password is not configured.", { status: 503, headers });
      }
      const authorization = request.headers.get("Authorization") || "";
      let authorized = false;
      try {
        const expected = new TextEncoder().encode("Basic " + btoa("studio:" + env.MAGNET_STUDIO_PASSWORD));
        const supplied = new TextEncoder().encode(authorization);
        authorized = supplied.length === expected.length && crypto.subtle.timingSafeEqual(supplied, expected);
      } catch {
        authorized = false;
      }
      if (!authorized) {
        return new Response("Magnet Print Studio is private.", {
          status: 401,
          headers: { ...headers, "WWW-Authenticate": 'Basic realm="Magnet Print Studio"' }
        });
      }
      const response = await env.ASSETS.fetch(request);
      const responseHeaders = new Headers(response.headers);
      for (const [key, value] of Object.entries(headers)) responseHeaders.set(key, value);
      return new Response(response.body, { status: response.status, statusText: response.statusText, headers: responseHeaders });
    }
    if (path === "/api/reviews" && method === "GET") return publicReviews(request, env);
    if (path === "/api/reviews" && method === "POST") return submitReview(request, env);
    if (path === "/api/admin/reviews" && method === "GET") return adminReviews(request, env);
    const reviewMatch = path.match(/^\/api\/admin\/reviews\/([A-Za-z0-9_-]+)\/moderate$/);
    if (reviewMatch && method === "POST") return moderateReview(request, env, reviewMatch[1]);
    if (path === "/api/health" && method === "GET") {
      return json({
        ok: true,
        environment: env.PAYPAL_ENV || "sandbox"
      });
    }
    if (path === "/api/keychains/config" && method === "GET") return json(keychainConfig(env));
    if (path === "/api/paypal-config" && method === "GET") {
      if (!env.PAYPAL_CLIENT_ID) {
        return json(
          { error: "PayPal Client ID is not configured." },
          500
        );
      }
      return json({
        clientId: env.PAYPAL_CLIENT_ID,
        environment: env.PAYPAL_ENV || "sandbox"
      });
    }
    if (path === "/api/subscribe" && method === "POST") {
      return subscribeToEmails(request, env);
    }
    if (path === "/api/unsubscribe" && method === "GET") {
      return unsubscribeFromEmails(request, env);
    }
    if (path === "/api/track-view" && method === "POST") {
      return trackPageView(request, env);
    }
    if (path === "/api/discount/validate" && method === "POST") {
      return validateDiscount(request, env);
    }
    if (path === "/api/save-date-request" && method === "POST") {
      return submitSaveDateRequest(request, env);
    }
    if (path === "/api/shipping/quote" && method === "POST") {
      return shippingQuoteEndpoint(request, env);
    }
    if (path === "/api/orders" && method === "POST") {
      return createOrder(request, env);
    }
    const captureMatch = path.match(
      /^\/api\/orders\/([^/]+)\/capture$/
    );
    if (captureMatch && method === "POST") {
      return captureOrder(
        decodeURIComponent(captureMatch[1]),
        env
      );
    }
    if (path === "/api/admin/orders" && method === "GET") {
      return getAdminOrders(request, env);
    }
    if (path === "/api/admin/subscribers" && method === "GET") {
      return getAdminSubscribers(request, env);
    }
    if (path === "/api/admin/stats" && method === "GET") {
      return getAdminStats(request, env);
    }
    const fulfillmentMatch = path.match(
      /^\/api\/admin\/orders\/([^/]+)\/(ship|archive|restore)$/
    );
    if (fulfillmentMatch && method === "POST") {
      return updateFulfillment(
        request,
        env,
        decodeURIComponent(fulfillmentMatch[1]),
        fulfillmentMatch[2]
      );
    }
    const manualMatch = path.match(/^\/api\/admin\/orders\/([^/]+)\/(manual-paid|duplicate)$/);
    if (manualMatch && method === "POST") return manualOrderAction(request, env, decodeURIComponent(manualMatch[1]), manualMatch[2]);
    const deleteOrderMatch = path.match(
      /^\/api\/admin\/orders\/([^/]+)\/delete$/
    );
    if (deleteOrderMatch && method === "POST") {
      return deleteUnpaidOrder(
        request,
        env,
        decodeURIComponent(deleteOrderMatch[1])
      );
    }
    if (path === "/api/vendor-orders" && method === "POST") return submitVendorOrder(request, env);
    if (path === "/api/admin/vendor-orders" && method === "GET") return listVendorOrders(request, env);
    if (path === "/api/admin/vendor-orders/archive" && method === "POST") return archiveVendorOrders(request, env);
    if (path === "/api/admin/vendor-orders/archived" && method === "GET") return listArchivedVendorOrders(request, env);
    const vendorDelete = path.match(/^\/api\/admin\/vendor-orders\/([^/]+)\/delete$/);
    if (vendorDelete && method === "POST") return deleteArchivedVendorOrder(request, env, vendorDelete[1]);
    const vendorPhoto = path.match(/^\/api\/admin\/vendor-orders\/([^/]+)\/photos\/(\d+)$/);
    if (vendorPhoto && method === "GET") return getVendorPhoto(request, env, vendorPhoto[1], Number(vendorPhoto[2]));
    const vendorStatus = path.match(/^\/api\/admin\/vendor-orders\/([^/]+)\/status$/);
    if (vendorStatus && method === "POST") return setVendorStatus(request, env, vendorStatus[1]);
    if (path.startsWith("/api/")) {
      return json({ error: "API endpoint not found." }, 404);
    }
    return env.ASSETS.fetch(request);
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(cleanupOldVendorPhotos(env));
  }
};
function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}
__name(json, "json");
function validQuantity(value, max = 500) {
  const number = Number(value);
  return Number.isSafeInteger(number) && number >= 1 && number <= max ? number : null;
}
__name(validQuantity, "validQuantity");
var SPECIALTY_NAME_PRICES = Object.freeze({ 1: 5, 3: 12, 6: 24, 9: 33, 12: 42, 18: 60 });
function calculateReadyMadeTotal(quantity) {
  const count = Number(quantity);
  if (!Number.isSafeInteger(count) || count < 0) throw Error("Invalid magnet quantity.");
  const tiers = [[1,5],[3,12],[6,24],[9,33],[12,42],[18,60]];
  const best = [0];
  for (let i = 1; i <= count; i++) {
    best[i] = Infinity;
    for (const [size, price] of tiers) {
      if (size <= i) best[i] = Math.min(best[i], best[i-size] + price);
    }
  }
  return best[count];
}
__name(calculateReadyMadeTotal, "calculateReadyMadeTotal");
// Website custom photo magnet prices. Ready-made and vendor prices remain separate.
var CUSTOM_PHOTO_PRICES = Object.freeze({ 1: 5, 3: 12, 6: 24, 9: 33, 12: 42, 18: 60 });
var MAX_ORDER_ITEMS_BYTES = 1_750_000;
var KEYCHAIN_PRICES = Object.freeze({1:8,2:14,3:18});
var KEYCHAIN_COLORS = Object.freeze(["Mustard Yellow","Classic Black","Charcoal Gray","Brick Red","Cognac Brown","Cherry Red","Sunshine Yellow","Mint Green","Baby Blue","Lavender","Peach Pink","Blush Pink","Ivory White","Warm Beige"]);
function keychainWeights(env) {
  try {
    const raw = JSON.parse(String(env?.KEYCHAIN_PACKED_WEIGHTS_OZ || '{"1":1.9,"2":1.9,"3":5.7}'));
    if (![1,2,3].every(n => typeof raw[n] === "number" && Number.isFinite(raw[n]) && raw[n] > 0 && raw[n] <= 160)) return null;
    return raw;
  } catch { return null; }
}
function keychainConfig(env) {
  const unavailable = new Set(String(env?.KEYCHAIN_UNAVAILABLE_COLORS || "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean));
  return {enabled: String(env?.KEYCHAIN_ORDERING_ENABLED || "").trim().toLowerCase() === "true",
    prices: KEYCHAIN_PRICES, availableColors: KEYCHAIN_COLORS.filter(c => !unavailable.has(c.toLowerCase())),
    vendorMagnetPrices: CUSTOM_PHOTO_PRICES, shippingReady: !!keychainWeights(env)};
}
function validateKeychainChoices(choices, quantity, env) {
  const config = keychainConfig(env);
  if (!config.enabled) throw Error("Online keychain ordering is not enabled yet.");
  if (!Object.hasOwn(KEYCHAIN_PRICES, quantity) || !Array.isArray(choices) || choices.length !== quantity) throw Error("Choose a valid keychain bundle and customize each keychain.");
  return choices.map((e,i) => {
    if (!e || !config.availableColors.includes(e.color)) throw Error("Choose an available strap color for keychain " + (i+1) + ".");
    if (!["logo","photo"].includes(e.backType)) throw Error("Choose a back design for keychain " + (i+1) + ".");
    return {color:e.color,backType:e.backType};
  });
}
function cleanKeychainPhoto(photo, label) {
  const dataUrl = typeof photo?.dataUrl === "string" ? photo.dataUrl : "";
  if (!/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(dataUrl)) throw Error("Please upload a valid " + label + " photo.");
  return {name:String(photo?.name || label + ".jpg").slice(0,150),dataUrl};
}
function calculateCustomPhotoTotal(quantity) {
  if (!Object.prototype.hasOwnProperty.call(CUSTOM_PHOTO_PRICES, quantity)) {
    throw new Error("Please choose a current custom photo bundle size: 1, 3, 6, 9, 12 or 18.");
  }
  return CUSTOM_PHOTO_PRICES[quantity];
}
__name(calculateCustomPhotoTotal, "calculateCustomPhotoTotal");
function blackFridayIsActive(env) {
  const start = Date.parse(String(env.BLACK_FRIDAY_START || "").trim());
  const end = Date.parse(String(env.BLACK_FRIDAY_END || "").trim());
  return String(env.BLACK_FRIDAY_ENABLED || "").trim().toLowerCase() === "true" && Date.now() >= start && Date.now() < end;
}
__name(blackFridayIsActive, "blackFridayIsActive");
function blackFridayCode(env) {
  return String(env.BLACK_FRIDAY_CODE || "").trim().toUpperCase();
}
__name(blackFridayCode, "blackFridayCode");
function blackFridayQuantity(items) {
  return items.reduce((n, i) => n + (i.type === "custom" && i.sku === "CUSTOM-PHOTO" ? i.quantity : 0), 0);
}
__name(blackFridayQuantity, "blackFridayQuantity");
function blackFridayBundleTotal(n) {
  const prices = [0];
  for (let i = 1; i <= n; i++) {
    prices[i] = Math.min(...[[1, 3], [6, 16], [9, 21], [12, 28], [18, 40]].filter(([q]) => q <= i).map(([q, p]) => prices[i - q] + p));
  }
  return prices[n];
}
__name(blackFridayBundleTotal, "blackFridayBundleTotal");
function calculateBlackFridayDiscount(env, priced) {
  if (!blackFridayIsActive(env)) throw new Error("The Black Friday promotion is not currently active.");
  const n = blackFridayQuantity(priced.cleanItems);
  if (n < 6) throw new Error("Add at least 6 Custom Photo Magnets to use BLACKFRIDAY.");
  return Math.max(0, priced.customPhotoTotal - blackFridayBundleTotal(n));
}
__name(calculateBlackFridayDiscount, "calculateBlackFridayDiscount");
async function awardBlackFriday(env, orderID) {
  await env.DB.prepare(`
    INSERT OR IGNORE INTO black_friday_rewards
      (slot, order_id, paypal_order_id, customer_email, awarded_at)
    SELECT slots.slot, o.id, o.paypal_order_id,
      COALESCE(json_extract(o.customer_json, '$.email'), ''), o.paid_at
    FROM orders o CROSS JOIN (
      SELECT 1 AS slot UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4
      UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8
      UNION ALL SELECT 9 UNION ALL SELECT 10
    ) slots
    WHERE o.paypal_order_id = ? AND o.status = 'PAID' AND o.discount_code = 'BLACKFRIDAY'
      AND (SELECT COALESCE(SUM(json_extract(value,'$.quantity')),0) FROM json_each(o.items_json)
        WHERE json_extract(value,'$.type') = 'custom' AND json_extract(value,'$.sku') = 'CUSTOM-PHOTO') >= 12
      AND NOT EXISTS (SELECT 1 FROM black_friday_rewards r WHERE r.slot = slots.slot)
    ORDER BY slots.slot LIMIT 1
  `).bind(orderID).run();
  return !!await env.DB.prepare("SELECT slot FROM black_friday_rewards WHERE paypal_order_id = ?").bind(orderID).first();
}
__name(awardBlackFriday, "awardBlackFriday");
function priceCart(items, env = {}) {
  let handmadeQuantity = 0;
  let customPhotoTotal = 0;
  let specialtyTotal = 0;
  let saveDateTotal = 0;
  let totalQuantity = 0;
  const cleanItems = [];
  for (const item of items) {
    if (!item || typeof item !== "object") {
      throw new Error("Invalid cart item.");
    }
    const quantity = validQuantity(item.quantity);
    if (!quantity) {
      throw new Error("Invalid item quantity.");
    }
    const sku = String(item.sku || "").trim().toUpperCase();
    const type = String(item.type || "handmade").toLowerCase();
    const clean = {
      id: String(item.id || "").slice(0, 150),
      type,
      sku,
      name: String(item.name || "Magnet").slice(0, 200),
      quantity,
      instructions: String(item.instructions || "").slice(0, 3e3),
      customerName: String(item.customerName || "").slice(0, 200),
      customerEmail: String(item.customerEmail || "").slice(0, 200),
      customerPhone: String(item.customerPhone || "").slice(0, 100),
      photos: Array.isArray(item.photos) ? item.photos : []
    };
    if (sku === "SAVE-DATE-SET") {
      const tiers = {
        50: 125,
        75: 172.5,
        100: 200,
        150: 270,
        200: 320
      };
      if (!Object.prototype.hasOwnProperty.call(tiers, quantity)) {
        throw new Error("Choose an available Save the Date quantity.");
      }
      const details = item.saveDateDetails || {};
      const names = String(details.names || "").trim().slice(0, 200);
      const date = String(details.date || "").trim().slice(0, 100);
      const colors = String(details.colors || "").trim().slice(0, 500);
      const design = String(details.design || "").trim().slice(0, 100);
      const ideas = String(details.ideas || "").trim().slice(0, 2e3);
      const wording = String(details.wording || "").trim().slice(0, 1e3);
      if (!names || !date || !design) {
        throw new Error("Save the Date details are incomplete.");
      }
      if (details.envelopes !== "no") {
        throw new Error("Envelope quotes must be requested before paying.");
      }
      if (!Array.isArray(item.photos) || item.photos.length !== 1 || !/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(
        String(item.photos[0]?.dataUrl || "")
      ) || String(item.photos[0].dataUrl).length > 45e4) {
        throw new Error(
          "Please upload a valid Save the Date photo under 330 KB compressed."
        );
      }
      clean.type = "save-date";
      clean.saveDateDetails = {
        names,
        date,
        colors,
        design,
        ideas,
        wording,
        envelopes: "no"
      };
      clean.photos = [{
        name: "save-the-date-photo.jpg",
        dataUrl: item.photos[0].dataUrl
      }];
      clean.lineTotal = tiers[quantity];
      saveDateTotal += clean.lineTotal;
    } else if (sku === "SPECIAL-WESTERN") {
      clean.type = "specialty";
      clean.lineTotal = quantity * 24;
      specialtyTotal += clean.lineTotal;
    } else if (sku === "SPECIAL-ALPHABET") {
      clean.type = "specialty";
      clean.lineTotal = quantity * 160;
      specialtyTotal += clean.lineTotal;
    } else if (sku === "SPECIAL-CUSTOM-NAME") {
      const magnetCount = validQuantity(item.magnetCount, 18);
      if (!Object.prototype.hasOwnProperty.call(SPECIALTY_NAME_PRICES, magnetCount)) {
        throw new Error("Invalid personalized magnet bundle size.");
      }
      clean.type = "specialty";
      clean.magnetCount = magnetCount;
      clean.customName = String(
        item.customName || item.personalizedName || item.nameText || ""
      ).slice(0, 200);
      clean.color = String(
        item.color || item.selectedColor || ""
      ).slice(0, 100);
      clean.lineTotal = quantity * SPECIALTY_NAME_PRICES[magnetCount];
      specialtyTotal += clean.lineTotal;
    } else if (sku === "CUSTOM-KEYCHAIN" && type === "keychain") {
      const choices = validateKeychainChoices(item.keychains, quantity, env);
      clean.photos = [];
      clean.type = "keychain";
      clean.keychains = choices.map((choice,i) => ({
        ...choice,
        frontPhoto: cleanKeychainPhoto(item.keychains[i].frontPhoto, "keychain " + (i+1) + " front"),
        ...(choice.backType === "photo" ? {backPhoto:cleanKeychainPhoto(item.keychains[i].backPhoto, "keychain " + (i+1) + " back")} : {})
      }));
      clean.lineTotal = KEYCHAIN_PRICES[quantity];
      specialtyTotal += clean.lineTotal;
    } else if (type === "custom" && sku === "CUSTOM-PHOTO") {
      clean.lineTotal = calculateCustomPhotoTotal(quantity);
      if (clean.photos.length !== quantity) {
        throw new Error("Please upload exactly one photo for each custom magnet.");
      }
      clean.photos = clean.photos.map((photo, index) => {
        const dataUrl = typeof photo?.dataUrl === "string" ? photo.dataUrl : "";
        if (!/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(dataUrl)) {
          throw new Error("Custom magnet photo " + (index + 1) + " is invalid. Please re-upload it.");
        }
        return { name: String(photo.name || "photo-" + (index + 1) + ".jpg").slice(0, 150), dataUrl };
      });
      customPhotoTotal += clean.lineTotal;
    } else if ((type === "handmade" || type === "seasonal" || sku.startsWith("SEA-")) && /^(?:MAG|SEA)-[A-Z0-9-]+$/.test(sku)) {
      handmadeQuantity += quantity;
      clean.lineTotal = quantity * 5;
    } else {
      throw new Error(
        "Unrecognized product in cart: " + sku
      );
    }
    totalQuantity += quantity;
    cleanItems.push(clean);
  }
  // D1 has a 2 MB row/string limit. Leave headroom for order details and the payment record.
  if (new TextEncoder().encode(JSON.stringify(cleanItems)).byteLength > MAX_ORDER_ITEMS_BYTES) {
    throw new Error("Your cart photos are too large to save safely. Remove and recreate the custom bundles using the current photo editor, or place separate orders.");
  }
  const merchandiseTotal = calculateReadyMadeTotal(handmadeQuantity) + customPhotoTotal + specialtyTotal + saveDateTotal;
  return {
    cleanItems,
    totalQuantity,
    merchandiseTotal: Number(merchandiseTotal.toFixed(2)),
    customPhotoTotal: Number(customPhotoTotal.toFixed(2))
  };
}
__name(priceCart, "priceCart");
function shippingParcelList(items, env = {}) {
  const parcels = [];
  const keychainBoxes = [];
  let looseMagnets = 0;
  let keychainCount = 0;
  function addBox(magnetCount) {
    if (!Number.isSafeInteger(magnetCount) || magnetCount < 1 || magnetCount > 18) {
      throw new Error("Invalid magnet count for shipping box.");
    }
    const weight = Number(
      (1.1 + 0.6 * magnetCount).toFixed(2)
    );
    parcels.push({
      length: magnetCount <= 6 ? "4" : "6",
      width: magnetCount <= 6 ? "4" : "5",
      height: magnetCount <= 6 ? "2" : "3",
      distance_unit: "in",
      weight: String(weight),
      mass_unit: "oz"
    });
  }
  __name(addBox, "addBox");
  for (const item of items) {
    const sku = String(item.sku || "").trim().toUpperCase();
    const qty = validQuantity(item.quantity);
    if (!qty) {
      throw new Error("Invalid item quantity for shipping.");
    }
    if (sku === "SAVE-DATE-SET") {
      throw new Error(
        "Save the Date orders require a custom shipping quote. Please contact the shop before paying."
      );
    }
    if (sku === "SPECIAL-WESTERN") {
      for (let i = 0; i < qty; i++) {
        addBox(6);
      }
    } else if (sku === "SPECIAL-ALPHABET") {
      for (let i = 0; i < qty; i++) {
        addBox(18);
        addBox(17);
        addBox(17);
      }
    } else if (sku === "SPECIAL-CUSTOM-NAME") {
      const count = validQuantity(item.magnetCount, 18);
      if (!Object.prototype.hasOwnProperty.call(SPECIALTY_NAME_PRICES, count)) {
        throw new Error("Invalid custom name magnet count.");
      }
      looseMagnets += qty * count;
    } else if (sku === "CUSTOM-KEYCHAIN") {
      const weights = keychainWeights(env);
      if (!weights || !Object.hasOwn(KEYCHAIN_PRICES, qty)) throw Error("Keychain shipping is not available yet. Arrange local pickup with Carmen and use PICKUP, or contact the shop.");
      keychainCount += qty;
      keychainBoxes.push({length:"4",width:"4",height:"2",distance_unit:"in",weight:String(weights[qty]),mass_unit:"oz"});
    } else if (sku === "CUSTOM-PHOTO" || /^(?:MAG|SEA)-[A-Z0-9-]+$/.test(sku)) {
      looseMagnets += qty;
    } else {
      throw new Error(
        "Unrecognized product for shipping: " + sku
      );
    }
  }
  if (looseMagnets > 500 || parcels.length + keychainBoxes.length > 500) {
    throw new Error(
      "This order is too large for automatic shipping. Please contact the shop."
    );
  }
  // Carmen confirmed that up to six magnets and three keychains fit comfortably
  // in one 6 x 5 x 3 box. Use the combined packed estimates (not a deduction
  // for duplicate packaging) until an actual mixed packed weight is measured.
  if (looseMagnets >= 1 && looseMagnets <= 6 && keychainCount >= 1 && keychainCount <= 3 && parcels.length === 0) {
    const weight = Number((1.1 + 0.6 * looseMagnets + keychainBoxes.reduce((sum, box) => sum + Number(box.weight), 0)).toFixed(2));
    parcels.push({length:"6",width:"5",height:"3",distance_unit:"in",weight:String(weight),mass_unit:"oz"});
    looseMagnets = 0;
  } else {
    parcels.push(...keychainBoxes);
  }
  while (looseMagnets > 0) {
    const count = Math.min(18, looseMagnets);
    addBox(count);
    looseMagnets -= count;
  }
  if (!parcels.length || parcels.length > 500) {
    throw new Error("Invalid shipping parcels.");
  }
  return parcels;
}
__name(shippingParcelList, "shippingParcelList");
async function shippingCalculation(items, shipping, env) {
  if (!env.SHIPPO_API_TOKEN || !env.SHIP_FROM_STREET1 || !env.SHIP_FROM_CITY || !env.SHIP_FROM_STATE || !env.SHIP_FROM_ZIP || !env.SHIP_FROM_COUNTRY) {
    throw new Error(
      "Live shipping is not configured. Please contact the shop."
    );
  }
  const dest = {
    name: "Customer",
    street1: String(shipping?.address || "").trim(),
    street2: String(shipping?.address2 || "").trim(),
    city: String(shipping?.city || "").trim(),
    state: String(shipping?.state || "").trim(),
    zip: String(shipping?.zip || "").trim(),
    country: String(shipping?.country || "US").trim().toUpperCase()
  };
  if (!dest.street1 || !dest.city || !dest.state || !dest.zip || !/^[A-Z]{2}$/.test(dest.country)) {
    throw new Error(
      "Enter your complete shipping address to calculate shipping."
    );
  }
  const origin = {
    name: "Tiny Memories Magnet Co.",
    street1: String(env.SHIP_FROM_STREET1),
    city: String(env.SHIP_FROM_CITY),
    state: String(env.SHIP_FROM_STATE),
    zip: String(env.SHIP_FROM_ZIP),
    country: String(env.SHIP_FROM_COUNTRY)
  };
  const parcels = shippingParcelList(items, env);
  const hasKeychains = items.some(item => String(item.sku || "").trim().toUpperCase() === "CUSTOM-KEYCHAIN");
  const hasOtherProducts = items.some(item => String(item.sku || "").trim().toUpperCase() !== "CUSTOM-KEYCHAIN");
  async function quoteParcels(quoteBoxes) {
  const response = await fetch(
    "https://api.goshippo.com/shipments/",
    {
      method: "POST",
      headers: {
        Authorization: `ShippoToken ${env.SHIPPO_API_TOKEN}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        address_from: origin,
        address_to: dest,
        parcels: quoteBoxes,
        async: false
      })
    }
  );
  if (!response.ok) {
    console.error(
      "Shippo rate request failed",
      response.status
    );
    throw new Error(
      "Shipping rates are temporarily unavailable. Please try again."
    );
  }
  const data = await response.json();
  const rates = (Array.isArray(data.rates) ? data.rates : []).filter(
    (rate) => rate.currency === "USD" && Number.isFinite(Number(rate.amount)) && Number(rate.amount) > 0 && (!rate.attributes || !rate.attributes.includes("DEPRECATED")) && !rate.messages?.some(
      (message) => message.code === "RATE_UNAVAILABLE"
    )
  ).sort(
    (a, b) => Number(a.amount) - Number(b.amount)
  );
  if (!rates.length) {
    throw new Error(
      "No shipping rates are available for this address. Please contact the shop."
    );
  }
  return {
    amount: Number(
      Number(rates[0].amount).toFixed(2)
    ),
    source: "shippo",
    service: rates[0].servicelevel?.name || "Shipping",
    carrier: rates[0].provider || "Carrier"
  };
  }
  if (hasKeychains && hasOtherProducts && parcels.length > 1) {
    // Mixed orders exceeding the confirmed box capacity require separate boxes.
    // Quote each separately to avoid a multi-piece rate excluding cheaper services.
    if (parcels.length > 12) throw Error("This mixed order requires a custom shipping quote. Please contact the shop.");
    const quotes = [];
    for (const parcel of parcels) quotes.push(await quoteParcels([parcel]));
    return {
      amount: Number(quotes.reduce((sum, quote) => sum + quote.amount, 0).toFixed(2)),
      source: "shippo",
      service: quotes.every(q => q.service === quotes[0].service) ? quotes[0].service + " (" + quotes.length + " packages)" : "Multiple packages",
      carrier: quotes.every(q => q.carrier === quotes[0].carrier) ? quotes[0].carrier : "Multiple carriers"
    };
  }
  return quoteParcels(parcels);
}
__name(shippingCalculation, "shippingCalculation");
async function shippingQuoteEndpoint(request, env) {
  if (!isSameSiteRequest(request)) {
    return json({ error: "Invalid origin." }, 403);
  }
  try {
    const body = await request.json();
    const items = Array.isArray(body.cart) ? body.cart : [];
    if (!items.length || items.length > 100) {
      return json({ error: "Invalid cart." }, 400);
    }
    priceCart(items, env);
    const quote = await shippingCalculation(
      items,
      body.shipping || {},
      env
    );
    return json({
      shippingTotal: quote.amount,
      source: quote.source,
      service: quote.service || null,
      carrier: quote.carrier || null
    });
  } catch (error) {
    return json({
      error: error.message || "Could not calculate shipping."
    }, 400);
  }
}
__name(shippingQuoteEndpoint, "shippingQuoteEndpoint");
function getPayPalBaseUrl(env) {
  return ["live", "production"].includes(
    String(env.PAYPAL_ENV || "").trim().toLowerCase()
  ) ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";
}
__name(getPayPalBaseUrl, "getPayPalBaseUrl");
async function getPayPalAccessToken(env) {
  const credentials = `${env.PAYPAL_CLIENT_ID}:${env.PAYPAL_CLIENT_SECRET}`;
  const response = await fetch(
    `${getPayPalBaseUrl(env)}/v1/oauth2/token`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${btoa(credentials)}`,
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: "grant_type=client_credentials"
    }
  );
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    console.error("PayPal authentication error:", {
      status: response.status,
      error: errorData.error || "unknown",
      description: errorData.error_description || ""
    });
    throw new Error("PayPal authentication failed.");
  }
  const data = await response.json();
  return data.access_token;
}
__name(getPayPalAccessToken, "getPayPalAccessToken");
async function createOrder(request, env) {
  try {
    if (!env.PAYPAL_CLIENT_ID || !env.PAYPAL_CLIENT_SECRET) {
      return json(
        { error: "PayPal credentials are not configured." },
        500
      );
    }
    const body = await request.json();
    const items = Array.isArray(body.cart) ? body.cart : Array.isArray(body.items) ? body.items : [];
    const customer = body.customer || {};
    const shipping = body.shipping || {};
    const orderNotes = body.orderNotes || "";
    if (items.length === 0) {
      return json({ error: "Your cart is empty." }, 400);
    }
    let priced;
    try {
      priced = priceCart(items, env);
    } catch (error) {
      return json({ error: error.message }, 400);
    }
    const {
      cleanItems,
      totalQuantity,
      merchandiseTotal,
      customPhotoTotal
    } = priced;
    const requestedDiscountCode = String(
      body.discountCode || body.promoCode || ""
    ).trim().toUpperCase();
    const pickup = requestedDiscountCode === "PICKUP";
    const shippingTotal = pickup ? 0 : (await shippingCalculation(items, shipping, env)).amount;
    let discountCode = "";
    let discountAmount = 0;
    if (pickup) {
      discountCode = "PICKUP";
    } else if (requestedDiscountCode) {
      if (requestedDiscountCode === "BLACKFRIDAY" && requestedDiscountCode === blackFridayCode(env)) {
        try {
          discountAmount = calculateBlackFridayDiscount(env, priced);
          discountCode = requestedDiscountCode;
        } catch (error) {
          return json({ error: error.message }, 400);
        }
      } else {
        if (requestedDiscountCode !== "TINY10") {
          return json(
            { error: "Invalid discount code." },
            400
          );
        }
        try {
          discountAmount = await calculateTiny10Discount(
            env,
            customer.email,
            customPhotoTotal
          );
          discountCode = "TINY10";
        } catch (error) {
          return json(
            { error: error.message },
            400
          );
        }
      }
    }
    const total = Number(
      (merchandiseTotal + shippingTotal - discountAmount).toFixed(2)
    );
    const accessToken = await getPayPalAccessToken(env);
    const paypalResponse = await fetch(
      `${getPayPalBaseUrl(env)}/v2/checkout/orders`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`
        },
        body: JSON.stringify({
          intent: "CAPTURE",
          ...(pickup ? { application_context: { shipping_preference: "NO_SHIPPING" } } : {}),
          purchase_units: [
            {
              amount: {
                currency_code: "USD",
                value: total.toFixed(2),
                breakdown: {
                  item_total: {
                    currency_code: "USD",
                    value: merchandiseTotal.toFixed(2)
                  },
                  shipping: {
                    currency_code: "USD",
                    value: shippingTotal.toFixed(2)
                  },
                  ...discountAmount > 0 ? {
                    discount: {
                      currency_code: "USD",
                      value: discountAmount.toFixed(2)
                    }
                  } : {}
                }
              },
              description: "Tiny Memories Magnet Co. order"
            }
          ]
        })
      }
    );
    const paypalData = await paypalResponse.json();
    if (!paypalResponse.ok || !paypalData.id) {
      return json(
        { error: "PayPal could not create the order." },
        500
      );
    }
    const orderId = "order-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8);
    await env.DB.prepare(`
      INSERT INTO orders (
        id,
        created_at,
        status,
        paypal_order_id,
        customer_json,
        shipping_json,
        order_notes,
        items_json,
        total_quantity,
        merchandise_total,
        shipping_total,
        total,
        discount_code,
        discount_amount,
        paypal_capture_json,
        paid_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(
      orderId,
      (/* @__PURE__ */ new Date()).toISOString(),
      "PENDING",
      paypalData.id,
      JSON.stringify({
        firstName: customer.firstName || "",
        lastName: customer.lastName || "",
        email: customer.email || "",
        phone: customer.phone || ""
      }),
      JSON.stringify({
        address: shipping.address || "",
        address2: shipping.address2 || "",
        city: shipping.city || "",
        state: shipping.state || "",
        zip: shipping.zip || "",
        country: shipping.country || ""
      }),
      ((pickup ? "LOCAL PICKUP / PERSONAL DELIVERY - DO NOT SHIP\n" : "") + String(orderNotes)).slice(0, 3e3),
      JSON.stringify(cleanItems),
      totalQuantity,
      merchandiseTotal,
      shippingTotal,
      total,
      discountCode || null,
      discountAmount,
      null,
      null
    ).run();
    return json({
      id: paypalData.id,
      total
    });
  } catch (error) {
    console.error("Create order error:", error);
    return json(
      { error: "Unable to create PayPal order." },
      500
    );
  }
}
__name(createOrder, "createOrder");
async function findActiveTiny10Claim(env, email) {
  const claim = await env.DB.prepare(`
    SELECT paypal_order_id, redeemed_at
    FROM discount_redemptions
    WHERE LOWER(TRIM(email)) = ?
      AND UPPER(TRIM(discount_code)) = 'TINY10'
    LIMIT 1
  `).bind(email).first();
  if (!claim) return null;
  const owner = await env.DB.prepare(`
    SELECT status FROM orders
    WHERE paypal_order_id = ? LIMIT 1
  `).bind(claim.paypal_order_id).first();
  if (!owner || owner.status === "PAID") return claim;
  try {
    const token = await getPayPalAccessToken(env);
    const response = await fetch(
      `${getPayPalBaseUrl(env)}/v2/checkout/orders/${encodeURIComponent(claim.paypal_order_id)}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!response.ok) return claim;
    const paypalOrder = await response.json();
    if (paypalOrder.status !== "VOIDED") return claim;
    await env.DB.prepare(`
      DELETE FROM discount_redemptions
      WHERE LOWER(TRIM(email)) = ?
        AND UPPER(TRIM(discount_code)) = 'TINY10'
        AND paypal_order_id = ?
        AND NOT EXISTS (
          SELECT 1 FROM orders
          WHERE paypal_order_id = ? AND status = 'PAID'
        )
    `).bind(
      email,
      claim.paypal_order_id,
      claim.paypal_order_id
    ).run();
    return await env.DB.prepare(`
      SELECT paypal_order_id FROM discount_redemptions
      WHERE LOWER(TRIM(email)) = ?
        AND UPPER(TRIM(discount_code)) = 'TINY10'
      LIMIT 1
    `).bind(email).first();
  } catch (error) {
    console.error(
      "TINY10 reservation reconciliation failed:",
      error
    );
    return claim;
  }
}
__name(findActiveTiny10Claim, "findActiveTiny10Claim");
async function captureOrder(orderID, env) {
  const lock = await env.DB.prepare("INSERT OR IGNORE INTO order_payment_locks (paypal_order_id, kind) VALUES (?, 'capture')").bind(orderID).run();
  if (lock.meta?.changes !== 1) return json({ error: "This order is being processed or was closed. Contact the shop before paying again." }, 409);
  try {
    return await captureOrderUnlocked(orderID, env);
  } finally {
    await env.DB.prepare("DELETE FROM order_payment_locks WHERE paypal_order_id = ? AND kind = 'capture'").bind(orderID).run();
  }
}
__name(captureOrder, "captureOrder");
async function captureOrderUnlocked(orderID, env) {
  try {
    if (!env.DB || !env.PAYPAL_CLIENT_ID || !env.PAYPAL_CLIENT_SECRET) {
      return json({
        error: "Payment configuration is unavailable."
      }, 500);
    }
    const order = await env.DB.prepare(`
      SELECT id, status, customer_json,
             discount_code, discount_amount
      FROM orders
      WHERE paypal_order_id = ?
      LIMIT 1
    `).bind(orderID).first();
    if (!order) {
      return json({ error: "Order not found." }, 404);
    }
    if (order.status === "PAID") {
      const blackFridayBonus2 = order.discount_code === "BLACKFRIDAY" ? await awardBlackFriday(env, orderID) : false;
      return json({
        blackFridayBonus: blackFridayBonus2,
        success: true,
        status: "COMPLETED"
      });
    }
    const token = await getPayPalAccessToken(env);
    const base = getPayPalBaseUrl(env);
    const endpoint = `${base}/v2/checkout/orders/${encodeURIComponent(orderID)}`;
    const headers = {
      Authorization: `Bearer ${token}`
    };
    const checkResponse = await fetch(endpoint, {
      method: "GET",
      headers
    });
    if (!checkResponse.ok) {
      return json({
        error: "Could not verify PayPal payment status. Please retry this order."
      }, 502);
    }
    const paypalOrder = await checkResponse.json();
    const usesTiny10 = order.discount_code === "TINY10" && Number(order.discount_amount) > 0;
    const customer = JSON.parse(
      order.customer_json || "{}"
    );
    const email = usesTiny10 ? normalizedEmail(customer.email) : null;
    if (paypalOrder.status === "COMPLETED") {
      const paidAt2 = (/* @__PURE__ */ new Date()).toISOString();
      await env.DB.prepare(`
        UPDATE orders
        SET status = 'PAID',
            paypal_capture_json = ?,
            paid_at = ?
        WHERE paypal_order_id = ?
      `).bind(
        JSON.stringify(paypalOrder),
        paidAt2,
        orderID
      ).run();
      if (usesTiny10 && email) {
        await env.DB.prepare(`
          UPDATE discount_redemptions
          SET redeemed_at = ?
          WHERE LOWER(email) = ?
            AND UPPER(discount_code) = 'TINY10'
            AND paypal_order_id = ?
        `).bind(
          paidAt2,
          email,
          orderID
        ).run();
      }
      const blackFridayBonus2 = order.discount_code === "BLACKFRIDAY" ? await awardBlackFriday(env, orderID) : false;
      return json({
        blackFridayBonus: blackFridayBonus2,
        success: true,
        status: "COMPLETED",
        paypal: paypalOrder
      });
    }
    if (paypalOrder.status !== "APPROVED") {
      return json({
        error: "PayPal payment has not been approved.",
        status: paypalOrder.status
      }, 400);
    }
    if (usesTiny10) {
      if (!email) {
        return json({
          error: "Invalid customer email for TINY10."
        }, 400);
      }
      const priorPaid = await env.DB.prepare(`
        SELECT id FROM orders
        WHERE status = 'PAID'
          AND id != ?
          AND LOWER(TRIM(json_extract(
            customer_json, '$.email'
          ))) = ?
        LIMIT 1
      `).bind(order.id, email).first();
      if (priorPaid) {
        return json({
          error: "TINY10 is for first-time customers only."
        }, 400);
      }
      const existingClaim = await findActiveTiny10Claim(env, email);
      if (existingClaim && existingClaim.paypal_order_id !== orderID) {
        return json({
          error: "TINY10 is already reserved or used."
        }, 409);
      }
      const reservation = await env.DB.prepare(`
        INSERT INTO discount_redemptions
          (email, discount_code, paypal_order_id,
           discount_amount, redeemed_at)
        VALUES (?, 'TINY10', ?, ?, NULL)
        ON CONFLICT DO NOTHING
      `).bind(
        email,
        orderID,
        Number(order.discount_amount)
      ).run();
      if (reservation.meta?.changes !== 1) {
        const owner = await env.DB.prepare(`
          SELECT paypal_order_id
          FROM discount_redemptions
          WHERE LOWER(TRIM(email)) = ?
            AND UPPER(TRIM(discount_code)) = 'TINY10'
          LIMIT 1
        `).bind(email).first();
        if (!owner || owner.paypal_order_id !== orderID) {
          return json({
            error: "TINY10 has already been reserved or used."
          }, 409);
        }
      }
    }
    const captureResponse = await fetch(
      `${endpoint}/capture`,
      {
        method: "POST",
        headers: {
          ...headers,
          "Content-Type": "application/json",
          "PayPal-Request-Id": `capture-${order.id}`.slice(0, 108)
        }
      }
    );
    const captureData = await captureResponse.json();
    if (!captureResponse.ok) {
      console.error(
        "PayPal capture not confirmed:",
        captureData
      );
      return json({
        error: "Payment could not be confirmed. Retry this same order; do not place a second order yet."
      }, 502);
    }
    const paid = captureData.status === "COMPLETED";
    const paidAt = paid ? (/* @__PURE__ */ new Date()).toISOString() : null;
    await env.DB.prepare(`
      UPDATE orders
      SET status = ?,
          paypal_capture_json = ?,
          paid_at = ?
      WHERE paypal_order_id = ?
    `).bind(
      paid ? "PAID" : "PENDING",
      JSON.stringify(captureData),
      paidAt,
      orderID
    ).run();
    if (paid && usesTiny10 && email) {
      await env.DB.prepare(`
        UPDATE discount_redemptions
        SET redeemed_at = ?
        WHERE LOWER(email) = ?
          AND UPPER(discount_code) = 'TINY10'
          AND paypal_order_id = ?
      `).bind(
        paidAt,
        email,
        orderID
      ).run();
    }
    const blackFridayBonus = paid && order.discount_code === "BLACKFRIDAY" ? await awardBlackFriday(env, orderID) : false;
    return json({
      blackFridayBonus,
      success: paid,
      status: captureData.status,
      paypal: captureData
    });
  } catch (error) {
    console.error("Capture order error:", error);
    return json({
      error: "Unable to confirm payment. Retry the same order or contact us."
    }, 500);
  }
}
__name(captureOrderUnlocked, "captureOrderUnlocked");
function isAdmin(request, env) {
  if (!env.ADMIN_PASSWORD) return false;
  const supplied = request.headers.get("x-admin-password") || "";
  return supplied === env.ADMIN_PASSWORD;
}
__name(isAdmin, "isAdmin");
function adminError(request, env) {
  if (!env.ADMIN_PASSWORD) {
    return json(
      { error: "Admin password is not configured." },
      500
    );
  }
  if (!isAdmin(request, env)) {
    return json({ error: "Unauthorized." }, 401);
  }
  return null;
}
__name(adminError, "adminError");
async function trackPageView(request, env) {
  try {
    const origin = request.headers.get("Origin");
    if (origin && origin !== new URL(request.url).origin) {
      return json({ error: "Invalid origin." }, 403);
    }
    const body = await request.json();
    let page = String(body.page || "").trim().split("?")[0].split("#")[0];
    if (!page.startsWith("/") || page.length > 200) {
      return json({ error: "Invalid page." }, 400);
    }
    if (page.startsWith("/api/") || page === "/admin.html" || page.includes("..")) {
      return json({ error: "Page not tracked." }, 400);
    }
    if (page === "/") {
      page = "/index.html";
    }
    const day = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
    await env.DB.prepare(`
      INSERT INTO page_views (day, page, views)
      VALUES (?, ?, 1)
      ON CONFLICT(day, page)
      DO UPDATE SET views = views + 1
    `).bind(day, page).run();
    return json({ success: true });
  } catch (error) {
    console.error("Page view tracking error:", error);
    return json(
      { error: "Could not record page view." },
      500
    );
  }
}
__name(trackPageView, "trackPageView");
async function getAdminStats(request, env) {
  const authError = adminError(request, env);
  if (authError) return authError;
  try {
    const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
    const views = await env.DB.prepare(`
      SELECT
        COALESCE(SUM(views), 0) AS total_views,
        COALESCE(
          SUM(CASE WHEN day = ? THEN views ELSE 0 END),
          0
        ) AS today_views
      FROM page_views
    `).bind(today).first();
    const orders = await env.DB.prepare(`
      SELECT
        COUNT(CASE WHEN NOT EXISTS (SELECT 1 FROM order_payment_locks l WHERE l.paypal_order_id = orders.paypal_order_id AND l.kind = 'duplicate') THEN 1 END) AS total_orders,
        COALESCE(
          SUM(CASE WHEN status = 'PAID' THEN 1 ELSE 0 END),
          0
        ) AS paid_orders,
        COALESCE(
          SUM(CASE WHEN status = 'PAID' THEN total ELSE 0 END),
          0
        ) AS total_sales
      FROM orders
    `).first();
    return json({
      totalViews: Number(views?.total_views || 0),
      todayViews: Number(views?.today_views || 0),
      totalOrders: Number(orders?.total_orders || 0),
      paidOrders: Number(orders?.paid_orders || 0),
      totalSales: Number(orders?.total_sales || 0),
      timezone: "UTC"
    });
  } catch (error) {
    console.error("Admin stats error:", error);
    return json(
      { error: "Unable to load statistics." },
      500
    );
  }
}
__name(getAdminStats, "getAdminStats");
async function getAdminSubscribers(request, env) {
  const authError = adminError(request, env);
  if (authError) return authError;
  try {
    const result = await env.DB.prepare(`
      SELECT email, first_name, subscribed_at, status
      FROM email_subscribers
      ORDER BY subscribed_at DESC
      LIMIT 1000
    `).all();
    return json((result.results || []).map((row) => ({
      email: row.email,
      firstName: row.first_name || "",
      subscribedAt: row.subscribed_at,
      status: row.status
    })));
  } catch (error) {
    console.error("Admin subscribers error:", error);
    return json({
      error: "Unable to load email subscribers."
    }, 500);
  }
}
__name(getAdminSubscribers, "getAdminSubscribers");
async function getAdminOrders(request, env) {
  const authError = adminError(request, env);
  if (authError) return authError;
  try {
    const result = await env.DB.prepare(`
      SELECT
        o.*,
        f.shipped_at AS fulfillment_shipped_at,
        f.archived_at AS fulfillment_archived_at
      FROM orders o
      LEFT JOIN order_fulfillment f
        ON f.order_id = o.id
      ORDER BY o.created_at DESC
    `).all();
    const orders = (result.results || []).map((row) => ({
      id: row.id,
      createdAt: row.created_at,
      status: row.status,
      paypalOrderId: row.paypal_order_id,
      customer: JSON.parse(row.customer_json || "{}"),
      shipping: JSON.parse(row.shipping_json || "{}"),
      orderNotes: row.order_notes || "",
      items: JSON.parse(row.items_json || "[]"),
      totalQuantity: row.total_quantity,
      merchandiseTotal: row.merchandise_total,
      shippingTotal: row.shipping_total,
      discountCode: row.discount_code || "",
      fulfillmentMethod: row.discount_code === "PICKUP" ? "PICKUP" : "SHIPPING",
      total: row.total,
      paypalCapture: row.paypal_capture_json ? JSON.parse(row.paypal_capture_json) : null,
      paidAt: row.paid_at || null,
      shippedAt: row.fulfillment_shipped_at || null,
      archivedAt: row.fulfillment_archived_at || null,
      fulfillmentStatus: row.fulfillment_archived_at ? "ARCHIVED" : row.fulfillment_shipped_at ? "SHIPPED" : "ACTIVE"
    }));
    const closed = await env.DB.prepare("SELECT * FROM order_payment_locks WHERE kind IN ('manual-paid','duplicate')").all();
    const closedMap = new Map((closed.results || []).map((r) => [r.paypal_order_id, r]));
    for (const order of orders) {
      const record = closedMap.get(order.paypalOrderId);
      if (!record) continue;
      if (record.kind === "duplicate") {
        order.archivedAt = record.recorded_at;
        order.fulfillmentStatus = "ARCHIVED";
        order.status = "DUPLICATE";
      } else {
        order.paymentMethod = record.payment_method;
      }
      order.orderNotes += "\n" + (record.kind === "duplicate" ? "Archived duplicate of " : "Manual payment: " + record.payment_method + " / reference: ") + record.reference;
    }
    const rewards = await env.DB.prepare("SELECT order_id FROM black_friday_rewards").all();
    const winners = new Set((rewards.results || []).map((r) => r.order_id));
    for (const order of orders) {
      order.blackFridayBonus = winners.has(order.id);
      if (order.blackFridayBonus) order.orderNotes += "\nBLACK FRIDAY: 1 free additional photo magnet. Await customer photo.";
    }
    return json(orders);
  } catch (error) {
    console.error("Admin orders error:", error);
    return json(
      { error: "Unable to load orders." },
      500
    );
  }
}
__name(getAdminOrders, "getAdminOrders");
async function updateFulfillment(request, env, orderId, action) {
  const authError = adminError(request, env);
  if (authError) return authError;
  if (!orderId || orderId.length > 150) {
    return json({ error: "Invalid order ID." }, 400);
  }
  try {
    const order = await env.DB.prepare(`
      SELECT
        o.id,
        o.status,
        f.shipped_at,
        f.archived_at
      FROM orders o
      LEFT JOIN order_fulfillment f
        ON f.order_id = o.id
      WHERE o.id = ?
      LIMIT 1
    `).bind(orderId).first();
    if (!order) {
      return json({ error: "Order not found." }, 404);
    }
    if (order.status !== "PAID") {
      return json(
        {
          error: "Only paid orders can be marked as shipped or archived."
        },
        400
      );
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    if (action === "ship") {
      if (order.archived_at) {
        return json(
          { error: "Restore this order before updating it." },
          400
        );
      }
      if (order.shipped_at) {
        return json({
          success: true,
          fulfillmentStatus: "SHIPPED",
          shippedAt: order.shipped_at
        });
      }
      await env.DB.prepare(`
        INSERT INTO order_fulfillment (
          order_id, shipped_at, archived_at
        )
        SELECT id, ?, NULL
        FROM orders
        WHERE id = ? AND status = 'PAID'
        ON CONFLICT(order_id)
        DO UPDATE SET
          shipped_at = COALESCE(
            order_fulfillment.shipped_at,
            excluded.shipped_at
          )
      `).bind(now, orderId).run();
      return json({
        success: true,
        fulfillmentStatus: "SHIPPED",
        shippedAt: now
      });
    }
    if (action === "archive") {
      if (!order.shipped_at) {
        return json(
          { error: "Mark this order as shipped first." },
          400
        );
      }
      if (order.archived_at) {
        return json({
          success: true,
          fulfillmentStatus: "ARCHIVED",
          archivedAt: order.archived_at
        });
      }
      await env.DB.prepare(`
        UPDATE order_fulfillment
        SET archived_at = ?
        WHERE order_id = ?
          AND shipped_at IS NOT NULL
          AND archived_at IS NULL
      `).bind(now, orderId).run();
      return json({
        success: true,
        fulfillmentStatus: "ARCHIVED",
        archivedAt: now
      });
    }
    if (action === "restore") {
      if (!order.archived_at) {
        return json({
          success: true,
          fulfillmentStatus: order.shipped_at ? "SHIPPED" : "ACTIVE"
        });
      }
      await env.DB.prepare(`
        UPDATE order_fulfillment
        SET archived_at = NULL
        WHERE order_id = ?
      `).bind(orderId).run();
      return json({
        success: true,
        fulfillmentStatus: "SHIPPED"
      });
    }
    return json({ error: "Invalid action." }, 400);
  } catch (error) {
    console.error("Fulfillment update error:", error);
    return json(
      { error: "Unable to update order." },
      500
    );
  }
}
__name(updateFulfillment, "updateFulfillment");
async function deleteUnpaidOrder(request, env, orderId) {
  const authError = adminError(request, env);
  if (authError) return authError;
  if (!orderId || orderId.length > 150) {
    return json({ error: "Invalid order ID." }, 400);
  }
  if (!env.DB) {
    return json({ error: "Database is unavailable." }, 503);
  }
  try {
    const body = await request.json().catch(() => ({}));
    const manualOverride = body.manualOverride === true && body.confirmation === "DELETE PENDING ORDER";
    const order = await env.DB.prepare(`
      SELECT
        id,
        status,
        paypal_order_id,
        paypal_capture_json,
        paid_at
      FROM orders
      WHERE id = ?
      LIMIT 1
    `).bind(orderId).first();
    if (!order) {
      return json({ error: "Order not found." }, 404);
    }
    if (order.status !== "PENDING" || !order.paypal_order_id) {
      return json({
        error: "Only unpaid pending orders can be deleted."
      }, 409);
    }
    if (await env.DB.prepare("SELECT 1 FROM order_payment_locks WHERE paypal_order_id = ?").bind(order.paypal_order_id).first()) return json({ error: "Order is locked or closed." }, 409);
    const claim = await env.DB.prepare(`
      SELECT paypal_order_id
      FROM discount_redemptions
      WHERE paypal_order_id = ?
      LIMIT 1
    `).bind(order.paypal_order_id).first();
    if (claim) {
      return json({
        error: "This order has a discount reservation. Contact support before deleting it."
      }, 409);
    }
    if (order.paid_at || order.paypal_capture_json) {
      return json({
        error: "This order has payment records and cannot be deleted."
      }, 409);
    }
    if (!manualOverride) {
      if (!env.PAYPAL_CLIENT_ID || !env.PAYPAL_CLIENT_SECRET) {
        return json({
          error: "PayPal verification is unavailable.",
          manualOverrideAvailable: true
        }, 502);
      }
      let paypalResponse;
      try {
        const token = await getPayPalAccessToken(env);
        paypalResponse = await fetch(
          `${getPayPalBaseUrl(env)}/v2/checkout/orders/${encodeURIComponent(order.paypal_order_id)}`,
          {
            headers: {
              Authorization: `Bearer ${token}`
            }
          }
        );
      } catch (error) {
        console.error(
          "PayPal delete verification failed:",
          error
        );
        return json({
          error: "PayPal verification failed.",
          manualOverrideAvailable: true
        }, 502);
      }
      if (!paypalResponse.ok) {
        return json({
          error: "PayPal status could not be verified.",
          manualOverrideAvailable: true
        }, 502);
      }
      const paypalOrder = await paypalResponse.json();
      const safeStatuses = [
        "CREATED",
        "PAYER_ACTION_REQUIRED",
        "VOIDED"
      ];
      if (!safeStatuses.includes(paypalOrder.status)) {
        return json({
          error: "PayPal status is " + String(paypalOrder.status || "unknown") + ". This order cannot be safely deleted."
        }, 409);
      }
    }
    const deleted = await env.DB.prepare(`
      DELETE FROM orders
      WHERE id = ?
        AND status = 'PENDING'
        AND paypal_order_id = ?
        AND paid_at IS NULL
        AND paypal_capture_json IS NULL
        AND NOT EXISTS (
          SELECT 1
          FROM discount_redemptions
          WHERE paypal_order_id = ?
        )
        AND NOT EXISTS (
          SELECT 1
          FROM order_fulfillment
          WHERE order_id = ?
        )
    `).bind(
      orderId,
      order.paypal_order_id,
      order.paypal_order_id,
      orderId
    ).run();
    if (deleted.meta?.changes !== 1) {
      return json({
        error: "Order changed or has related records. Nothing was deleted."
      }, 409);
    }
    return json({ success: true });
  } catch (error) {
    console.error("Delete unpaid order error:", error);
    return json({
      error: "Unable to safely delete this order."
    }, 500);
  }
}
__name(deleteUnpaidOrder, "deleteUnpaidOrder");
var FIRST_ORDER_CODE = "TINY10";
var FIRST_ORDER_MINIMUM = 20;
var FIRST_ORDER_PERCENT = 10;
var FIRST_ORDER_MAX_SAVINGS = 5;
var EMAIL_FROM = "Tiny Memories Magnet Co. <hello@tinymemoriesmagnetco.com>";
function isSameSiteRequest(request) {
  const origin = request.headers.get("Origin");
  return !origin || origin === new URL(request.url).origin;
}
__name(isSameSiteRequest, "isSameSiteRequest");
function normalizedEmail(value) {
  const email = String(value || "").trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return null;
  }
  return email;
}
__name(normalizedEmail, "normalizedEmail");
function escapeEmailHtml(value) {
  return String(value).replace(
    /[&<>"']/g,
    (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]
  );
}
__name(escapeEmailHtml, "escapeEmailHtml");
async function sendResendEmail(env, { to, subject, html, text, unsubscribeUrl, attachments }) {
  if (!env.RESEND_API_KEY) {
    throw new Error("RESEND_API_KEY is not configured.");
  }
  const response = await fetch(
    "https://api.resend.com/emails",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        from: EMAIL_FROM,
        to: [to],
        subject,
        html,
        text,
        ...attachments ? { attachments } : {},
        ...unsubscribeUrl ? {
          headers: {
            "List-Unsubscribe": `<${unsubscribeUrl}>`
          }
        } : {}
      })
    }
  );
  if (!response.ok) {
    console.error(
      "Resend email delivery failed:",
      response.status
    );
    throw new Error("Email delivery failed.");
  }
  return response.json();
}
__name(sendResendEmail, "sendResendEmail");
async function subscribeToEmails(request, env) {
  if (!isSameSiteRequest(request)) {
    return json({ error: "Invalid origin." }, 403);
  }
  if (!env.DB) {
    return json({ error: "Database unavailable." }, 500);
  }
  try {
    const body = await request.json();
    if (body.website) {
      return json({ success: true });
    }
    const email = normalizedEmail(body.email);
    const firstName = String(
      body.firstName || ""
    ).trim().slice(0, 80);
    if (!email) {
      return json(
        { error: "Enter a valid email address." },
        400
      );
    }
    if (body.consent !== true) {
      return json(
        {
          error: "Please agree to receive marketing emails."
        },
        400
      );
    }
    const existing = await env.DB.prepare(`
      SELECT
        email,
        status,
        unsubscribe_token,
        welcome_sent_at
      FROM email_subscribers
      WHERE email = ?
    `).bind(email).first();
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const token = existing?.unsubscribe_token || crypto.randomUUID();
    if (existing) {
      if (existing.status !== "subscribed") {
        await env.DB.prepare(`
          UPDATE email_subscribers
          SET
            first_name = ?,
            consent_at = ?,
            subscribed_at = ?,
            status = 'subscribed'
          WHERE email = ?
        `).bind(firstName, now, now, email).run();
      }
    } else {
      await env.DB.prepare(`
        INSERT INTO email_subscribers (
          email,
          first_name,
          subscribed_at,
          consent_at,
          status,
          unsubscribe_token,
          welcome_sent_at
        )
        VALUES (?, ?, ?, ?, 'subscribed', ?, NULL)
      `).bind(
        email,
        firstName,
        now,
        now,
        token
      ).run();
    }
    if (env.WELCOME_DISCOUNT_READY === "true" && !existing?.welcome_sent_at) {
      const site = new URL(request.url).origin;
      const unsubscribeUrl = `${site}/api/unsubscribe?token=` + encodeURIComponent(token);
      const greeting = firstName ? `Hi ${escapeEmailHtml(firstName)},` : "Hello!";
      const html = `
        <div style="
          font-family: Georgia, serif;
          max-width: 580px;
          margin: auto;
          color: #383432;
          line-height: 1.7;
        ">
          <h1 style="color:#a96858">
            Welcome to Tiny Memories Magnet Co.!
          </h1>

          <p>${greeting}</p>

          <p>
            Thank you for joining our little community!
          </p>

          <p>
            Enjoy <strong>10% off your first order
            of $20 or more, up to $5</strong>
            with code:
          </p>

          <p style="
            font-size:28px;
            font-weight:bold;
            color:#a96858;
          ">
            ${FIRST_ORDER_CODE}
          </p>

          <p>
            Minimum $20 merchandise purchase.
            Shipping does not count toward
            the minimum. One use per customer.
          </p>

          <p>
            <a href="${site}/shop-magnets.html">
              Shop Handmade Magnets
            </a>
          </p>

          <p>
            <a href="${site}/custom-magnets.html">
              Create Custom Photo Magnets
            </a>
          </p>

          <p>
            Tiny memories. Big feelings.
          </p>

          <p style="font-size:12px">
            <a href="${unsubscribeUrl}">
              Unsubscribe
            </a>
          </p>
        </div>
      `;
      const text = `Welcome to Tiny Memories Magnet Co.! Use TINY10 for 10% off your first order of $20 or more, up to $5 savings. Minimum $20 merchandise purchase, excluding shipping. One use per customer. Shop: ${site}/shop-magnets.html. Unsubscribe: ${unsubscribeUrl}`;
      try {
        await sendResendEmail(env, {
          to: email,
          subject: "Welcome to Tiny Memories \u2014 your first-order gift",
          html,
          text,
          unsubscribeUrl
        });
        await env.DB.prepare(`
          UPDATE email_subscribers
          SET welcome_sent_at = ?
          WHERE email = ?
            AND welcome_sent_at IS NULL
            AND status = 'subscribed'
        `).bind((/* @__PURE__ */ new Date()).toISOString(), email).run();
      } catch (error) {
        console.error(
          "Welcome email could not be sent:",
          error
        );
      }
    }
    return json({
      success: true,
      message: "Thank you for joining our email list!"
    });
  } catch (error) {
    console.error("Email signup error:", error);
    return json(
      { error: "Unable to save your subscription." },
      500
    );
  }
}
__name(subscribeToEmails, "subscribeToEmails");
async function unsubscribeFromEmails(request, env) {
  const token = new URL(request.url).searchParams.get("token") || "";
  if (!/^[0-9a-f-]{36}$/i.test(token)) {
    return new Response(
      "Invalid unsubscribe link.",
      { status: 400 }
    );
  }
  try {
    await env.DB.prepare(`
      UPDATE email_subscribers
      SET status = 'unsubscribed'
      WHERE unsubscribe_token = ?
    `).bind(token).run();
    return new Response(
      "You have been unsubscribed from Tiny Memories Magnet Co. emails.",
      {
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "no-store"
        }
      }
    );
  } catch (error) {
    console.error("Unsubscribe error:", error);
    return new Response(
      "Could not process unsubscribe request.",
      { status: 500 }
    );
  }
}
__name(unsubscribeFromEmails, "unsubscribeFromEmails");
async function validateDiscount(request, env) {
  if (!isSameSiteRequest(request)) {
    return json({ error: "Invalid origin." }, 403);
  }
  if (!env.DB) {
    return json({ error: "Database unavailable." }, 500);
  }
  try {
    const body = await request.json();
    const code = String(body.discountCode || "").trim().toUpperCase();
    const email = normalizedEmail(body.email);
    if (code === "BLACKFRIDAY" && code === blackFridayCode(env)) {
      try {
        const priced2 = priceCart(Array.isArray(body.cart) ? body.cart : Array.isArray(body.items) ? body.items : [], env);
        const discountAmount2 = calculateBlackFridayDiscount(env, priced2);
        return json({ valid: true, discountCode: code, discountAmount: discountAmount2, merchandiseTotal: priced2.merchandiseTotal });
      } catch (error) {
        return json({ valid: false, error: error.message }, 400);
      }
    }
    if (code !== FIRST_ORDER_CODE) {
      return json({
        valid: false,
        error: "Invalid discount code."
      }, 400);
    }
    if (!email) {
      return json({
        valid: false,
        error: "Enter your email address first."
      }, 400);
    }
    const items = Array.isArray(body.cart) ? body.cart : Array.isArray(body.items) ? body.items : [];
    if (items.length === 0) {
      return json({
        valid: false,
        error: "Add products to your cart first."
      }, 400);
    }
    let priced;
    try {
      priced = priceCart(items, env);
    } catch (error) {
      return json({
        valid: false,
        error: error.message
      }, 400);
    }
    const merchandiseTotal = priced.merchandiseTotal;
    const customPhotoTotal = priced.customPhotoTotal;
    if (customPhotoTotal < FIRST_ORDER_MINIMUM) {
      return json({
        valid: false,
        minimumPurchase: FIRST_ORDER_MINIMUM,
        merchandiseTotal,
        amountNeeded: Number(
          (FIRST_ORDER_MINIMUM - customPhotoTotal).toFixed(2)
        ),
        error: "Spend at least $20 on Custom Photo Magnets to use TINY10."
      }, 400);
    }
    const subscriber = await env.DB.prepare(`
      SELECT email
      FROM email_subscribers
      WHERE email = ?
        AND status = 'subscribed'
      LIMIT 1
    `).bind(email).first();
    if (!subscriber) {
      return json({
        valid: false,
        error: "This offer is for email subscribers."
      }, 400);
    }
    const previousOrder = await env.DB.prepare(`
      SELECT id
      FROM orders
      WHERE status = 'PAID'
        AND LOWER(
          TRIM(json_extract(customer_json, '$.email'))
        ) = ?
      LIMIT 1
    `).bind(email).first();
    if (previousOrder) {
      return json({
        valid: false,
        error: "This offer is for first-time customers."
      }, 400);
    }
    const redemption = await findActiveTiny10Claim(
      env,
      email
    );
    if (redemption) {
      return json({
        valid: false,
        error: "This discount has already been used."
      }, 400);
    }
    const discountAmount = Number(
      Math.min(
        customPhotoTotal * (FIRST_ORDER_PERCENT / 100),
        FIRST_ORDER_MAX_SAVINGS
      ).toFixed(2)
    );
    const discountedMerchandiseTotal = Number(
      (merchandiseTotal - discountAmount).toFixed(2)
    );
    return json({
      valid: true,
      discountCode: FIRST_ORDER_CODE,
      percentage: FIRST_ORDER_PERCENT,
      minimumPurchase: FIRST_ORDER_MINIMUM,
      maximumDiscount: FIRST_ORDER_MAX_SAVINGS,
      merchandiseTotal,
      customPhotoTotal,
      discountAmount,
      shippingTotal: null,
      estimatedTotal: null,
      discountedMerchandiseTotal,
      message: "TINY10 is eligible for this cart and email. Shipping is calculated separately."
    });
  } catch (error) {
    console.error("Discount validation error:", error);
    return json({
      error: "Unable to validate discount."
    }, 500);
  }
}
__name(validateDiscount, "validateDiscount");
async function calculateTiny10Discount(env, email, customPhotoTotal) {
  const normalized = normalizedEmail(email);
  if (!normalized) {
    throw new Error("Enter a valid email address.");
  }
  if (customPhotoTotal < FIRST_ORDER_MINIMUM) {
    throw new Error(
      "Spend at least $20 on Custom Photo Magnets to use TINY10."
    );
  }
  const subscriber = await env.DB.prepare(`
    SELECT email
    FROM email_subscribers
    WHERE email = ?
      AND status = 'subscribed'
    LIMIT 1
  `).bind(normalized).first();
  if (!subscriber) {
    throw new Error(
      "TINY10 is available to email subscribers only."
    );
  }
  const previousOrder = await env.DB.prepare(`
    SELECT id
    FROM orders
    WHERE status = 'PAID'
      AND LOWER(TRIM(json_extract(customer_json, '$.email'))) = ?
    LIMIT 1
  `).bind(normalized).first();
  if (previousOrder) {
    throw new Error(
      "TINY10 is for first-time customers only."
    );
  }
  const alreadyUsed = await findActiveTiny10Claim(
    env,
    normalized
  );
  if (alreadyUsed) {
    throw new Error(
      "TINY10 has already been used."
    );
  }
  const discountCents = Math.min(
    Math.round(FIRST_ORDER_MAX_SAVINGS * 100),
    Math.round(
      customPhotoTotal * 100 * (FIRST_ORDER_PERCENT / 100)
    )
  );
  return discountCents / 100;
}
__name(calculateTiny10Discount, "calculateTiny10Discount");
async function submitSaveDateRequest(request, env) {
  if (!isSameSiteRequest(request)) {
    return json({ error: "Invalid origin." }, 403);
  }
  try {
    const body = await request.json();
    if (body.website) {
      return json({ success: true });
    }
    const email = normalizedEmail(body.email);
    const name = String(body.name || "").trim().slice(0, 150);
    const details = body.details || {};
    const names = String(details.names || "").trim().slice(0, 200);
    const date = String(details.date || "").trim().slice(0, 100);
    const colors = String(details.colors || "").trim().slice(0, 500);
    const design = String(details.design || "").trim().slice(0, 100);
    const ideas = String(details.ideas || "").trim().slice(0, 2e3);
    const wording = String(details.wording || "").trim().slice(0, 1e3);
    const quantity = Number(body.quantity);
    if (!email || !name || !names || !date || !design || ![50, 75, 100, 150, 200].includes(quantity)) {
      return json({
        error: "Please complete the required request details."
      }, 400);
    }
    const photo = String(body.photo || "");
    const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(photo);
    if (!match || photo.length > 45e4) {
      return json({
        error: "Please upload a valid compressed photo."
      }, 400);
    }
    const lines = [
      "New Save the Date custom design request",
      `Customer: ${name}`,
      `Email: ${email}`,
      `Sets: ${quantity}`,
      `Names: ${names}`,
      `Date: ${date}`,
      `Design: ${design}`,
      `Colors: ${colors}`,
      `Wording: ${wording}`,
      `Ideas: ${ideas}`,
      `Envelopes: ${details.envelopes === "quote" ? "Quote requested" : "Not needed"}`
    ];
    const message = lines.join("\n");
    await sendResendEmail(env, {
      to: "tinymemoriesmagnetco@outlook.com",
      subject: "New Save the Date custom request",
      html: '<pre style="white-space:pre-wrap;font-family:Arial,sans-serif">' + escapeEmailHtml(message) + "</pre>",
      text: message,
      attachments: [{
        filename: "save-the-date-photo." + (match[1] === "jpeg" ? "jpg" : match[1]),
        content: match[2]
      }]
    });
    return json({ success: true });
  } catch (error) {
    console.error("Save the Date request error:", error);
    return json({
      error: "Could not send your request. Please email us directly."
    }, 500);
  }
}
__name(submitSaveDateRequest, "submitSaveDateRequest");
var VENDOR_PRICES = CUSTOM_PHOTO_PRICES;
var VENDOR_MAX_PHOTO_BYTES = 15 * 1024 * 1024;
var VENDOR_MAX_REQUEST_BYTES = 25 * 1024 * 1024;
function vendorPhotoRecord(raw) {
  const value = JSON.parse(raw || "[]");
  if (Array.isArray(value)) return {keys:value,productType:"magnet",keychains:[]};
  if (!value || !Array.isArray(value.keys)) throw Error("Invalid vendor photo record.");
  return {keys:value.keys,productType:value.productType==="keychain"?"keychain":"magnet",keychains:Array.isArray(value.keychains)?value.keychains:[]};
}
function vendorRecordFields(raw) {
  const record = vendorPhotoRecord(raw);
  return {photoCount:record.keys.length,productType:record.productType,keychains:record.keychains};
}
function vendorOriginOK(request) {
  const origin = request.headers.get("Origin");
  return !origin || origin === new URL(request.url).origin;
}
__name(vendorOriginOK, "vendorOriginOK");
function vendorFileType(bytes, filename) {
  const a = new Uint8Array(bytes.slice(0, 16));
  if (a[0] === 255 && a[1] === 216 && a[2] === 255) return "image/jpeg";
  if (a[0] === 137 && a[1] === 80 && a[2] === 78 && a[3] === 71 && a[4] === 13 && a[5] === 10) return "image/png";
  const boxType = String.fromCharCode(...a.slice(4, 8));
  const heicBrand = String.fromCharCode(...a.slice(8, 12));
  if (boxType === "ftyp" && /^(heic|heix|hevc|hevx|mif1|msf1)$/.test(heicBrand)) return "image/heic";
  return null;
}
__name(vendorFileType, "vendorFileType");
async function submitVendorOrder(request, env) {
  if (!vendorOriginOK(request)) return json({ error: "Invalid origin." }, 403);
  if (!env.DB || !env.VENDOR_PHOTOS) return json({ error: "Vendor storage is not configured." }, 503);
  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > VENDOR_MAX_REQUEST_BYTES) return json({ error: "Photos exceed upload limit." }, 413);
  let uploaded = [];
  let saved = false;
  try {
    const form = await request.formData();
    const name = String(form.get("customerName") || "").trim().slice(0, 100);
    const contact = String(form.get("contact") || "").trim().slice(0, 160);
    const notes = String(form.get("notes") || "").trim().slice(0, 500);
    const quantity = Number(form.get("bundle"));
    const photos = form.getAll("photos");
    const productType = String(form.get("productType") || "magnet");
    if (!name || !["magnet","keychain"].includes(productType)) return json({error:"Enter your name and select a product."},400);
    let keychains = [], total;
    if (productType === "keychain") {
      let choices;
      try { choices = validateKeychainChoices(JSON.parse(String(form.get("keychains") || "[]")), quantity, env); }
      catch (error) { return json({error:error.message},400); }
      let next = 1;
      keychains = choices.map(choice => ({...choice,frontIndex:next++,...(choice.backType==="photo"?{backIndex:next++}:{})}));
      if (photos.length !== next-1) return json({error:"Upload the selected front and back photos for each keychain."},400);
      total = KEYCHAIN_PRICES[quantity];
    } else {
      if (!Object.hasOwn(VENDOR_PRICES, quantity) || photos.length !== quantity) return json({ error: "Enter your name and upload exactly one photo per magnet." }, 400);
      total = VENDOR_PRICES[quantity];
    }
    if (photos.reduce((sum,p)=>sum+(typeof p==="string"?0:p.size||0),0) > VENDOR_MAX_REQUEST_BYTES-1e6) return json({error:"Photos exceed the order upload limit."},413);
    const validated = [];
    for (const photo of photos) {
      if (typeof photo === "string" || !photo.size || photo.size > VENDOR_MAX_PHOTO_BYTES) {
        return json({ error: "Each photo must be between 1 byte and 15 MB." }, 400);
      }
      const bytes = await photo.arrayBuffer();
      const type = vendorFileType(bytes, photo.name);
      if (!type) return json({ error: "Only JPG, PNG, or HEIC photos are supported." }, 400);
      validated.push({ bytes, type });
    }
    const orderId = "VM-" + crypto.randomUUID().slice(0, 8).toUpperCase();
    const photoKeys = [];
    const candidateKeys = validated.map((file, i) => {
      const ext = file.type === "image/png" ? "png" : file.type === "image/heic" ? "heic" : "jpg";
      return `vendor/${orderId}/${i + 1}.${ext}`;
    });
    uploaded.push(...candidateKeys);
    const results = await Promise.allSettled(validated.map(async (file, i) => {
      await env.VENDOR_PHOTOS.put(candidateKeys[i], file.bytes, { httpMetadata: { contentType: file.type } });
    }));
    const failed = results.find((result) => result.status === "rejected");
    if (failed) throw failed.reason;
    photoKeys.push(...candidateKeys);
    await env.DB.prepare(`INSERT INTO vendor_orders
      (id, created_at, customer_name, contact, notes, quantity, total, status, photo_keys_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'AWAITING_PAYMENT', ?)`).bind(
      orderId,
      (/* @__PURE__ */ new Date()).toISOString(),
      name,
      contact,
      notes,
      quantity,
      total,
      JSON.stringify(productType==="keychain" ? {keys:photoKeys,productType,keychains} : photoKeys)
    ).run();
    saved = true;
    return json({ orderId, quantity, total, productType, status: "AWAITING_PAYMENT" }, 201);
  } catch (err) {
    console.error("Vendor order error:", err);
    return json({ error: "Unable to save order. Please ask for help at the booth." }, 500);
  } finally {
    if (!saved) {
      for (const key of uploaded) {
        try {
          await env.VENDOR_PHOTOS.delete(key);
        } catch (e) {
          console.error("Orphan cleanup failed", e);
        }
      }
    }
  }
}
__name(submitVendorOrder, "submitVendorOrder");
async function listVendorOrders(request, env) {
  const auth = adminError(request, env);
  if (auth) return auth;
  if (!env.DB) return json({ error: "Database unavailable." }, 503);
  try {
    const rows = await env.DB.prepare(`SELECT id,created_at,customer_name,contact,notes,quantity,total,status,paid_at,ready_at,picked_up_at,photo_keys_json
      FROM vendor_orders WHERE archived_at IS NULL ORDER BY created_at DESC LIMIT 200`).all();
    return json((rows.results || []).map((r) => ({
      id: r.id,
      createdAt: r.created_at,
      name: r.customer_name,
      contact: r.contact,
      notes: r.notes,
      quantity: r.quantity,
      total: r.total,
      status: r.status,
      paidAt: r.paid_at,
      readyAt: r.ready_at,
      pickedUpAt: r.picked_up_at,
      ...vendorRecordFields(r.photo_keys_json)
    })));
  } catch (e) {
    console.error(e);
    return json({ error: "Unable to load vendor orders." }, 500);
  }
}
__name(listVendorOrders, "listVendorOrders");
async function getVendorPhoto(request, env, id, index) {
  const auth = adminError(request, env);
  if (auth) return auth;
  if (!env.DB || !env.VENDOR_PHOTOS) return json({ error: "Storage unavailable." }, 503);
  if (!/^VM-[0-9A-F]{8}$/.test(id) || !Number.isSafeInteger(index)) return json({ error: "Invalid photo." }, 400);
  const row = await env.DB.prepare("SELECT photo_keys_json FROM vendor_orders WHERE id=?").bind(id).first();
  if (!row) return json({ error: "Order not found." }, 404);
  const keys = vendorPhotoRecord(row.photo_keys_json).keys;
  if (index < 1 || index > keys.length) return json({ error: "Photo not found." }, 404);
  const object = await env.VENDOR_PHOTOS.get(keys[index - 1]);
  if (!object) return json({ error: "Photo missing from storage." }, 404);
  return new Response(object.body, {
    headers: {
      "Content-Type": object.httpMetadata?.contentType || "application/octet-stream",
      "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename="${id}-photo-${index}.${keys[index - 1].split(".").pop()}"`,
      "X-Content-Type-Options": "nosniff"
    }
  });
}
__name(getVendorPhoto, "getVendorPhoto");
async function setVendorStatus(request, env, id) {
  const auth = adminError(request, env);
  if (auth) return auth;
  if (!vendorOriginOK(request)) return json({ error: "Invalid origin." }, 403);
  if (!/^VM-[0-9A-F]{8}$/.test(id)) return json({ error: "Invalid order ID." }, 400);
  const { status } = await request.json();
  const transitions = {
    AWAITING_PAYMENT: ["PAID"],
    PAID: ["IN_PROGRESS"],
    IN_PROGRESS: ["READY"],
    READY: ["PICKED_UP"]
  };
  if (!["PAID", "IN_PROGRESS", "READY", "PICKED_UP"].includes(status)) return json({ error: "Invalid status." }, 400);
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const row = await env.DB.prepare("SELECT status FROM vendor_orders WHERE id=?").bind(id).first();
  if (!row) return json({ error: "Order not found." }, 404);
  if (!transitions[row.status]?.includes(status)) return json({ error: "Invalid status transition." }, 409);
  const result = await env.DB.prepare(`UPDATE vendor_orders SET status=?,
    paid_at=CASE WHEN ?='PAID' THEN ? ELSE paid_at END,
    ready_at=CASE WHEN ?='READY' THEN ? ELSE ready_at END,
    picked_up_at=CASE WHEN ?='PICKED_UP' THEN ? ELSE picked_up_at END
    WHERE id=? AND status=?`).bind(status, status, now, status, now, status, now, id, row.status).run();
  if (result.meta?.changes !== 1) return json({ error: "Order changed; refresh and retry." }, 409);
  return json({ success: true, status });
}
__name(setVendorStatus, "setVendorStatus");
async function archiveVendorOrders(request, env) {
  const auth = adminError(request, env);
  if (auth) return auth;
  if (!vendorOriginOK(request)) return json({ error: "Invalid origin." }, 403);
  try {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const result = await env.DB.prepare(`UPDATE vendor_orders SET archived_at = ?
      WHERE status = 'PICKED_UP' AND archived_at IS NULL`).bind(now).run();
    return json({ success: true, archived: Number(result.meta?.changes || 0) });
  } catch (e) {
    console.error("Vendor archive failed", e);
    return json({ error: "Could not archive orders." }, 500);
  }
}
__name(archiveVendorOrders, "archiveVendorOrders");
async function listArchivedVendorOrders(request, env) {
  const auth = adminError(request, env);
  if (auth) return auth;
  try {
    const result = await env.DB.prepare(`SELECT id,created_at,archived_at,customer_name,contact,notes,
      quantity,total,status,paid_at,ready_at,picked_up_at,photo_keys_json
      FROM vendor_orders WHERE archived_at IS NOT NULL ORDER BY archived_at DESC LIMIT 1000`).all();
    return json((result.results || []).map((r) => ({
      id: r.id,
      createdAt: r.created_at,
      archivedAt: r.archived_at,
      name: r.customer_name,
      contact: r.contact,
      notes: r.notes,
      quantity: r.quantity,
      total: r.total,
      status: r.status,
      paidAt: r.paid_at,
      readyAt: r.ready_at,
      pickedUpAt: r.picked_up_at,
      ...vendorRecordFields(r.photo_keys_json)
    })));
  } catch (e) {
    console.error("Vendor history failed", e);
    return json({ error: "Could not load history." }, 500);
  }
}
__name(listArchivedVendorOrders, "listArchivedVendorOrders");
async function deleteArchivedVendorOrder(request, env, id) {
  const auth = adminError(request, env);
  if (auth) return auth;
  if (!vendorOriginOK(request)) return json({ error: "Invalid origin." }, 403);
  if (!/^VM-[0-9A-F]{8}$/.test(id)) return json({ error: "Invalid order ID." }, 400);
  try {
    const row = await env.DB.prepare(`SELECT photo_keys_json FROM vendor_orders
      WHERE id=? AND archived_at IS NOT NULL AND status='PICKED_UP'`).bind(id).first();
    if (!row) return json({ error: "Only archived, picked-up orders can be deleted." }, 409);
    const keys = vendorPhotoRecord(row.photo_keys_json).keys;
    for (const key of keys) await env.VENDOR_PHOTOS.delete(key);
    const deleted = await env.DB.prepare(`DELETE FROM vendor_orders WHERE id=? AND archived_at IS NOT NULL
      AND status='PICKED_UP'`).bind(id).run();
    if (deleted.meta?.changes !== 1) return json({ error: "Order changed. Refresh and retry." }, 409);
    return json({ success: true });
  } catch (e) {
    console.error("Vendor delete failed", e);
    return json({ error: "Could not delete order. Please retry." }, 500);
  }
}
__name(deleteArchivedVendorOrder, "deleteArchivedVendorOrder");
async function cleanupOldVendorPhotos(env) {
  if (!env.DB || !env.VENDOR_PHOTOS) return;
  const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1e3).toISOString();
  const result = await env.DB.prepare(`SELECT id,photo_keys_json FROM vendor_orders
    WHERE status='PICKED_UP' AND created_at < ? AND (CASE WHEN json_type(photo_keys_json)='array' THEN json_array_length(photo_keys_json) ELSE json_array_length(photo_keys_json,'$.keys') END) > 0
    ORDER BY created_at ASC LIMIT 100`).bind(cutoff).all();
  for (const row of result.results || []) {
    try {
      const keys = vendorPhotoRecord(row.photo_keys_json).keys;
      for (const key of keys) await env.VENDOR_PHOTOS.delete(key);
      const record = vendorPhotoRecord(row.photo_keys_json);
      const empty = record.productType === "keychain" ? JSON.stringify({...record,keys:[]}) : "[]";
      await env.DB.prepare(`UPDATE vendor_orders SET photo_keys_json=?
        WHERE id=? AND status='PICKED_UP' AND photo_keys_json=?`).bind(empty,row.id,row.photo_keys_json).run();
    } catch (e) {
      console.error("Vendor photo cleanup failed", row.id, e);
    }
  }
}
__name(cleanupOldVendorPhotos, "cleanupOldVendorPhotos");
async function manualOrderAction(request, env, id, action) {
  const auth = adminError(request, env);
  if (auth) return auth;
  const body = await request.json().catch(() => ({}));
  const method = String(body.paymentMethod || "");
  const reference = String(body.reference || "").trim().slice(0, 200);
  if (!reference || action === "manual-paid" && !["Cash App", "Venmo", "Cash", "Other"].includes(method)) return json({ error: "Payment method and reference are required." }, 400);
  const order = await env.DB.prepare("SELECT * FROM orders WHERE id = ?").bind(id).first();
  if (!order || order.status !== "PENDING" || !order.paypal_order_id) return json({ error: "Only pending orders can be closed." }, 409);
  if (action === "manual-paid" && Number(body.amount) !== Number(order.total)) return json({ error: "Received amount must match the order total." }, 400);
  const lock = await env.DB.prepare("INSERT OR IGNORE INTO order_payment_locks (paypal_order_id, kind) VALUES (?, 'review')").bind(order.paypal_order_id).run();
  if (lock.meta?.changes !== 1) return json({ error: "Order already locked or closed." }, 409);
  try {
    const token = await getPayPalAccessToken(env);
    const response = await fetch(`${getPayPalBaseUrl(env)}/v2/checkout/orders/${encodeURIComponent(order.paypal_order_id)}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!response.ok) return json({ error: "Cannot verify PayPal. No changes made." }, 502);
    const pp = await response.json();
    if (!["CREATED", "APPROVED", "PAYER_ACTION_REQUIRED", "VOIDED"].includes(pp.status) || (pp.purchase_units || []).some((u) => (u.payments?.captures || []).length || (u.payments?.authorizations || []).length)) return json({ error: "PayPal has payment evidence or an uncertain status. Review before closing." }, 409);
    const fresh = await env.DB.prepare("SELECT status, paid_at, paypal_capture_json FROM orders WHERE id = ?").bind(id).first();
    if (!fresh || fresh.status !== "PENDING" || fresh.paid_at || fresh.paypal_capture_json) return json({ error: "Order has changed or contains payment evidence." }, 409);
    if (action === "duplicate") {
      const keeper = await env.DB.prepare("SELECT id FROM orders WHERE paypal_order_id = ? AND id != ? AND status = 'PAID'").bind(reference, id).first();
      if (!keeper) return json({ error: "Enter the PayPal order number of the paid order you are keeping." }, 400);
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const statements = [env.DB.prepare("UPDATE order_payment_locks SET kind=?, payment_method=?, reference=?, recorded_at=? WHERE paypal_order_id=? AND kind='review'").bind(action, method, reference, now, order.paypal_order_id)];
    if (action === "manual-paid") statements.push(env.DB.prepare("UPDATE orders SET status='PAID', paid_at=? WHERE id=? AND status='PENDING'").bind(now, id));
    await env.DB.batch(statements);
    if (action === "manual-paid" && order.discount_code === "BLACKFRIDAY") await awardBlackFriday(env, order.paypal_order_id);
    return json({ success: true });
  } catch (error) {
    console.error("Manual order update failed", error);
    return json({ error: "Update could not be confirmed. Refresh before retrying." }, 500);
  } finally {
    await env.DB.prepare("DELETE FROM order_payment_locks WHERE paypal_order_id=? AND kind='review'").bind(order.paypal_order_id).run();
  }
}
__name(manualOrderAction, "manualOrderAction");
// Customer reviews: only published records leave the public API.
const REVIEW_REASONS = ["spam", "duplicate", "private-information", "abusive-content", "unrelated", "permission-withdrawn"];
async function publicReviews(request, env) {
  try {
    if (!env.DB) return json({error:"Reviews are temporarily unavailable."},503);
    const url = new URL(request.url);
    const limit = Math.min(24, Math.max(1, Number.parseInt(url.searchParams.get("limit") || "12",10) || 12));
    const offset = Math.max(0, Math.min(10000, Number.parseInt(url.searchParams.get("offset") || "0",10) || 0));
    const {results=[]} = await env.DB.prepare(
      "SELECT id,first_name AS firstName,rating,body,source,created_at AS createdAt FROM customer_reviews WHERE status='published' ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?"
    ).bind(limit+1,offset).all();
    return json({reviews:results.slice(0,limit),hasMore:results.length>limit});
  } catch (error) {
    console.error("Reviews list error", error);
    return json({error:"Reviews are temporarily unavailable."},503);
  }
}
async function reviewRateKey(request, env) {
  const secret = new TextEncoder().encode(String(env.ADMIN_PASSWORD));
  const key = await crypto.subtle.importKey("raw",secret,{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const date = new Date().toISOString().slice(0,10);
  const bytes = new TextEncoder().encode("tmmc-review-rate-v1:"+date+":"+(request.headers.get("CF-Connecting-IP") || "unknown"));
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC",key,bytes));
  return Array.from(sig,n=>n.toString(16).padStart(2,"0")).join("");
}
async function submitReview(request, env) {
  if (!isSameSiteRequest(request)) return json({error:"Invalid origin."},403);
  if (!env.DB || !env.ADMIN_PASSWORD) return json({error:"Reviews are temporarily unavailable."},503);
  if (!String(request.headers.get("Content-Type") || "").toLowerCase().startsWith("application/json")) return json({error:"Invalid submission."},415);
  if (Number(request.headers.get("Content-Length") || 0)>12000) return json({error:"Review is too long."},413);
  try {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).byteLength>12000) return json({error:"Review is too long."},413);
    let data;
    try {data=JSON.parse(raw)} catch{return json({error:"Invalid submission."},400)}
    if (!data || typeof data !== "object" || Array.isArray(data)) return json({error:"Invalid submission."},400);
    if (String(data.website || "").trim()) return json({error:"Unable to submit this review."},400);
    const firstName = String(data.firstName || "").trim();
    const body = String(data.body || "").trim();
    const orderReference = String(data.orderReference || "").trim();
    const rating = Number(data.rating);
    if (!/^[\p{L}\p{M}][\p{L}\p{M}'’ .-]{0,39}$/u.test(firstName)) return json({error:"Please enter your first name only."},400);
    if (!Number.isInteger(rating) || rating<1 || rating>5) return json({error:"Choose a rating from 1 to 5 stars."},400);
    if (body.length<5 || body.length>1500) return json({error:"Write between 5 and 1,500 characters."},400);
    if (orderReference.length>80 || (orderReference && !/^[A-Za-z0-9_-]+$/.test(orderReference))) return json({error:"Enter a valid order number or leave it blank."},400);
    if (data.consent!==true) return json({error:"Please agree to display your first name and review."},400);
    const rateKey=await reviewRateKey(request,env);
    const id=crypto.randomUUID();
    const now=new Date().toISOString();
    const result=await env.DB.prepare(
      "INSERT INTO customer_reviews (id,first_name,rating,body,source,order_reference,status,created_at,rate_key) SELECT ?,?,?,?,?,?,'pending',?,? WHERE (SELECT COUNT(*) FROM customer_reviews WHERE rate_key=?) < 5 AND NOT EXISTS (SELECT 1 FROM customer_reviews WHERE rate_key=? AND first_name=? AND rating=? AND body=?)"
    ).bind(id,firstName,rating,body,"website",orderReference || null,now,rateKey,rateKey,rateKey,firstName,rating,body).run();
    if (result.meta?.changes!==1) return json({error:"This review may have already been submitted, or the daily submission limit has been reached."},429);
    // Rate keys are daily, non-public HMAC values, never raw IP addresses.
    // They are only needed briefly; cleanup failures don't invalidate a saved review.
    try {await env.DB.prepare("UPDATE customer_reviews SET rate_key=NULL WHERE rate_key IS NOT NULL AND created_at < ?").bind(new Date(Date.now()-3*86400000).toISOString()).run();} catch(error){console.error("Review rate-key cleanup error",error);}
    return json({ok:true,message:"Thank you! Your review has been submitted for moderation."},201);
  } catch (error) {
    console.error("Review submission error",error);
    return json({error:"Unable to submit your review right now. Please try again later."},503);
  }
}
async function adminReviews(request,env) {
  const auth=adminError(request,env);
  if(auth)return auth;
  if(!isSameSiteRequest(request))return json({error:"Invalid origin."},403);
  try {
    const url=new URL(request.url);
    const status=url.searchParams.get("status") || "pending";
    if(!["pending","published","hidden"].includes(status))return json({error:"Invalid status."},400);
    const offset=Math.max(0,Math.min(10000,Number.parseInt(url.searchParams.get("offset") || "0",10)||0));
    const {results=[]}=await env.DB.prepare(
      "SELECT id,first_name AS firstName,rating,body,source,order_reference AS orderReference,status,created_at AS createdAt,moderated_at AS moderatedAt,moderation_reason AS moderationReason FROM customer_reviews WHERE status=? ORDER BY created_at DESC,id DESC LIMIT 51 OFFSET ?"
    ).bind(status,offset).all();
    return json({reviews:results.slice(0,50),hasMore:results.length>50});
  }catch(error){console.error("Admin reviews error",error);return json({error:"Unable to load reviews."},503);}
}
async function moderateReview(request,env,id) {
  const auth=adminError(request,env);
  if(auth)return auth;
  if(!isSameSiteRequest(request))return json({error:"Invalid origin."},403);
  if(!/^[A-Za-z0-9_-]{1,80}$/.test(id))return json({error:"Invalid review."},400);
  try {
    const input=await request.json();
    const status=String(input?.status || "");
    if(!["published","hidden","pending"].includes(status))return json({error:"Invalid status."},400);
    const row=await env.DB.prepare("SELECT source,status,moderated_at FROM customer_reviews WHERE id=?").bind(id).first();
    if(!row)return json({error:"Review not found."},404);
    if(status==="published" && row.source==="facebook" && input.permissionConfirmed!==true)return json({error:"Confirm permission to republish this Facebook recommendation."},400);
    const reason=status==="hidden"?String(input.reason || ""):null;
    if(status==="hidden" && !REVIEW_REASONS.includes(reason))return json({error:"Choose a moderation reason. Ratings or criticism are not valid reasons to hide a review."},400);
    await env.DB.prepare("UPDATE customer_reviews SET status=?,moderated_at=?,moderation_reason=? WHERE id=?")
      .bind(status,new Date().toISOString(),reason,id).run();
    return json({ok:true});
  }catch(error){console.error("Review moderation error",error);return json({error:"Unable to update the review."},503);}
}

export {
  worker_default as default
};
//# sourceMappingURL=worker.js.map
