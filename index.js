require('dotenv').config();
const { Client, GatewayIntentBits, EmbedBuilder } = require('discord.js');
const express = require('express');
const cron = require('node-cron');
const fs = require('fs');
const scraper = require('./scraper');

// ─── Ayarlar ───────────────────────────────────────────────────────────────
const DATA_FILE = './data.json';
const CHECK_INTERVAL = process.env.CHECK_INTERVAL_MINUTES || 5; // dakika

// ─── Veri Yönetimi ─────────────────────────────────────────────────────────
function loadData() {
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify({ products: [] }, null, 2));
  }
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
}

function saveData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

// ─── Discord Client ─────────────────────────────────────────────────────────
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

// ─── UptimeRobot için Web Sunucu ────────────────────────────────────────────
const app = express();
const PORT = process.env.PORT || 3000;

app.get('/', (req, res) => {
  const data = loadData();
  res.json({
    status: 'online',
    bot: client.user?.tag || 'Bağlanıyor...',
    takipEdilenUrun: data.products.length,
    sonKontrol: new Date().toLocaleString('tr-TR'),
  });
});

app.listen(PORT, () => {
  console.log(`✅ Web sunucu ${PORT} portunda çalışıyor (UptimeRobot için hazır)`);
});

// ─── Embed Oluşturucular ────────────────────────────────────────────────────
function buildStokEmbed(product, eskiStok, yeniStok) {
  const stokGeldi = yeniStok === true;
  return new EmbedBuilder()
    .setColor(stokGeldi ? 0x00ff88 : 0xff4444)
    .setTitle(stokGeldi ? '🟢 STOKA GİRDİ!' : '🔴 STOK TÜKENDİ!')
    .setDescription(`**${product.isim}**`)
    .addFields(
      { name: '🔗 Link', value: `[Ürüne Git](${product.url})`, inline: true },
      { name: '📦 Önceki Durum', value: eskiStok ? '✅ Stokta' : '❌ Stok Yok', inline: true },
      { name: '📦 Yeni Durum', value: yeniStok ? '✅ Stokta' : '❌ Stok Yok', inline: true },
      { name: '💰 Fiyat', value: product.sonfiyat || 'Bilinmiyor', inline: true },
    )
    .setTimestamp()
    .setFooter({ text: '🤖 Stok Takip Botu' });
}

function buildFiyatEmbed(product, eskiFiyat, yeniFiyat) {
  const dusus = parseFloat(yeniFiyat) < parseFloat(eskiFiyat);
  return new EmbedBuilder()
    .setColor(dusus ? 0x00ff88 : 0xff9900)
    .setTitle(dusus ? '📉 FİYAT DÜŞTÜ!' : '📈 FİYAT ARTTI!')
    .setDescription(`**${product.isim}**`)
    .addFields(
      { name: '🔗 Link', value: `[Ürüne Git](${product.url})`, inline: true },
      { name: '💸 Eski Fiyat', value: eskiFiyat || 'Bilinmiyor', inline: true },
      { name: '💰 Yeni Fiyat', value: yeniFiyat || 'Bilinmiyor', inline: true },
    )
    .setTimestamp()
    .setFooter({ text: '🤖 Stok Takip Botu' });
}

function buildListeEmbed(products) {
  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle('📋 Takip Edilen Ürünler')
    .setTimestamp()
    .setFooter({ text: '🤖 Stok Takip Botu' });

  if (products.length === 0) {
    embed.setDescription('Henüz takip edilen ürün yok.\n`!ekle <url>` komutu ile ekleyebilirsiniz.');
    return embed;
  }

  products.forEach((p, i) => {
    embed.addFields({
      name: `${i + 1}. ${p.isim || 'İsimsiz Ürün'}`,
      value: [
        `🔗 [Linke Git](${p.url})`,
        `📦 Stok: ${p.stok === true ? '✅ Var' : p.stok === false ? '❌ Yok' : '❓ Bilinmiyor'}`,
        `💰 Fiyat: ${p.sonfiyat || '❓ Bilinmiyor'}`,
        `🆔 ID: \`${p.id}\``,
      ].join('\n'),
      inline: false,
    });
  });

  return embed;
}

