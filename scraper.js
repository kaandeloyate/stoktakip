const axios = require('axios');
const cheerio = require('cheerio');

// ─── Site Konfigürasyonları ─────────────────────────────────────────────────
const SITE_CONFIGS = {
  'trendyol.com': {
    isim: '.pr-new-br, .product-name h1, [data-testid="product-name"]',
    fiyat: '.prc-dsc, .product-price-container .prc-dsc, [data-testid="price-current-price"]',
    stok: {
      selector: '.add-to-basket-btn-area button, [data-testid="add-to-cart-button"]',
      stokluText: ['sepete ekle', 'satın al', 'add to cart'],
      stoksuzText: ['tükendi', 'stok yok', 'out of stock', 'satışa kapalı'],
    },
  },
  'hepsiburada.com': {
    isim: 'h1.product-name, h1[itemprop="name"], .product-name',
    fiyat: '[data-test-id="price-current-price"] .price-value, .product-price .price-value, [class*="currentPrice"]',
    stok: {
      selector: '[data-test-id="add-to-cart"], .add-to-cart',
      stokluText: ['sepete ekle', 'satın al'],
      stoksuzText: ['tükendi', 'stok yok', 'bildir'],
    },
  },
  'n11.com': {
    isim: '.proName h1, h1.product-name',
    fiyat: '.newPrice ins, .priceDetail .price',
    stok: {
      selector: '#addToCart, .add-to-basket',
      stokluText: ['sepete ekle', 'satın al'],
      stoksuzText: ['tükendi', 'stok yok'],
    },
  },
  'amazon.com.tr': {
    isim: '#productTitle',
    fiyat: '.a-price-whole, .a-offscreen',
    stok: {
      selector: '#add-to-cart-button, #buy-now-button',
      stokluText: ['sepete ekle', 'add to cart', 'şimdi satın al'],
      stoksuzText: ['currently unavailable', 'stokta yok', 'satın alınamıyor'],
    },
  },
  'amazon.com': {
    isim: '#productTitle',
    fiyat: '.a-price-whole, .a-offscreen',
    stok: {
      selector: '#add-to-cart-button, #buy-now-button',
      stokluText: ['add to cart', 'buy now'],
      stoksuzText: ['currently unavailable', 'out of stock'],
    },
  },
  'ciceksepeti.com': {
    isim: '.product-name h1',
    fiyat: '.product-price .price',
    stok: {
      selector: '.add-to-cart-button',
      stokluText: ['sepete ekle', 'satın al'],
      stoksuzText: ['tükendi', 'stok yok'],
    },
  },
};

// ─── Genel Fallback Seçiciler ────────────────────────────────────────────────
const GENEL_SELECTORS = {
  isim: [
    'h1[itemprop="name"]', 'h1.product-title', 'h1.product-name', 
    '.product-title h1', 'h1', 'title',
  ],
  fiyat: [
    '[itemprop="price"]', '.product-price', '.price', '.current-price',
    '[class*="price"]', '[data-price]',
  ],
  stok: [
    '[itemprop="availability"]', '.stock-status', '.availability',
    '[class*="stock"]', '[class*="availability"]',
  ],
};

// ─── HTTP İsteği ─────────────────────────────────────────────────────────────
async function sayfaGetir(url) {
  const headers = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'Accept-Language': 'tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7',
    'Accept-Encoding': 'gzip, deflate, br',
    'Connection': 'keep-alive',
    'Cache-Control': 'no-cache',
  };

  const response = await axios.get(url, {
    headers,
    timeout: 15000,
    maxRedirects: 5,
  });

  return response.data;
}

// ─── Domain Algılama ──────────────────────────────────────────────────────────
function domainAl(url) {
  try {
    const parsed = new URL(url);
    const parts = parsed.hostname.replace('www.', '').split('.');
    if (parts.length >= 2) {
      return parts.slice(-2).join('.');
    }
    return parsed.hostname;
  } catch {
    return '';
  }
}

// ─── Fiyat Temizleme ──────────────────────────────────────────────────────────
function fiyatTemizle(text) {
  if (!text) return null;
  // Sayı ve para birimi karakterlerini çıkar
  const temiz = text.replace(/\s+/g, ' ').trim();
  // Fiyat pattern: rakam, nokta/virgül, TL/₺ vb.
  const match = temiz.match(/[\d.,]+\s*(?:TL|₺|\$|€|£)?|(?:TL|₺|\$|€|£)\s*[\d.,]+/i);
  return match ? match[0].trim() : temiz.slice(0, 30);
}

// ─── Stok Belirleme ───────────────────────────────────────────────────────────
function stokBelirle($, stokConfig) {
  // 1. itemprop="availability" kontrolü
  const availability = $('[itemprop="availability"]').attr('content') || $('[itemprop="availability"]').text();
  if (availability) {
    const av = availability.toLowerCase();
    if (av.includes('instock') || av.includes('in_stock') || av.includes('stokta')) return true;
    if (av.includes('outofstock') || av.includes('out_of_stock')) return false;
  }

  if (!stokConfig) {
    // Genel kontrol
    const bodyText = $('body').text().toLowerCase();
    if (bodyText.includes('tükendi') || bodyText.includes('stok yok') || bodyText.includes('out of stock')) return false;
    if (bodyText.includes('sepete ekle') || bodyText.includes('add to cart')) return true;
    return undefined;
  }

  const el = $(stokConfig.selector);
  if (el.length === 0) {
    // Buton bulunamadı → muhtemelen stok yok
    return false;
  }

  const elText = el.text().toLowerCase().trim();
  const elDisabled = el.is(':disabled') || el.attr('disabled') !== undefined || el.hasClass('disabled');

  if (elDisabled) return false;

  for (const t of (stokConfig.stoksuzText || [])) {
    if (elText.includes(t.toLowerCase())) return false;
  }
  for (const t of (stokConfig.stokluText || [])) {
    if (elText.includes(t.toLowerCase())) return true;
  }

  // Buton var ve disabled değil → stokta
  return true;
}

// ─── Ana Scraping Fonksiyonu ──────────────────────────────────────────────────
async function urunBilgisiAl(url, oncekiSelectors = {}) {
  const html = await sayfaGetir(url);
  const $ = cheerio.load(html);
  const domain = domainAl(url);
  const config = SITE_CONFIGS[domain] || null;

  let isim = null;
  let fiyat = null;
  let stok = undefined;

  // ── İsim ──
  if (config?.isim) {
    isim = $(config.isim).first().text().trim();
  }
  if (!isim) {
    for (const sel of GENEL_SELECTORS.isim) {
      const text = $(sel).first().text().trim();
      if (text && text.length > 2) { isim = text; break; }
    }
  }
  // <title> fallback
  if (!isim || isim.length < 3) {
    isim = $('title').text().trim().split(/[|\-–]/)[0].trim();
  }

  // ── Fiyat ──
  if (config?.fiyat) {
    fiyat = fiyatTemizle($(config.fiyat).first().text());
  }
  if (!fiyat) {
    for (const sel of GENEL_SELECTORS.fiyat) {
      const el = $(sel).first();
      const text = el.text().trim() || el.attr('content') || '';
      if (text) { fiyat = fiyatTemizle(text); break; }
    }
  }

  // ── Stok ──
  stok = stokBelirle($, config?.stok || null);

  return {
    isim: isim ? isim.slice(0, 100) : null,
    fiyat: fiyat || null,
    stok,
    domain,
  };
}

module.exports = { urunBilgisiAl };
