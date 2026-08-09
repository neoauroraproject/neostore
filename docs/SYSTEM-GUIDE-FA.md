# راهنمای کامل سیستم NeoStore

**نسخه مرجع:** 0.4.x  
**مخاطب:** مالک محصول، سوپرادمین، فروشنده (Seller)، مشتری (Customer)  
**وضعیت:** این سند بر اساس کد فعلی ریپو نوشته شده؛ چیزهایی که در UI به‌صورت «Designed — iterate next» یا ناقص‌اند صریحاً مشخص شده‌اند.

---

## ۱. NeoStore چیست؟

NeoStore یک پلتفرم مارکت‌پلیس self-hosted برای فروش محصولات دیجیتال (ووچر، لایسنس، سرویس، اشتراک و…) است. روی Docker با این سرویس‌ها بالا می‌آید:

| سرویس | نقش |
|--------|------|
| **API** (`NestJS`) | هسته کسب‌وکار، احراز هویت، سفارش، پلاگین، تیکت، تنظیمات پلتفرم |
| **Storefront** (`Next.js`) | فروشگاه عمومی + پورتال مشتری + لاگین/ثبت‌نام |
| **Admin** (`Next.js` با `basePath=/admin`) | پنل فروشنده + سوپرادمین |
| **Postgres** | پایگاه داده |
| **Redis** | زیرساخت (آماده برای صف/کش) |
| **Caddy** | ریورس‌پروکسی + HTTPS |
| **Updater** | سرویس آپدیت از پنل/فایل درخواست (v0.4.1+) |

آدرس‌های معمول بعد از نصب:

- فروشگاه: `https://YOUR_DOMAIN/`
- ادمین: `https://YOUR_DOMAIN/admin`
- Swagger API: `https://YOUR_DOMAIN/api/docs`

---

## ۲. نقش‌ها (Roles)

| نقش | معنی در سیستم |
|-----|----------------|
| **super_admin** | سوپرادمین پلتفرم — تنظیمات سراسری، اکستنشن سراسری، تیکت‌های پلتفرم، آپدیت سیستم |
| **workspace_owner** | مالک فروشگاه — هنگام ثبت‌نام فروشنده ساخته می‌شود |
| **workspace_admin** | ادمین فضای کاری (عضویت در workspace) |
| **operator** | اپراتور workspace |
| **customer** | نقش پیش‌فرض روی مدل `User`؛ مشتریان خریدار معمولاً مدل جداگانه `Customer` دارند |

**نکته عملی:** کاربر نصاب (seed) معمولاً `workspace_owner` است. برای دیدن منوی **Super Admin** در Role Switcher باید در دیتابیس `User.role = super_admin` باشد.

---

## ۳. نگاشت کلی سه سطح محصول

```text
┌─────────────────────────────────────────────────────────────┐
│ Super Admin  (/admin/platform/*)                           │
│  Extensions · Updates · Settings · Tickets · (stubs…)      │
└─────────────────────────────────────────────────────────────┘
┌─────────────────────────────────────────────────────────────┐
│ Seller Admin  (/admin/w/{workspaceId}/*)                   │
│  Dashboard · Products · Orders · Customers · Settings …    │
└─────────────────────────────────────────────────────────────┘
┌─────────────────────────────────────────────────────────────┐
│ Public Store + Customer Portal                             │
│  Shop · Product · Checkout · Login · Portal/* · Track      │
└─────────────────────────────────────────────────────────────┘
```

جابه‌جایی بین زمینهٔ کاری با **Role Switcher** در هدر ادمین انجام می‌شود:

- **Super Admin**
- نام Workspace (Seller)
- **Customer** → می‌رود به `/portal` (فروشگاه)

دکمهٔ **Sign out** سشن ادمین را پاک می‌کند.

---

# بخش A — سوپرادمین (Super Admin / Platform)

**ورود:** `https://YOUR_DOMAIN/admin`  
**مسیر پایه بعد از ورود با نقش سوپرادمین:** `/admin/platform`

