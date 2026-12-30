# Ultimate Channel Agent 2.0.0 Stable

**۲۹ دسامبر ۲۰۲۶ · استفادهٔ شخصی روی ویندوز**

نسخهٔ پایدار برای کار با فایل‌ها، گزارش‌های محلی و مدل‌های نصب‌شده بسته شد. از ۹۰ ردیف [فهرست اصلی](ROADMAP-2.fa.md)، ۸۶ مورد آزمون محلی موفق دارند. تصمیم چهار مورد دیگر در جدول زیر ثبت شده است. این عنوان به معنی قبولی ۹۰ آزمون کامل، مجوز استفاده از برند گوگل یا آمادگی عرضهٔ عمومی نیست.

| ردیف | نتیجهٔ بررسی | تصمیم نسخه |
|---|---|---|
| ۱ · Ollama | سرویس روی درگاه محلی ۱۱۴۳۴ پاسخ نداد. آزمون رابط با سرویس شبیه‌سازی‌شده موفق بود. Qwen از طریق llama.cpp پاسخ واقعی داد و BGE جست‌وجوی نمونه را درست رتبه‌بندی کرد. | Ollama اختیاری است. به نصب آن نیازی نیست و اجرای واقعی آن تأیید نشده است. |
| ۶۳ · اعلان | با دادهٔ آزمایشی، Chrome رد و قبول مجوز و رویداد نمایش اعلان بی‌صدا را تأیید کرد. در اجرای مجزا، نمایش بنر در پوستهٔ ویندوز قابل تأیید نبود. | هشدارهای داخل پنل قابل استفاده‌اند. بنر دسکتاپ تضمین نمی‌شود. |
| ۸۳ · سیستم‌عامل | اجرا روی ویندوز با Python 3.12 بررسی شد. WSL و موتور Docker محلی دسترسی ندادند و محیط macOS در دسترس نبود. | ادعای پشتیبانی پایدار محدود به ویندوز است. |
| ۸۸ · سرویس و نشان | هفت مسیر خواندن داده، دو مجوز خواندنی، نام برنامه و نشان مستقل بررسی شدند. آزمون‌های درخواست با پاسخ محلی اجرا شدند. | تأیید گوگل یا مجوز عرضهٔ عمومی صادر نشده است. محدودیت‌های اتصال در ادامه آمده‌اند. |

## اجرا و نگهداری

- در نصب فعلی، برنامه را در صورت باز بودن پس از ذخیرهٔ پیش‌نویس‌ها ببند و [Start-Local-Models.cmd](../../tools/optional/Start-Local-Models.cmd) را اجرا کن. نسخه در خط فرمان با `python -B tools/agent.py --version` قابل بررسی است.
- برای اجرای موقت بدون اتصال کانال، [Start-Demo.cmd](../../tools/optional/Start-Demo.cmd) را باز کن. در استفادهٔ عادی، تنظیمات قبلی دریافت خودکار همچنان معتبرند. این نسخه ارتباط‌های شبکه را مسدود نمی‌کند.
- برنامهٔ موجود از روی نسخهٔ ۱٫۱۱۴٫۰ به‌روز شد. سازگاری نمایش وضعیت پایشگر آن نسخه حفظ شد. پوشهٔ خصوصی، مجوزهای ذخیره‌شده، پایشگر و تنظیمات دستگاه تغییر نکردند. این نسخه تغییری در حساب یوتیوب اعمال نکرد.
- فایل ZIP فقط برنامه و مستندات را دارد. پوشهٔ داده و مدل‌ها جدا هستند. در انتقال، همان پوشهٔ خصوصی را از طریق UCA_HOME تعیین کن یا آن را کنار پوشهٔ برنامه نگه دار. نسخهٔ قبلی را در صورت نیاز با همان مسیر داده اجرا کن. دو نسخه را هم‌زمان روی یک پوشهٔ خصوصی اجرا نکن.

## مرور فنی اتصال اختیاری

در کد اتصال، درخواست‌های داده به channels، videos، playlistItems، search، commentThreads، comments و reports خواندنی‌اند. مجوزهای درخواستی youtube.readonly و yt-analytics.readonly هستند. تبادل مجوز ورود جدا از این هفت مسیر است. نام Ultimate Channel Agent مستقل است. تطبیق نشان با فایل مرجع داخلی، گواه مالکیت یا مجوز برند نیست.

در این نسخه «قطع اتصال» کلید دسترسی محلی را برمی‌دارد. مسیر بررسی‌شده به‌تنهایی مجوز حساب گوگل را لغو نمی‌کند و همهٔ داده‌های واردشده را پاک نمی‌کند. رعایت دوره‌های بازبینی مجوز، تازه‌سازی و حذف سوابق در تمام ذخیره‌گاه‌ها تأیید نشده است. در بررسی سیاست‌ها، کاربرد دادهٔ API در امتیازها و برآوردها، ترکیب آن با منابع دیگر و نمایش منبع کنار محتوای یوتیوب نیز برای عرضهٔ عمومی تأیید نشد. محلی بودن نرم‌افزار این الزامات را برنمی‌دارد.

[حریم خصوصی و کنترل داده](../PRIVACY.fa.md) · [راهنمای محلی](../LOCAL-GUIDE.md) · [تاریخچهٔ تغییرات](../CHANGELOG.fa.md)

## Release boundary

This is a private Windows release for local workflows. The 1.114.0 feature set and previous worker compatibility are preserved. No new feature, automatic data migration, consent change, installation of optional services or public publication is part of this release. The package excludes private reports, authorizations and model files. Existing online options and previously enabled synchronization settings are unchanged.

The read-only request contract used an intercepted transport. The local browser test confirmed the notification show event. A Windows banner was not independently verified. Ollama was exercised through a local fixture only. Linux and macOS are unverified. These checks do not certify Google compliance. Public distribution is outside the release decision.

## Official references reviewed

- [Google OAuth scopes](https://developers.google.com/identity/protocols/oauth2/scopes)
- [YouTube API developer policies](https://developers.google.com/youtube/terms/developer-policies)
- [YouTube guidance on metrics and storage](https://developers.google.com/youtube/terms/developer-policies-guide)
- [YouTube branding guidelines](https://developers.google.com/youtube/terms/branding-guidelines)
