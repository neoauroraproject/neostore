export type Locale = 'en' | 'fa' | 'ar';

export const LOCALES: Locale[] = ['en', 'fa', 'ar'];
export const DEFAULT_LOCALE: Locale = 'en';

export function isRtl(locale: Locale | string): boolean {
  return locale === 'fa' || locale === 'ar';
}

export function dirForLocale(locale: Locale | string): 'rtl' | 'ltr' {
  return isRtl(locale) ? 'rtl' : 'ltr';
}

type Dict = Record<string, string>;

const en: Dict = {
  'app.name': 'NeoStore',
  'nav.home': 'Home',
  'nav.orders': 'Orders',
  'nav.products': 'Products',
  'nav.customers': 'Customers',
  'nav.categories': 'Categories',
  'nav.inventory': 'Inventory',
  'nav.wallet': 'Wallet',
  'nav.theme': 'Theme',
  'nav.tickets': 'Tickets',
  'nav.analytics': 'Analytics',
  'nav.settings': 'Settings',
  'nav.payments': 'Payments & add-ons',
  'nav.platform_payments': 'Payments',
  'nav.domains': 'Domain',
  'nav.plugins': 'Plugins',
  'nav.sellers': 'Sellers',
  'nav.developer': 'Developer',
  'nav.addons': 'Add-ons',
  'nav.overview': 'Overview',
  'nav.sell': 'Sell',
  'nav.catalog': 'Catalog',
  'nav.money': 'Money',
  'nav.store': 'Store',
  'nav.support': 'Support',
  'nav.insights': 'Insights',
  'nav.setup': 'Setup',
  'nav.marketplace': 'Marketplace',
  'nav.system': 'System',
  'nav.settlements': 'Settlements',
  'nav.wallets': 'Wallets',
  'nav.updates': 'Updates',
  'nav.plans': 'Plans',
  'nav.policy': 'Product policy',
  'nav.audit': 'Audit',
  'common.save': 'Save',
  'common.cancel': 'Cancel',
  'common.loading': 'Loading…',
  'common.error': 'Something went wrong',
  'common.success': 'Saved',
  'common.activate': 'Activate',
  'common.deactivate': 'Deactivate',
  'common.upload': 'Upload',
  'common.language': 'Language',
  'common.logout': 'Log out',
  'common.signin': 'Sign in',
  'common.more': 'More',
  'common.view_all': 'View all',
  'portal.eyebrow': 'Account',
  'portal.title': 'Customer portal',
  'portal.login_hint': 'Log in with your email to manage orders and wallet.',
  'portal.login_email': 'Log in with email',
  'portal.other_sign_in': 'Other ways to sign in',
  'portal.token_placeholder': 'Customer token (NS-…)',
  'portal.continue_token': 'Continue with token',
  'portal.dashboard': 'Home',
  'portal.orders': 'Orders',
  'portal.wallet': 'Wallet',
  'portal.profile': 'Profile',
  'portal.disputes': 'Disputes',
  'portal.security': 'Security',
  'portal.support': 'Support',
  'portal.account': 'Account',
  'portal.dashboard_title': 'Home',
  'portal.dashboard_desc': 'Orders, balances, and downloads at a glance.',
  'portal.orders_count': 'Orders',
  'portal.services_count': 'Services',
  'portal.recent_orders': 'Recent orders',
  'portal.no_orders': 'No orders yet.',
  'portal.load_error': 'Could not load dashboard',
  'portal.orders_title': 'Orders',
  'portal.orders_desc': 'Purchase history and tracking codes.',
  'portal.wallet_title': 'Wallet',
  'portal.wallet_desc': 'Balances and recent wallet activity.',
  'portal.profile_title': 'Profile',
  'portal.profile_desc': 'Update your name and email.',
  'portal.security_title': 'Security',
  'portal.security_desc': 'Password and sign-in options.',
  'portal.support_title': 'Support',
  'portal.support_desc': 'Get help from the store.',
  'portal.disputes_title': 'Disputes',
  'portal.disputes_desc': 'Open and track order disputes.',
  'portal.no_transactions': 'No transactions yet.',
  'portal.no_wallet': 'No wallet activity yet.',
  'portal.addons': 'Add-ons',
  'shop.home': 'Home',
  'shop.search': 'Search',
  'shop.browse': 'Browse',
  'shop.account': 'Account',
  'shop.login': 'Log in',
  'shop.register': 'Register',
  'auth.eyebrow': 'Account',
  'auth.login_title': 'Log in',
  'auth.register_title': 'Create account',
  'auth.description': 'One identity. Switch between customer and seller when approved.',
  'auth.customer': 'Customer',
  'auth.seller': 'Seller',
  'dashboard.title': 'Store overview',
  'dashboard.launch.title': 'Launch checklist',
  'dashboard.launch.subtitle': 'Finish these steps to publish your store.',
  'dashboard.launch.logo': 'Add logo / branding',
  'dashboard.launch.theme': 'Publish theme',
  'dashboard.launch.payment': 'Activate a payment method',
  'dashboard.launch.product': 'Add at least one product',
  'dashboard.launch.telegram': 'Connect Telegram bot (optional)',
  'dashboard.launch.domain': 'Custom domain (optional)',
  'dashboard.launch.publish': 'Store is enabled',
  'domains.title': 'Custom domain',
  'domains.description': 'Point your own hostname at this store.',
  'domains.add': 'Add domain',
  'domains.verify': 'Verify DNS',
  'domains.status.pending': 'Pending',
  'domains.status.verifying': 'Verifying',
  'domains.status.active': 'Active',
  'domains.status.failed': 'Failed',
  'domains.status.disabled': 'Disabled',
  'auth.sign_in': 'Sign in',
  'checkout.payment.failed': 'Payment failed',
  'products.create.success': 'Product created',
  'settings.general.language': 'Interface language',
};