### صفحه ورود ادمین (`/admin`)

- عنوان: **Sign in**
- فیلدها: **Email or admin name** · **Password**
- دکمه: **Sign in**
- از ایمیل یا نام ادمین نصب استفاده می‌شود (مقادیر نصب در `.env`).
- Google روی همین فرم دکمه‌ای ندارد؛ اگر از فروشگاه OAuth فروشنده بیاید، ممکن است `?google_token=` به اینجا برگردد.

### هاب Platform (`/admin/platform`)

کارت‌های فعال:

| کارت | توضیح | دکمه |
|------|--------|------|
| **Plugins** | آپلود ZIP و فعال/غیرفعال پلاگین (`/platform/extensions`) | **Add plugins** |
| **System updates** | چک ریلیز GitHub و Deploy ایمیج GHCR | **Check updates** |
| **Platform settings** | SMTP، Google OAuth، دارایی‌های کریپتو | **Open settings** |
| **Website / Homepage** | راهنما برای ادیت از پنل فروشنده | **Open workspaces** |
| **Tickets** | صف تیکت مشتری/فروشنده | **Open queue** |

کارت‌های **هنوز ساخته‌نشده** (فقط برچسب «Designed — iterate next»):

- Sellers · Wallets · Payments · Telegram · System

---

### A1. Plugins — پلتفرم (`/admin/platform/extensions`)

**کار:** نصب و مدیریت پلاگین‌های سراسری.

- منو: **Marketplace → Plugins** (موبایل: تب Plugins در نوار پایین)
- **آپلود ZIP** در بالای صفحه (دراگ‌اندرآپ یا Choose ZIP) — فایل باید `neostore.extension.json` داشته باشد
- تب‌ها: Installed / Available / Updates / Disabled / Official / Community
- Activate / Disable / Details / Uninstall

**API:**

- `GET /api/admin/extensions/manager`
- `POST /api/admin/extensions/install/zip` (multipart `file`)
- `POST /api/admin/extensions/:id/enable|disable`
- `DELETE /api/admin/extensions/:id`

> فروشنده در **Payments & add-ons** فقط روش پرداخت را برای فروشگاه روشن/خاموش می‌کند؛ آپلود ZIP پلاگین آنجا نیست.

**رفتار داده:** غیرفعال = اجرا نمی‌شود؛ تنظیمات workspace پاک نمی‌شود.

---

### A2. System updates (`/admin/platform/updates`) — از v0.4.1

**کار:** دیدن نسخهٔ جاری، چک آخرین ریلیز GitHub، صف Deploy.

**دکمه‌ها / فیلدها:**

- **Check for updates**
- **Update to {tag}**
- فیلد نسخه دلخواه (مثلاً `v0.4.1` یا `latest`) + **Queue deploy**
- لیست Recent releases با **Deploy**
- وضعیت Host updater (idle / queued / applying / success / failed)

**چه اتفاقی می‌افتد؟**

1. پنل فایل `/data/storage/update-request.json` می‌نویسد.
2. سرویس `updater` با Docker socket ایمیج‌ها را pull و stack را recreate می‌کند.
3. API هنگام boot اسکما را با Prisma اعمال می‌کند (`db push --accept-data-loss`).

**معادل CLI روی سرور:**

```bash
sudo bash /opt/neostore/install/neostore.sh update
sudo bash /opt/neostore/install/neostore.sh update v0.4.1
```

---

### A3. Platform settings (`/admin/platform/settings`)

#### SMTP
- Host · Port · User · Password · From email · From name · Secure (TLS)
- گیرنده تست + **Send test**
- **Save settings**

#### Google OAuth
- Client ID · Client Secret
- **Enable for customers**
- **Enable for sellers**

#### Crypto assets (FX)
- ویرایشگر JSON آرایه‌ای از:
  `{ id, symbol, network, label, enabled, rateToUsd }`
- پیش‌فرض سرور: USDT TRC20، USDT BEP20، USDC Polygon