// ─── Ürün Kontrol Fonksiyonu ────────────────────────────────────────────────
async function urunKontrol(product, channel) {
  try {
    const bilgi = await scraper.urunBilgisiAl(product.url, product.selectors);

    let degisiklikVar = false;

    // Stok değişimi kontrolü
    if (product.stok !== undefined && bilgi.stok !== undefined && product.stok !== bilgi.stok) {
      console.log(`📦 Stok değişti: ${product.isim} → ${bilgi.stok ? 'Stokta' : 'Tükendi'}`);
      const embed = buildStokEmbed(product, product.stok, bilgi.stok);
      await channel.send({ embeds: [embed] });
      degisiklikVar = true;
    }

    // Fiyat değişimi kontrolü
    if (product.sonfiyat && bilgi.fiyat && product.sonfiyat !== bilgi.fiyat) {
      console.log(`💰 Fiyat değişti: ${product.isim} → ${bilgi.fiyat}`);
      const embed = buildFiyatEmbed(product, product.sonfiyat, bilgi.fiyat);
      await channel.send({ embeds: [embed] });
      degisiklikVar = true;
    }

    // Güncelle
    product.stok = bilgi.stok ?? product.stok;
    product.sonfiyat = bilgi.fiyat || product.sonfiyat;
    product.isim = product.isim || bilgi.isim || 'İsimsiz Ürün';
    product.sonGuncelleme = new Date().toISOString();

    return degisiklikVar;
  } catch (err) {
    console.error(`❌ Hata [${product.url}]:`, err.message);
    return false;
  }
}

// ─── Periyodik Kontrol ──────────────────────────────────────────────────────
cron.schedule(`*/${CHECK_INTERVAL} * * * *`, async () => {
  const data = loadData();
  if (data.products.length === 0) return;

  console.log(`\n🔍 ${new Date().toLocaleString('tr-TR')} → ${data.products.length} ürün kontrol ediliyor...`);

  for (const product of data.products) {
    const channel = await client.channels.fetch(product.kanalId).catch(() => null);
    if (!channel) continue;
    await urunKontrol(product, channel);
    await new Promise(r => setTimeout(r, 2000)); // site flood koruması
  }

  saveData(data);
  console.log('✅ Kontrol tamamlandı.');
});