const fa: Dict = {
  'app.name': 'نئواستور',
  'nav.home': 'خانه',
  'nav.orders': 'سفارش‌ها',
  'nav.products': 'محصولات',
  'nav.customers': 'مشتریان',
  'nav.categories': 'دسته‌ها',
  'nav.inventory': 'موجودی',
  'nav.wallet': 'کیف پول',
  'nav.theme': 'تم',
  'nav.tickets': 'تیکت‌ها',
  'nav.analytics': 'آمار',
  'nav.settings': 'تنظیمات',
  'nav.payments': 'پرداخت و افزونه‌ها',
  'nav.platform_payments': 'پرداخت‌ها',
  'nav.domains': 'دامنه',
  'nav.plugins': 'پلاگین‌ها',
  'nav.sellers': 'فروشندگان',
  'nav.developer': 'توسعه‌دهنده',
  'nav.addons': 'افزونه‌ها',
  'nav.overview': 'نمای کلی',
  'nav.sell': 'فروش',
  'nav.catalog': 'کاتالوگ',
  'nav.money': 'مالی',
  'nav.store': 'فروشگاه',
  'nav.support': 'پشتیبانی',
  'nav.insights': 'آمار',
  'nav.setup': 'راه‌اندازی',
  'nav.marketplace': 'مارکت‌پلیس',
  'nav.system': 'سیستم',
  'nav.settlements': 'تسویه‌ها',
  'nav.wallets': 'کیف‌ها',
  'nav.updates': 'به‌روزرسانی',
  'nav.plans': 'پلن‌ها',
  'nav.policy': 'سیاست محصول',
  'nav.audit': 'ممیزی',
  'common.save': 'ذخیره',
  'common.cancel': 'انصراف',
  'common.loading': 'در حال بارگذاری…',
  'common.error': 'خطایی رخ داد',
  'common.success': 'ذخیره شد',
  'common.activate': 'فعال‌سازی',
  'common.deactivate': 'غیرفعال‌سازی',
  'common.upload': 'آپلود',
  'common.language': 'زبان',
  'common.logout': 'خروج',
  'common.signin': 'ورود',
  'common.more': 'بیشتر',
  'common.view_all': 'مشاهده همه',
  'portal.eyebrow': 'حساب',
  'portal.title': 'پورتال مشتری',
  'portal.login_hint': 'با ایمیل وارد شوید تا سفارش‌ها و کیف پول را مدیریت کنید.',
  'portal.login_email': 'ورود با ایمیل',
  'portal.other_sign_in': 'روش‌های دیگر ورود',
  'portal.token_placeholder': 'توکن مشتری (NS-…)',
  'portal.continue_token': 'ادامه با توکن',
  'portal.dashboard': 'خانه',
  'portal.orders': 'سفارش‌ها',
  'portal.wallet': 'کیف پول',
  'portal.profile': 'پروفایل',
  'portal.disputes': 'اختلاف‌ها',
  'portal.security': 'امنیت',
  'portal.support': 'پشتیبانی',
  'portal.account': 'حساب',
  'portal.dashboard_title': 'خانه',
  'portal.dashboard_desc': 'سفارش‌ها، موجودی و دانلودها در یک نگاه.',
  'portal.orders_count': 'سفارش‌ها',
  'portal.services_count': 'سرویس‌ها',
  'portal.recent_orders': 'سفارش‌های اخیر',
  'portal.no_orders': 'هنوز سفارشی ندارید.',
  'portal.load_error': 'بارگذاری داشبورد ناموفق بود',
  'portal.orders_title': 'سفارش‌ها',
  'portal.orders_desc': 'تاریخچه خرید و کدهای پیگیری.',
  'portal.wallet_title': 'کیف پول',
  'portal.wallet_desc': 'موجودی و فعالیت اخیر کیف پول.',
  'portal.profile_title': 'پروفایل',
  'portal.profile_desc': 'نام و ایمیل خود را به‌روز کنید.',
  'portal.security_title': 'امنیت',
  'portal.security_desc': 'رمز عبور و گزینه‌های ورود.',
  'portal.support_title': 'پشتیبانی',
  'portal.support_desc': 'از فروشگاه کمک بگیرید.',
  'portal.disputes_title': 'اختلاف‌ها',
  'portal.disputes_desc': 'اختلاف‌های سفارش را پیگیری کنید.',
  'portal.no_transactions': 'هنوز تراکنشی ندارید.',
  'portal.no_wallet': 'هنوز فعالیتی در کیف پول نیست.',
  'portal.addons': 'افزونه‌ها',
  'shop.home': 'خانه',
  'shop.search': 'جستجو',
  'shop.browse': 'مرور',
  'shop.account': 'حساب',
  'shop.login': 'ورود',
  'shop.register': 'ثبت‌نام',
  'auth.eyebrow': 'حساب',
  'auth.login_title': 'ورود',
  'auth.register_title': 'ساخت حساب',
  'auth.description': 'یک هویت. بین مشتری و فروشنده جابه‌جا شوید.',
  'auth.customer': 'مشتری',
  'auth.seller': 'فروشنده',
  'dashboard.title': 'نمای کلی فروشگاه',
  'dashboard.launch.title': 'چک‌لیست راه‌اندازی',
  'dashboard.launch.subtitle': 'این مراحل را برای انتشار فروشگاه کامل کنید.',
  'dashboard.launch.logo': 'افزودن لوگو / برندینگ',
  'dashboard.launch.theme': 'انتشار تم',
  'dashboard.launch.payment': 'فعال‌سازی یک روش پرداخت',
  'dashboard.launch.product': 'افزودن حداقل یک محصول',
  'dashboard.launch.telegram': 'اتصال ربات تلگرام (اختیاری)',
  'dashboard.launch.domain': 'دامنه اختصاصی (اختیاری)',
  'dashboard.launch.publish': 'فروشگاه فعال است',
  'domains.title': 'دامنه اختصاصی',
  'domains.description': 'نام دامنه خود را به این فروشگاه متصل کنید.',
  'domains.add': 'افزودن دامنه',
  'domains.verify': 'تأیید DNS',
  'domains.status.pending': 'در انتظار',
  'domains.status.verifying': 'در حال تأیید',
  'domains.status.active': 'فعال',
  'domains.status.failed': 'ناموفق',
  'domains.status.disabled': 'غیرفعال',
  'auth.sign_in': 'ورود',
  'checkout.payment.failed': 'پرداخت ناموفق بود',
  'products.create.success': 'محصول ساخته شد',
  'settings.general.language': 'زبان رابط',
};