**API:** `GET|PATCH /api/admin/platform/settings` · `POST /api/admin/platform/smtp/test`

---

### A4. Platform tickets (`/admin/platform/tickets`)

**کار:** صف پشتیبانی مشتری و فروشنده برای سوپرادمین.

- لیست تیکت‌ها با subject، status، kind
- پیام‌ها با نشان `authorKind`
- فیلد جواب + **Send** → وضعیت `answered`

**API:** `GET /api/admin/platform/tickets` · `POST /api/admin/platform/tickets/:id/reply`

---

# بخش B — پنل فروشنده (Seller Admin)

**مسیر پایه:** `/admin/w/{workspaceId}/...`  
**شل:** `SellerShell` — نوار کناری دسکتاپ؛ در موبایل فقط ۴ آیتم اول در نوار پایین.

## منوی کناری فروشنده (به‌ترتیب)

| برچسب منو | مسیر | کار اصلی |
|-----------|------|----------|
| **Dashboard** | `/w/:id` | آمار زنده + نمودار ۷ روزه درآمد |
| **Products** | `/w/:id/products` | لیست / حذف محصول؛ لینک New / Edit |
| **Categories** | `/w/:id/categories` | ساخت / ویرایش / مخفی / حذف دسته |
| **Inventory** | `/w/:id/inventory` | استخر کد/ووچر + افزودن کد |
| **Extensions** | `/w/:id/extensions` | فعال‌سازی درگاه/تم برای همین فروشگاه |
| **Orders** | `/w/:id/orders` | لیست سفارش + فیلتر وضعیت |
| **Appearance** | `/w/:id/appearance` | انتخاب تم و تن برند |
| **Homepage** | `/w/:id/homepage` | طراح صفحهٔ اصلی فروشگاه |
| **Tickets** | `/w/:id/tickets` | تیکت به سوپرادمین |
| **Customers** | `/w/:id/customers` | مشتریان + سگمنت‌ها |
| **Analytics** | `/w/:id/analytics` | نمودار فروش در بازه‌ها |
| **Wallet** | `/w/:id/wallet` | پیش‌نمایش تسویه (ناقص) |
| **Settings** | `/w/:id/settings` | پروفایل فروشگاه، تلگرام، ساعت تحویل |

مسیرهای جزئی (در منو نیستند):

- `/products/new` · `/products/[id]`
- `/orders/[id]`
- `/customers/[id]`
- `/extensions/[extensionId]`

---

### B1. Dashboard
- کارت: Products · Orders · Customers · Revenue
- نمودار Revenue · 7d
- میانبر: **Homepage** · **New product**

### B2. Products
- لیست با تصویر/نام/قیمت
- **New product** · **Edit** · **Delete**

#### New product
فیلدها: Name · Description · Image · Type (Digital / Voucher / License / Subscription / Service) · Delivery Mode (**Delayed/manual** یا **Instant/voucher pool**) · زمان تحویل دستی · استخر کد · Category · Price USD/IRT · Featured · Visible · Accepted crypto assets  
دکمه: **Create product**

#### Edit product
زیرمجموعهٔ فیلدهای ویرایش (نوع/دسته/حالت تحویل/pool در این صفحه عوض نمی‌شود) + Status (active/draft/archived) · Price base · Accepted assets · **Save changes**

### B3. Categories
- فرم ساخت با نام، توضیح، آیکن
- Edit / Hide|Show / Delete

### B4. Inventory (Voucher pools)
- **Create pool**
- افزودن کدها (متن چندخطی) · **Add codes**
- نمایش remaining / used

### B5. Extensions (فروشگاه)
فقط نوع‌های `payment_gateway` و `theme`.

- **Activate** / **Deactivate**
- **Settings** → فرم دینامیک از `contributes.settings` · **Save settings**

نمونه‌های رسمی:

- Manual Bank · Manual Crypto · Cryptomus · NOWPayments
- Theme: `neostore.theme.marketplace`

