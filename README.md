# 🤖 Discord Stok & Fiyat Takip Botu

UptimeRobot ile 7/24 ayakta kalacak, ürün stok ve fiyat değişikliklerini Discord'a bildiren bot.

---

## ✨ Özellikler

- 📦 **Stok Takibi** — Ürün stoka girince / tükenince anında bildirim
- 💰 **Fiyat Takibi** — Fiyat düşünce veya artınca bildirim
- 🌐 **Çoklu Site Desteği** — Trendyol, Hepsiburada, N11, Amazon TR ve diğer e-ticaret siteleri
- ⏱ **Otomatik Kontrol** — Ayarladığınız dakika aralığında sürekli kontrol
- 🟢 **UptimeRobot Desteği** — Dahili web sunucu ile bot her zaman çevrimiçi
- 💾 **Kalıcı Veri** — Bot yeniden başlasa bile ürünler kaybolmaz

---

## 🚀 Kurulum

### 1. Gereksinimler
- Node.js 18+
- Discord Bot Token
- Railway / Render / Heroku hesabı (ücretsiz hosting için)

### 2. Discord Bot Oluşturma

1. [Discord Developer Portal](https://discord.com/developers/applications)'a gidin
2. **New Application** → isim verin
3. **Bot** sekmesi → **Add Bot**
4. **Token** kopyalayın (gizli tutun!)
5. **Privileged Gateway Intents** altında şunları açın:
   - ✅ `Server Members Intent`
   - ✅ `Message Content Intent`
6. **OAuth2 → URL Generator**:
   - Scopes: `bot`
   - Bot Permissions: `Send Messages`, `Read Messages/View Channels`, `Embed Links`
7. Oluşan linki tarayıcıda açıp botu sunucunuza ekleyin

### 3. Dosyaları Hazırlama

```bash
git clone <repo-url>
cd discord-bot
npm install
cp .env.example .env
```

`.env` dosyasını düzenleyin:
```env
DISCORD_TOKEN=buraya_token_yapıştırın
CHECK_INTERVAL_MINUTES=5
PORT=3000
```

### 4. Local Test

```bash
npm start
```

---

## ☁️ Ücretsiz Hosting — Railway

1. [railway.app](https://railway.app) hesabı açın (GitHub ile)
2. **New Project → Deploy from GitHub repo**
3. Repo'nuzu seçin
4. **Variables** sekmesine gidin → `.env` içindeki değişkenleri ekleyin:
   - `DISCORD_TOKEN` = bot tokenınız
   - `CHECK_INTERVAL_MINUTES` = `5`
5. Deploy otomatik başlar

---

## 🟢 UptimeRobot Kurulumu

Bot hosting'e alındıktan sonra Railway size bir URL verir (örn: `https://your-app.up.railway.app`).

1. [UptimeRobot](https://uptimerobot.com) hesabı açın (ücretsiz)
2. **Add New Monitor**:
   - Monitor Type: **HTTP(s)**
   - Friendly Name: `Discord Stok Botu`
   - URL: `https://your-app.up.railway.app`
   - Monitoring Interval: **5 minutes**
3. **Create Monitor**

Bot artık 7/24 çevrimiçi kalacak! ✅

---

## 💬 Bot Komutları

| Komut | Açıklama |
|-------|----------|
| `!ekle <url>` | Ürünü takip listesine ekler |
| `!sil <id>` | Ürünü takip listesinden çıkarır |
| `!liste` | Tüm takip edilen ürünleri gösterir |
| `!kontrol` | Tüm ürünleri hemen kontrol eder |
| `!yardim` | Yardım mesajını gösterir |

### Örnek Kullanım

```
!ekle https://www.trendyol.com/apple/iphone-15-p-635...
!ekle https://www.hepsiburada.com/samsung-galaxy-s24...
!liste
!sil 1703432819234
!kontrol
```

---

## 🌐 Desteklenen Siteler

| Site | Stok | Fiyat | İsim |
|------|------|-------|------|
| Trendyol | ✅ | ✅ | ✅ |
| Hepsiburada | ✅ | ✅ | ✅ |
| N11 | ✅ | ✅ | ✅ |
| Amazon TR | ✅ | ✅ | ✅ |
| Amazon.com | ✅ | ✅ | ✅ |
| Çiçek Sepeti | ✅ | ✅ | ✅ |
| Diğer siteler | ⚠️ Genel | ⚠️ Genel | ⚠️ Genel |

> Desteklenmeyen siteler için genel scraping kullanılır, bazı bilgiler eksik gelebilir.

---

## 📬 Bildirim Örnekleri

**Stoka Girdi:**
```
🟢 STOKA GİRDİ!
Apple iPhone 15 Pro
🔗 Ürüne Git | 📦 Önceki: Stok Yok → Yeni: Stokta | 💰 89.999 TL
```

**Fiyat Düştü:**
```
📉 FİYAT DÜŞTÜ!
Samsung Galaxy S24
💸 Eski: 35.999 TL → 💰 Yeni: 29.999 TL
```

---

## ⚙️ Yapılandırma

`.env` dosyasındaki ayarlar:

| Değişken | Varsayılan | Açıklama |
|----------|-----------|----------|
| `DISCORD_TOKEN` | — | Discord bot tokeni (zorunlu) |
| `CHECK_INTERVAL_MINUTES` | `5` | Kontrol sıklığı (dakika) |
| `PORT` | `3000` | Web sunucu portu |

---

## 🛠 Sorun Giderme

**Bot mesaj almıyor?**
- `Message Content Intent` açık mı? (Developer Portal → Bot)
- Bota `Send Messages` izni var mı?

**Stok/fiyat bilgisi gelmiyor?**
- Site JavaScript ile yükleniyor olabilir (SPA)
- `!kontrol` komutunu deneyin, hata mesajı göreceksiniz

**UptimeRobot "down" gösteriyor?**
- Railway URL'si doğru mu?
- Bot deploy edildi mi? Railway loglarını kontrol edin

---

## 📁 Dosya Yapısı

```
discord-bot/
├── index.js       # Ana bot dosyası (Discord + web sunucu + kontrol)
├── scraper.js     # Web scraping motoru
├── package.json   # Bağımlılıklar
├── .env           # Gizli ayarlar (git'e ekleme!)
├── .env.example   # Örnek ayar dosyası
├── .gitignore
└── data.json      # Takip edilen ürünler (otomatik oluşur)
```