/** Arabic stub — falls back to English for missing keys */
const ar: Dict = {
  'app.name': 'NeoStore',
  'common.language': 'اللغة',
  'auth.sign_in': 'تسجيل الدخول',
};

const CATALOGS: Record<Locale, Dict> = { en, fa, ar };

export function normalizeLocale(raw?: string | null): Locale {
  if (!raw) return DEFAULT_LOCALE;
  const base = raw.toLowerCase().split('-')[0];
  if (base === 'fa' || base === 'ar' || base === 'en') return base;
  return DEFAULT_LOCALE;
}

export function t(locale: Locale | string, key: string, vars?: Record<string, string | number>): string {
  const loc = normalizeLocale(locale);
  let text = CATALOGS[loc][key] || CATALOGS.en[key] || key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
    }
  }
  return text;
}

export function formatNumber(locale: Locale | string, value: number, opts?: Intl.NumberFormatOptions): string {
  const loc = normalizeLocale(locale);
  const tag = loc === 'fa' ? 'fa-IR' : loc === 'ar' ? 'ar' : 'en-US';
  return new Intl.NumberFormat(tag, opts).format(value);
}

export function formatCurrency(
  locale: Locale | string,
  value: number,
  currency = 'USD',
  opts?: Intl.NumberFormatOptions,
): string {
  const loc = normalizeLocale(locale);
  const tag = loc === 'fa' ? 'fa-IR' : loc === 'ar' ? 'ar' : 'en-US';
  try {
    return new Intl.NumberFormat(tag, { style: 'currency', currency, ...opts }).format(value);
  } catch {
    return `${formatNumber(locale, value)} ${currency}`;
  }
}

export function formatDate(locale: Locale | string, date: Date | string | number, opts?: Intl.DateTimeFormatOptions): string {
  const loc = normalizeLocale(locale);
  const tag = loc === 'fa' ? 'fa-IR' : loc === 'ar' ? 'ar' : 'en-US';
  const d = date instanceof Date ? date : new Date(date);
  return new Intl.DateTimeFormat(tag, opts || { dateStyle: 'medium', timeStyle: 'short' }).format(d);
}

export function createTranslator(locale: Locale | string) {
  const loc = normalizeLocale(locale);
  return {
    locale: loc,
    dir: dirForLocale(loc),
    t: (key: string, vars?: Record<string, string | number>) => t(loc, key, vars),
    formatNumber: (value: number, opts?: Intl.NumberFormatOptions) => formatNumber(loc, value, opts),
    formatCurrency: (value: number, currency?: string, opts?: Intl.NumberFormatOptions) =>
      formatCurrency(loc, value, currency, opts),
    formatDate: (date: Date | string | number, opts?: Intl.DateTimeFormatOptions) => formatDate(loc, date, opts),
  };
}