### B6. Orders
فیلترها: All · PendingPayment · Paid · Processing · Completed · Delivered · Cancelled

#### جزئیات سفارش
- JSON پرداخت + Timeline
- **Approve** · **Fulfill** · **Reject** (دلیل)

وضعیت‌های سفارش: `PendingPayment` → `Paid` → `Processing` → `Delivered` / `Completed` (+ `Cancelled` · `Refunded` · `Disputed`)

### B7. Appearance
- Theme (پیش‌فرض Marketplace)
- Brand tone: **default** / **crypto-dark**
- **Save appearance**

### B8. Homepage designer
- Hero: Headline · Subhead · CTA label · CTA href
- Trust bullets (هر خط یک مورد)
- نمایش سرچ / ردیف دسته‌ها
- **Top menu** (Label · Href · Show) + **Add menu item**
- Featured mode: featured / all / manualIds
- Manual delivery SLA (دقیقه)
- **Save homepage**

### B9. Tickets (فروشنده)
- ساخت تیکت (Subject + Body)
- لیست وضعیت
- **بدون UI پاسخ‌گویی thread** (پاسخ اصلی سمت سوپرادمین است)

### B10. Customers
- جستجو
- سگمنت: All · new · with_service · without_service · telegram_only
- جزئیات: ایمیل/تلگرام/توکن · سفارش‌ها · سرویس‌ها (نمایش خام JSON)

### B11. Analytics
- بازه: 7d · 30d · 90d · 365d
- نمودار میله‌ای درآمد/سفارش

### B12. Wallet
- Gross · Commission · Settleable · Rate  
- **ناقص:** Ledger & payouts هنوز رزرو است؛ فقط preview تسویه.

### B13. Settings
1. **Store profile:** Title · Description · Currency · Enabled · Auto-deliver + delay · Delivery schedule (Timezone · Hours · Note)
2. **Telegram:** Bot enabled · Token · Welcome · Admin chat id · **Save Telegram**
3. **Seller deep-link:** **Generate link** (اتصال چت تلگرام فروشنده برای نوتیف سفارش)
4. **Broadcast (intent):** ثبت قصد پیام همگانی (ارسال واقعی بات در لایهٔ بعدی)

---

# بخش C — فروشگاه عمومی و مشتری

## C1. هدر فروشگاه (ShopChrome)

- برند: عنوان فروشگاه
- منوی بالای قابل‌پیکربندی (`topMenu` از Homepage designer)
- سرچ بازشونده
- دکمه‌ها: **Log in** · **Register**
- ناوبری پایین/موبایل: **Home** · **Search** · **Browse** · **Account**

**Admin روی هوم عمومی لینک ندارد.**

## C2. صفحه اصلی
- Hero (عنوان/زیرعنوان/CTA — پیش‌فرض CTA: **Browse catalog**)
- Trust bullets
- ردیف دسته‌ها
- گرید Featured / All products
- کارت محصول: badge Featured · نوع · قیمت

## C3. جستجو و دسته
- جستجو · فیلتر دسته · **All categories**
- مسیر: `/search` · `/c/{categoryId}` · `/c/all`

## C4. صفحه محصول
- تصویر · نوع · موجودی (In stock / N left)
- **Seller delivery** یا **Fast redeem**
- قیمت + **Crypto estimates** (از دارایی‌های پلتفرم × نرخ)
- **Buy box:** **Buy now** · **Keep browsing**

## C5. Checkout (۴ مرحله)

1. **Contact** — Name · Email  
2. **Payment** — روش پرداخت  
3. **Confirm** — رسید دستی در صورت نیاز · **Place order**  
4. **Done** — Tracking · لینک پرداخت · **Verify payment** · **Track order** · **Portal**

روش‌های پرداخت (برچسب UI):

| کلید | برچسب |
|------|--------|
| `balance` | Wallet balance |
| `manual_bank` | Bank transfer |
| `manual_crypto` | Manual crypto |
| `cryptomus` | Cryptomus |
| `nowpayments` | NOWPayments |

