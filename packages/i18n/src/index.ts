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
  'nav.domains': 'Domain',
  'nav.plugins': 'Plugins',
  'nav.sellers': 'Sellers',
  'common.save': 'Save',
  'common.cancel': 'Cancel',
  'common.loading': 'Loading…',
  'common.error': 'Something went wrong',
  'common.success': 'Saved',
  'common.activate': 'Activate',
  'common.deactivate': 'Deactivate',
  'common.upload': 'Upload',
  'common.language': 'Language',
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
  'nav.domains': 'دامنه',
  'nav.plugins': 'پلاگین‌ها',
  'nav.sellers': 'فروشندگان',
  'common.save': 'ذخیره',
  'common.cancel': 'انصراف',
  'common.loading': 'در حال بارگذاری…',
  'common.error': 'خطایی رخ داد',
  'common.success': 'ذخیره شد',
  'common.activate': 'فعال‌سازی',
  'common.deactivate': 'غیرفعال‌سازی',
  'common.upload': 'آپلود',
  'common.language': 'زبان',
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