// ─── Discord Komutları ──────────────────────────────────────────────────────
client.on('messageCreate', async (message) => {
  if (message.author.bot) return;
  if (!message.content.startsWith('!')) return;

  const args = message.content.slice(1).trim().split(/ +/);
  const komut = args.shift().toLowerCase();

  // ── !ekle <url> ──────────────────────────────────────────────
  if (komut === 'ekle') {
    const url = args[0];
    if (!url || !url.startsWith('http')) {
      return message.reply('❌ Geçerli bir URL girin!\n**Kullanım:** `!ekle https://ornek.com/urun`');
    }

    const loading = await message.reply('⏳ Ürün bilgileri alınıyor...');

    try {
      const bilgi = await scraper.urunBilgisiAl(url);
      const data = loadData();

      const yeniUrun = {
        id: Date.now().toString(),
        url,
        isim: bilgi.isim || 'İsimsiz Ürün',
        stok: bilgi.stok,
        sonfiyat: bilgi.fiyat,
        kanalId: message.channel.id,
        eklendi: new Date().toISOString(),
        sonGuncelleme: new Date().toISOString(),
        selectors: bilgi.selectors || {},
      };

      data.products.push(yeniUrun);
      saveData(data);

      const embed = new EmbedBuilder()
        .setColor(0x00ff88)
        .setTitle('✅ Ürün Takibe Alındı!')
        .addFields(
          { name: '📦 İsim', value: yeniUrun.isim, inline: false },
          { name: '🔗 URL', value: `[Ürüne Git](${url})`, inline: true },
          { name: '📦 Stok', value: bilgi.stok === true ? '✅ Var' : bilgi.stok === false ? '❌ Yok' : '❓ Bilinmiyor', inline: true },
          { name: '💰 Fiyat', value: bilgi.fiyat || '❓ Bilinmiyor', inline: true },
          { name: '🆔 ID', value: `\`${yeniUrun.id}\``, inline: true },
          { name: '⏱ Kontrol Sıklığı', value: `Her ${CHECK_INTERVAL} dakikada bir`, inline: true },
        )
        .setTimestamp()
        .setFooter({ text: '🤖 Stok Takip Botu' });

      await loading.edit({ content: '', embeds: [embed] });
    } catch (err) {
      console.error(err);
      await loading.edit(`❌ Ürün bilgisi alınamadı: ${err.message}`);
    }
  }

  // ── !sil <id> ─────────────────────────────────────────────────
  else if (komut === 'sil') {
    const id = args[0];
    if (!id) return message.reply('❌ ID girin!\n**Kullanım:** `!sil <id>`');

    const data = loadData();
    const idx = data.products.findIndex(p => p.id === id);

    if (idx === -1) return message.reply('❌ Bu ID ile ürün bulunamadı. `!liste` ile kontrol edin.');

    const isim = data.products[idx].isim;
    data.products.splice(idx, 1);
    saveData(data);

    message.reply(`✅ **${isim}** takip listesinden kaldırıldı.`);
  }

  // ── !liste ────────────────────────────────────────────────────
  else if (komut === 'liste') {
    const data = loadData();
    const embed = buildListeEmbed(data.products);
    message.reply({ embeds: [embed] });
  }

  // ── !kontrol ──────────────────────────────────────────────────
  else if (komut === 'kontrol') {
    const data = loadData();
    if (data.products.length === 0) {
      return message.reply('📋 Takip listesi boş. `!ekle <url>` ile ürün ekleyin.');
    }

    const loading = await message.reply(`⏳ ${data.products.length} ürün manuel kontrol ediliyor...`);
    let degisiklik = 0;

    for (const product of data.products) {
      const channel = await client.channels.fetch(product.kanalId).catch(() => null);
      if (!channel) continue;
      const degisti = await urunKontrol(product, message.channel);
      if (degisti) degisiklik++;
      await new Promise(r => setTimeout(r, 2000));
    }

    saveData(data);
    await loading.edit(`✅ Kontrol tamamlandı! ${degisiklik} değişiklik tespit edildi.`);
  }

  // ── !yardim ───────────────────────────────────────────────────
  else if (komut === 'yardim') {
    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle('📖 Bot Komutları')
      .addFields(
        { name: '`!ekle <url>`', value: 'Ürünü takip listesine ekler', inline: false },
        { name: '`!sil <id>`', value: 'Ürünü takip listesinden çıkarır', inline: false },
        { name: '`!liste`', value: 'Tüm takip edilen ürünleri listeler', inline: false },
        { name: '`!kontrol`', value: 'Tüm ürünleri hemen kontrol eder', inline: false },
        { name: '`!yardim`', value: 'Bu yardım mesajını gösterir', inline: false },
      )
      .addFields({
        name: '🌐 Desteklenen Siteler',
        value: 'Trendyol, Hepsiburada, N11, Amazon TR ve diğer e-ticaret siteleri',
      })
      .setTimestamp()
      .setFooter({ text: '🤖 Stok Takip Botu' });

    message.reply({ embeds: [embed] });
  }
});

// ─── Bot Hazır ──────────────────────────────────────────────────────────────
client.once('ready', () => {
  console.log(`\n🤖 ${client.user.tag} olarak giriş yapıldı!`);
  console.log(`📡 ${client.guilds.cache.size} sunucuda aktif`);
  console.log(`⏱ Her ${CHECK_INTERVAL} dakikada bir kontrol yapılacak\n`);
  client.user.setActivity('!yardim | Stok Takip', { type: 3 });
});

client.login(process.env.DISCORD_TOKEN);