- موجودی فقط با سشن مشتری پیشنهاد می‌شود.
- تحویل دستی: منتظر فروشنده + SLA؛ دیرکرد → امکان ریفاند کیف‌پول.

صفحه‌های مرتبط: `/checkout/status?code=` · `/track/{code}`

## C6. لاگین / ثبت‌نام (`/login` · `/register`)

تب‌ها: **Customer** | **Seller**

- مشتری → فروشگاه خود را می‌سازد/وارد می‌شود → `/portal`
- فروشنده → `/admin/w/{id}`
- در صورت فعال بودن Google در تنظیمات پلتفرم: **Continue with Google**

## C7. پورتال مشتری (`/portal/*`)

**منو:**

| منو | کار |
|-----|-----|
| **Dashboard** | خلاصه سفارش/سرویس + آخرین سفارش‌ها |
| **Transactions** | تاریخچه خرید + لینک ترک |
| **Financial** | موجودی کیف‌پول + دفتر کل |
| **Profile** | نام / ایمیل |
| **Disputes** | تیکت نوع dispute |
| **Security** | تغییر رمز |
| **Support** | تیکت پشتیبانی |

ورود جایگزین: توکن مشتری `NS-…` روی صفحه پورتال.  
خروج: **Log out**.

`/portal/tickets` به `/portal/support` ریدایرکت می‌شود.

---

# بخش D — اکستنشن‌ها و موتور پلاگین

مدل شبیه وردپرس:

**Install → Activate (workspace) → Configure → Deactivate (keep data) → Uninstall (optional purge)**

Contributionها می‌توانند شامل منو، settings، webhooks، theme باشند.

رسمی‌ها:

- پرداخت: manual bank/crypto، Cryptomus، NOWPayments  
- تحویل: manual، entitlement_code (از استخر موجودی)  
- تم: marketplace  
- نوع محصول: Digital / Voucher / License / Subscription / Service  

جزئیات فنی: `docs/EXTENSIONS.md` · `docs/ARCHITECTURE-PHASE4-PLUGIN-HOST.md`

---

# بخش E — جریان سفارش (خلاصه عملیاتی)

1. مشتری محصول را در Checkout ثبت می‌کند.
2. درگاه Intent می‌سازد، یا موجودی کیف کم می‌شود و خودکار Approve می‌شود.
3. فروشنده **Approve** / وب‌هوک کریپتو، سپس **Fulfill**.
4. تحویل فوری از استخر کد؛ تحویل دستی توسط فروشنده با SLA.
5. وضعیت از روی Timeline و Track قابل مشاهده است.
6. سفارش جدید می‌تواند به تلگرام‌های لینک‌شدهٔ فروشنده (و admin chat) نوتیف بخورد.

---

# بخش F — رسانه، آنالیتیکس، والت

| قابلیت | محل | توضیح |
|--------|------|--------|
| آپلود تصویر محصول | Seller Products | `POST .../media` (jpg/png/webp) |
| Analytics | Seller Analytics | سری زمانی Completed/Delivered |
| Wallet مشتری | Portal Financial + Checkout balance | Ledger (Deposit / Purchase / Refund) |
| Wallet فروشنده | Seller Wallet | فقط settlement-preview |

---

# بخش G — نصب و به‌روزرسانی عملیاتی

### نصب
```bash
bash <(curl -fsSL https://raw.githubusercontent.com/neoauroraproject/neostore/master/install/neostore.sh)
```
منو: Install / Update / Uninstall / Status / Restart / Logs / Domain

### آپدیت از سرور
```bash
sudo bash /opt/neostore/install/neostore.sh update
sudo bash /opt/neostore/install/neostore.sh update v0.4.1
```

### آپدیت از پنل
Super Admin → **System updates** → Check → Deploy

ایمیج‌ها: `ghcr.io/neoauroraproject/neostore-{api,storefront,admin}:TAG`

---

# بخش H — چیزهایی که عمداً ناقص یا رزرو شده‌اند

این‌ها را در محصول فعلی **کامل فرض نکنید**:

| موضوع | وضعیت |
|--------|--------|
| مدیریت Sellers / Wallets / Payments اختصاصی سوپرادمین | فقط کارت Placeholder |
| پرداخت/خروجی واقعی Seller Wallet | Preview |
| Install Extension از UI سوپرادمین (Git/Zip) | API هست؛ UI نیست |
| پاسخ‌گویی thread تیکت فروشنده | محدود |
| Broadcast تلگرام واقعی | Intent |
| i18n کامل · KYC · چت خریدار↔فروشنده | خارج از اسکوپ فعلی |
| مارکت‌پلیس عمومی فروش پلاگین به دولوپر | بعداً |

---

# بخش I — نقشهٔ سریع URL

| نقش | URL نمونه |
|-----|-----------|
| فروشگاه | `/` |
| محصول | `/p/{productId}` |
| چک‌اوت | `/checkout?productId=` |
| ترک سفارش | `/track/{code}` |
| لاگین/ثبت‌نام | `/login` · `/register` |
| پورتال مشتری | `/portal` … |
| ورود ادمین | `/admin` |
| سوپرادمین | `/admin/platform` |
| فروشنده | `/admin/w/{workspaceId}` |
| API Docs | `/api/docs` |

---

# بخش J — اصطلاحات کوتاه

| اصطلاح | معنی |
|--------|------|
| Workspace | یک فروشگاه / فضای کاری |
| StoreProfile | عنوان، اسلاگ، تم، homepage، تلگرام |
| Entitlement | سرویس/دسترسی تحویل‌شده به مشتری |
| Extension Host | رجیستری پلاگین امن داخل Core |
| SLA تحویل | مهلت فروشنده برای تحویل دستی |
| GHCR | رجیستری ایمیج Docker روی GitHub |

---

## پیوست: Phase 1 UI (Ink + Emerald)

به‌روزرسانی اخیر ادمین (بدون بازنویسی دامنهٔ بکند):

- **Design System** در `@neostore/ui` با رنگ Ink/Emerald و فونت Plus Jakarta Sans + Syne — جزئیات: `docs/DESIGN-SYSTEM.md`
- **ناوبری فروشنده** گروه‌بندی شده (Overview / Catalog / Sales / Finance / Storefront / Communication / Analytics / System) با منوی موبایل Home · Orders · Products · More
- **سوپرادمین** شل جدا با ریل تیره (`PlatformShell`) و مسیرهای Marketplace/Finance/… (ماژول‌های بدون API به‌صورت EmptyState)
- **Dashboard فروشنده** به‌عنوان Command Center (موجودی قابل تسویه / pending، سفارش‌های اخیر، عملکرد محصول، quick actions)
- **ساخت محصول** به صورت ویزارد چندمرحله‌ای Basic → Delivery → Pricing → Publishing
- بازطراحی کامل Storefront/Portal به اسلایس بعدی روی همان توکن‌ها موکول شده است

## پیوست: Phase 2 — هویت و فروشنده

- هویت مرکزی `User`؛ خریدار با `Customer.userId` لینک می‌شود
- ثبت‌نام فروشنده = **درخواست** (`SellerApplication`) تا تأیید سوپرادمین؛ دیگر بلافاصله Workspace ساخته نمی‌شود
- پنل سوپرادمین: `/admin/platform/sellers` برای Approve/Reject/Suspend و مشاهده محصولات/سفارش/مالی
- بازیابی/تأیید ایمیل، سشن + refresh، قفل ورود، audit، RBAC بکند — جزئیات: `docs/IDENTITY-PHASE2.md`
- برای سوپرادمین شدن یوزر نصب: `SEED_SUPER_ADMIN=true` یا دستی `User.role = super_admin`

---

*این سند از روی پیاده‌سازی جاری ریپو NeoStore استخراج شده است. اگر فیچری در UI اضافه یا حذف شود، این فایل باید هم‌زمان به‌روز شود.*
