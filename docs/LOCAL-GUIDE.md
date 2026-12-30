# Ultimate Channel Agent · راهنمای نسخهٔ محلی

[راهنمای فارسی](GUIDE.fa.md) · [English guide](GUIDE.md) · [Optional Windows tools](GUIDE.md#optional-tools) · [ابزارهای اختیاری](GUIDE.fa.md#optional-tools)

## شروع سریع

در همین پروژه `Start.cmd` را اجرا کن. از نمای کلی، «دستیار هوشمند» را باز کن. میان‌بر `Alt + Shift + A` هم همین کار را می‌کند. در نوار بالایی دستیار، «ابزارها» را بزن و اسم پنل را جست‌وجو کن. سروری که قبلاً اجرا شده ممکن است نسخهٔ قبلی را نشان بدهد. در این صورت کارهای باز را ذخیره کن و یک بار داشبورد را ببند و دوباره اجرا کن.

برای تمرین روی کانال فعلی، در «میز تولید» گزینهٔ «ورود به تمرین» را بزن. تغییرهای آن برگه موقت‌اند. برای استفاده از کانال آزمایشی مستقل، [حالت‌های اختیاری](GUIDE.fa.md#optional-tools) را ببین.

For normal use, open [Start.cmd](../Start.cmd). In **Production**, select **Open practice** for a temporary board with the selected channel. For an isolated sample session, see [optional tools](GUIDE.md#optional-tools).

در کارگاه محتوا، زیرنویس، نظرات و تقویم می‌توانی از نوار بالای صفحه یک کپی از ورودی‌ها را به ابزار مرتبط بفرستی. این کار مقدارهای صفحهٔ اصلی را تغییر نمی‌دهد. اگر در دستیار ورودی دیگری وجود داشته باشد، جایگزینی به انتخاب خودت انجام می‌شود.

## Upgrading

بعد از استخراج کل پوشه، روی `Start.cmd` دوبار کلیک کن. ابزارهای اختیاری ویندوز در `tools/optional` هستند. اگر از اجرای خودکار پایش هنگام ورود به ویندوز استفاده می‌کنی، قبل از جابه‌جایی پروژه آن را در نسخهٔ قبلی خاموش و در نسخهٔ جدید دوباره فعال کن.

Double-click `Start.cmd` in the extracted folder. Optional Windows launchers and installers are in `tools/optional`. Run terminal commands from the project root. Update custom shortcuts and scripts to use `tools/agent.py`, `tools/uca.py`, `tools/maintenance.py` and `tools/local_release.py`. If you enabled a Windows sign-in monitor, turn it off in the previous copy before moving the folder, then enable it again in the new copy.


برای استفاده در دستیار، شناسهٔ `$ultimate-channel-agent` را انتخاب کن. اگر اسکریپت سفارشی داری، پوشهٔ `.agents/skills/ultimate-channel-agent/scripts` و بستهٔ پایتون `ultimate_channel_agent` را در آن به‌روز کن. اجرای عادی با `Start.cmd` تغییری نکرده است.

مسیر صریح `UCA_HOME` اولویت دارد. در نبود آن، برنامه تنظیم قدیمی `PYA_HOME` را می‌خواند. اگر هیچ‌کدام تنظیم نشده باشد، برنامه از پوشهٔ `ultimate-channel-agent-private` کنار پروژه استفاده می‌کند. در نبود پوشهٔ جدید، اگر پوشهٔ قبلی `pya-private` وجود داشته باشد همان را باز می‌کند. هیچ پوشه‌ای خودکار جابه‌جا، ادغام یا پاک نمی‌شود. اگر هر دو مسیر را داری، قبل از اجرا `UCA_HOME` را روی پوشهٔ موردنظر تنظیم کن.

For custom integrations, use `$ultimate-channel-agent` and import `ultimate_channel_agent` from `.agents/skills/ultimate-channel-agent/scripts`. The desktop entry points are unchanged. Install updates into a clean folder to avoid leaving two skill definitions in an extracted copy.

The first configured path wins, starting with `UCA_HOME` and falling back to the legacy `PYA_HOME`. If neither is set, the app uses `ultimate-channel-agent-private` beside the project, reusing an existing `pya-private` folder when the new folder is absent. Nothing is moved or merged. If both settings or folders exist, set `UCA_HOME` explicitly to the desired absolute path outside the source tree. When changing the installation parent, point it to your existing private folder before launch.

For optional public comment access, `UCA_YOUTUBE_PUBLIC_KEY` replaces `PYA_YOUTUBE_PUBLIC_KEY`. The old setting and previously saved local credentials remain readable. Keep values outside the repository.

## Direct start

برای استفادهٔ معمولی روی `Start.cmd` دوبار کلیک کن. برای باز کردن رادار از داخل پنل به «پایش رقبا» و سپس «رادار ترند» برو. برای ورود مستقیم با همان تنظیمات قبلی، دستور ردیف Radar را در PowerShell از پوشهٔ پروژه اجرا کن.

Double-click `Start.cmd` for normal use. For the radar, open **Competitors → Trend radar** in the app. For the same direct launch and scheduling behavior, run the matching command below in PowerShell from the project folder. Any extra arguments go after the page option.

| Former shortcut | PowerShell | صفحه |
| --- | --- | --- |
| Performance | `.\Start.cmd --performance-page` | عملکرد ویدیو |
| Radar | `.\Start.cmd --radar-page` | رادار ترند |
| Profiles | `.\Start.cmd --profiles-page` | پروندهٔ رقبا |
| Strategy | `.\Start.cmd --strategy-page` | استراتژی محتوا |
| Today | `.\Start.cmd --today-page` | امروز چی بسازم؟ |
| Intelligence | `.\Start.cmd --hub-page` | مرکز داده |
| Accuracy | `.\Start.cmd --accuracy-page` | سنجش دقت |
| Health | `.\Start.cmd --health-page` | سلامت داده‌ها |
| Growth | `.\Start.cmd --growth-page` | رشد کانال |
| Pulse | `.\Start.cmd --pulse-page` | یادگیری |
| Production | `.\Start.cmd --production-page` | میز تولید |

These options affect only the server you start. Performance and Radar use normal scheduling. Profiles, Strategy and Today skip the scheduler. Intelligence, Accuracy and Health skip scheduled sync and competitor checks. Growth, Pulse and Production also skip scheduled evidence checks. An independent monitor keeps its own schedule.

این گزینه‌ها فقط روی سروری که باز می‌کنی اثر دارند. عملکرد و رادار زمان‌بندی عادی دارند. پروندهٔ رقبا، استراتژی و تصمیم امروز زمان‌بندی را اجرا نمی‌کنند. مرکز داده، سنجش دقت و سلامت داده‌ها همگام‌سازی و پایش خودکار رقبا را اجرا نمی‌کنند. رشد، یادگیری و تولید علاوه بر این دو، بررسی زمان‌بندی‌شدهٔ شواهد را هم اجرا نمی‌کنند. پایشگر مستقل طبق تنظیم خودش ادامه می‌دهد.

<a id="assistant-brief"></a>
## از آمار تا سناریو

در «پرسش» بازه را بررسی کن. «پیدا کردن مدل محلی» را بزن و برای تولید متن، «متن» را کنار نام مدل فعال کن. «نمونه سؤال از آمار تا سناریو» فقط سؤال را در کادر می‌گذارد. آن را ویرایش کن و «پرسیدن» را بزن. اگر مدل نداری، اعداد گزارش همچنان در دسترس‌اند. انتخاب مدل فقط برای همان جلسه است.

وقتی دو قالب ویدیو در گزارش هست، در سؤال مشخص کن شورت می‌خواهی یا ویدیوی بلند. مثلاً «شورت‌ها را بررسی کن و سه موضوع، عنوان، سناریو، کپشن، هشتگ و طرح کاور پیشنهاد بده». برنامه ردیف‌های دارای عنوان و آمار معتبر را در همان بازه و قالب به ترتیب بازدید می‌چیند. ردیف‌های دارای شناسهٔ تکراری کنار می‌روند. مجموع و میانه پیش از انتخاب حداکثر شش شاهد محاسبه می‌شوند. درصد مشاهده ممکن است به خاطر بازپخش بیشتر از صد باشد. اعداد بازه به معنی بازدید در روز اول یا کل عمر ویدیو نیستند.

مدل با نمونهٔ عنوان‌های مرتب‌شده و لحن کانال ایده می‌دهد. ایدهٔ اول از عنوان ردیف اول الهام می‌گیرد. مدل خود ویدیوها را نمی‌بیند. ارجاع به ردیف، منبع الهام را نشان می‌دهد و علت موفقیت یا درستی مطالب آموزشی را اثبات نمی‌کند. پاسخ ناقص یا دارای عدد یا ارجاع نامعتبر یک بار دیگر تولید می‌شود. در صورت رد دوباره، فقط گزارش و توضیح خطا را می‌بینی. متن را پیش از استفاده بازبینی کن. گزینهٔ ذخیره، یک فایل متنی با ردیف‌های مرجع می‌سازد.

**From a report to a script**
The report uses one saved window and one format. The app computes counts, totals, median views and the leading upload's share before selecting up to six examples. It excludes rows with duplicate IDs, missing titles or invalid views. Period counts can cover different exposure times. The local model receives title cues in rank order, language, channel style and the question. It drafts one to five ideas and develops the first, inspired by the leading title. Structural checks reject incomplete responses, invalid references, numerical claims and selected unsupported language. One retry is allowed. Only report facts remain after a second rejection. Citation checks do not verify causation or the accuracy of narration. Saved text includes references. No upload is performed.

<a id="specialized-tools"></a>

## ابزارهای تخصصی محتوا · Subject-specific tools

برای موضوع دلخواه خودت در «میز تولید» گزینهٔ «پروژهٔ جدید» و سپس «طرح اولیه از موضوع خودم» را انتخاب کن. در «حافظه» می‌توانی حوزه را روی «عمومی» بگذاری. امکانات زیر برای آموزش تخصصی پوکر در دسترس‌اند.

- در «پیشنهادها»، برای ۳۰ بستهٔ درسی فارسی، «متن روایت» زیر عنوان ویدیوی بلند قرار دارد. پیش‌نویس شامل سؤال، مثال، پاسخ و تمرین پایانی است. زمان خواندن با توجه به سرعت گفتار کانال تخمین زده می‌شود.
- تحلیل عنوان‌ها در کنار عبارت‌های مشترک از واژه‌نامهٔ دوزبانهٔ پوکر هم استفاده می‌کند. پیشنهادها را با موضوع و متن واقعی ویدیو تطبیق بده.

For any subject, use **Production → New project → Outline from my topic**. You can set the domain to General in Memory. The following tools are available for poker education.

- In Ideas, the 30 Persian lesson packs include a narration draft for the long video, with a question, examples, an answer, a closing exercise and an estimated reading time.
- Title analysis can use the bilingual poker glossary alongside recurring phrases. Check suggested gaps against the actual video.

<a id="poker-cover"></a>

### طراحی کاور پوکر

۱. در «دستیار هوشمند» ← «کاور» ← «کاور پوکر»، یکی از دو قالب افقی ۱۲۸۰ در ۷۲۰ یا عمودی ۱۰۸۰ در ۱۹۲۰ را انتخاب کن. برای دو اندازه، هر قالب را جداگانه ذخیره کن.

۲. دو کارت اول دست بازیکن‌اند و بقیه کارت‌های زمین هستند. با انتخاب مرحله، جای خالی با کارت نمونه پر می‌شود. کارت‌ها را بررسی کن و با انتخاب خال و رتبه عوض کن. برای ورود مستقیم، در «ورود کد کارت‌ها» مثلاً `AH KH` و `QC 7H 2H` بنویس. حروف H، D، S و C به ترتیب دل، خشت، پیک و گشنیز هستند. کارت تکراری یا زمین ناقص مانع خروجی می‌شود. این ابزار درستی سؤال یا تعداد آوت‌ها را محاسبه نمی‌کند.

۳. روتیتر و تیتر و نام کانال را ویرایش کن. لوگوی PNG با زمینهٔ شفاف جایگزین حروف نشان می‌شود. اگر تصویر لوگو خودش نام دارد، فیلد نام را خالی کن. تصویر می‌تواند PNG، JPG یا WebP تا ۱۲ مگابایت و ۳۲ مگاپیکسل باشد.

۴. «پس‌زمینه و مدل محلی» اختیاری است. می‌توانی تصویر خودت را وارد کنی یا با راه‌انداز مدل‌ها یک پس‌زمینه بسازی. برای اینکه کارت اضافه دیده نشود، در توضیح انگلیسی فقط نور و بافت دلخواه را توصیف کن. طرح زمینه از مرکز برش می‌خورد. کارت‌ها و تیتر را مرورگر روی آن می‌کشد.

۵. خروجی نهایی را با «ذخیرهٔ PNG» بگیر. «ذخیره برای ادامه» فقط متن‌ها، کد کارت‌ها و جهت تصویر را نگه می‌دارد. برای استفادهٔ دوباره بعد از بستن برنامه، فایل‌های تصویری را دوباره انتخاب کن.

**Poker cover in English**

Open **AI assistant → Covers → Poker cover**. Choose a street, set the cards and edit the headline. Use the built-in background, your own artwork or the optional local model. Export landscape and portrait PNGs separately.

Use two hole cards and zero, three, four or five board cards. Example codes are `AH KH` and `QC 7H 2H`. Click a card to change its suit and rank. Check the sample cards added when changing streets. The editor validates the deck and card counts, not the strategy or outs. Set your headline, initials and optional local logo. Artwork accepts PNG, JPG or WebP up to 12 MB and 32 megapixels. The optional SD 1.5 button sends only a background description and orientation to the local renderer. Save each format separately, 1280 × 720 or 1080 × 1920. Saved tasks exclude image files and prompts.

## یک دور تمرین

1. در «تحلیل بازه» منبع و تاریخ را بررسی کن. «چیدمان کارت‌ها» کارت انتخابی را به ابتدای فهرست می‌برد. مقدار نامعلوم با خط تیره و فاصلهٔ ثبت روزها در نمودار با علامت فاصله مشخص می‌شود.
2. در «حافظه» یک نمونهٔ کوتاه از نوشتهٔ خودت و ترجیح لحن وارد کن. لحن و بازخورد جداگانه برای هر کانال ذخیره می‌شوند. در همین بخش می‌توانی حوزه را روی تشخیص خودکار، عمومی یا پوکر بگذاری. «پاک کردن حافظه» یادداشت، نمونه و بازخورد موضوع را پاک می‌کند. ثبت آزمایش و مشاهدات استودیو مستقل می‌ماند.
3. در «پرسش» بنویس «کدام ویدیو بیشترین جذب مشترک را داشت؟». شواهد را زیر پاسخ باز کن. روش بدون مدل بر اساس عبارات و شاخص‌های شناخته‌شده کار می‌کند. برای جست‌وجوی موضوعی، مقایسه بین نمونه‌های تطبیق‌یافته است.
4. در «نظرها» هر نظر را در یک خط بگذار. متن دستی تعداد پاسخ معلوم ندارد. در نمای کلیِ کانال متصل، «نظرها و پاسخ‌ها» فقط با اقدام خودت خواندن از یوتیوب را شروع می‌کند. روی نظرات علامت‌خورده تصمیم انسانی بگیر. هیچ پاسخ یا پیام خودکاری ارسال نمی‌شود.
5. «بازار محتوا» در دمو چهار کانال ساختگی دارد. برای بررسی واقعی از کانال دارای آرشیو عمومی استفاده کن. ابزار روی نمونه‌های موجود کار می‌کند. کانال کوچک در حال رشد باید دست‌کم دو مشاهدهٔ یک روز دور از هم و مشاهده‌ای در سه روز اخیر داشته باشد. رأی دادن فقط روی رتبه‌بندی همین ابزار اثر دارد. امتیاز بالا به‌تنهایی نشانهٔ رقابت واقعی نیست.
6. در «سناریو» موضوع «نور پنجره» و در دو خط «سوژه را کنار پنجره قرار بده.» و «یک بار جای دوربین را عوض کن.» را وارد کن. روایت و صحنه‌ها را باز کن. متن را بررسی کن و به «کاور» بفرست. فایل‌های انتخابی فقط در همین پنل در دسترس‌اند. «ذخیره برای ادامه» متن فرم را در یک جایگاه برای هر کانال نگه می‌دارد. ادامه در همان بازه نمایش داده می‌شود.
7. در «کنترل ویدیو» یک فایل محلی را انتخاب کن. جدول اختیاری ماندگاری باید از همان فایل با ستون‌های `seconds,retention` و مقدار درصدی باشد. هشدارها زمان‌هایی برای بازبینی‌اند. برای مقایسهٔ موسیقی و گفتار، دو ترک مجزا و هم‌زمان در سطح میکس نهایی بده. یک زیرنویس SRT یا VTT وارد کن. «اصلاح و پیشنهاد برش» نسخهٔ جدید می‌سازد. برای هر برش، زمان را انتخاب و فایل عمودی WebM را جدا ذخیره کن. در زمان ضبط صفحه را باز نگه دار. کادر کامل منبع حفظ می‌شود. آخرین کنترل صدا و برش با خودت است.
8. در «برنامهٔ رشد» هدف و زمان هفتگی بده. برنامهٔ ۳۰، ۶۰ و ۹۰روزه ظرفیت کار را نشان می‌دهد. بعد از ساخت، در «نتایج ایده‌ها» پیشنهاد اجراشده را به ویدیوی همان بازه وصل کن. حداقل سه همتای دیگر با قالب یکسان و ۵۰ بازدید برای مقایسه لازم است.
9. «استودیو» برای ثبت دستی تعداد مخاطبان، درآمد، هزینهٔ تبلیغ‌دهنده و هدف‌های درآمدزایی است. مبلغ‌ها باید مربوط به دوره و ارز مشابه باشند. آزمایش دستی فقط وقتی نتیجهٔ قوی نشان می‌دهد که تخصیص تصادفی بوده و فاصله‌های اطمینان هم‌پوشانی نداشته باشند.

<a id="engines"></a>

## استفاده از مدل‌های نصب‌شده

با `tools/optional/Start-Local-Models.cmd` داشبورد اصلی را باز کن. برای امتحان با دادهٔ ساختگی از پوشهٔ پروژه در ترمینال ویندوز `.\tools/optional/Start-Local-Models.cmd --demo` را بزن. خود راه‌انداز هیچ مدلی نصب نمی‌کند و تنظیمات دستگاه را تغییر نمی‌دهد. راه‌انداز عادی هم همچنان کار می‌کند.

- در «دستیار هوشمند» وارد «پرسش» شو و «پیدا کردن مدل محلی» را بزن. انتخاب مدل فقط برای همان جلسه است. روی دکمهٔ انتخاب‌شده دوباره بزن تا خاموش شود. مدل متن برای یک درخواست روی همین رایانه اجرا می‌شود و ممکن است بارگیری آن زمان ببرد. هر بار یک مدل را اجرا کن.
- «تطبیق معنایی» برای پرسش، نظرها و بازار محتواست. BGE انگلیسی است. موضوع‌های فارسی شناخته‌شده با واژه‌نامهٔ محدود به انگلیسی نگاشت می‌شوند. اگر برای یک عبارت پوشش کافی نباشد، مقایسهٔ واژه‌ای همچنان کار می‌کند. عنوان‌های برترِ تا ۱۲۷ ویدیو یا تا ۱۲۸ درخواست مخاطب با مدل بررسی می‌شوند. مقایسهٔ واژه‌ای بر کل فهرست گزارش اجرا می‌شود.
- در «بازار محتوا»، مدل BGE حداکثر ۳۸۳ عنوان از ۳۰۰ کانال را می‌سنجد. پیشنهادهای بدون تطبیق لفظی در «کشف معنایی» آمده‌اند. شباهت عددی احتمال رقابت نیست. تأیید و رد پیشنهاد با خودت است. این پیشنهادها در شمارش ترندها لحاظ نمی‌شوند.
- در «پرسش»، اعداد مربوط به عملکرد از گزارش محاسبه می‌شوند. تعداد مقایسه‌ها و ارجاع به ردیف منتخب مشخص است. متن مدل تنها پیشنهاد است. کد برخی ادعاهای بدون پشتوانه و شمارهٔ ارجاع نامعتبر را رد می‌کند. درستی هر جمله را تضمین نمی‌کند.
- در «کاور»، «پس‌زمینه با مدل محلی» را باز کن، توضیح انگلیسی بده و «ساخت با SD 1.5» را بزن. اگر مدل آماده نباشد، کاورهای دستی همچنان در دسترس‌اند. SD 1.5 از کارت گرافیک استفاده می‌کند و پیش‌نمایش موقت است.
- از `Alt + J` برای جست‌وجوی عنوان‌ها و رفتن به قسمت موردنظر استفاده کن. کلیدهای جهت، Enter و Escape در فهرست کار می‌کنند. با اولین Tab پیوند پرش به محتوا در دسترس است.

## بررسی نصب و دسترس‌پذیری

در ویندوز دستور `.\tools/optional/Start-Local-Models.cmd --self-test` و در محیط دارای Python 3.11 یا جدیدتر دستور `python3 -B tests/check_portable.py` خود برنامه و گزارش نمونه را در پوشهٔ موقت می‌آزمایند. در macOS یا Linux می‌توانی از `sh tools/start-local.sh --check` برای همین آزمون و از `sh tools/start-local.sh --demo` برای دمو استفاده کنی. نتیجه متعلق به سیستم‌عامل اجراکننده است. آزمون ویندوز سازگاری سیستم‌های دیگر را ثابت نمی‌کند.

در دستیار با Tab وارد گروه ابزارها شو. با فلش‌ها روی ابزارها حرکت کن. Home و End به اولین یا آخرین ابزار می‌روند. با Enter ابزار را باز کن و با Tab وارد محتوایش شو. Escape ابتدا فهرست باز و سپس پنجرهٔ دستیار را می‌بندد.

در «سلامت و پشتیبان» دکمهٔ «بررسی این دستگاه» را بزن. برای جزئیات، [راهنمای حریم خصوصی](PRIVACY.fa.md) را ببین.

## محدودیت‌ها و حریم خصوصی

- داده در مسیر خصوصی قبلی باقی می‌ماند. برای تغییر مسیر از `UCA_HOME` استفاده کن. [راهنمای ارتقا](#upgrading) را ببین. اطلاعات محرمانه را در یادداشت یا سناریو وارد نکن.
- برای تکمیل نمودار و پیش‌بینی فقط تاریخ‌های جاافتادهٔ گزارش هم‌منبع از همان کانال با نسخهٔ سازگار بررسی می‌شوند. گزارش اصلی تغییر نمی‌کند. داده‌های متناقض وارد نمی‌شوند. برآورد ۳۰روزه به ۱۴ روز متوالی جذب و ریزش نیاز دارد و تکرار الگوی قبلی را فرض می‌کند.
- درخواست‌ها از مسیرهای خواندنی قبلی انجام می‌شوند. محدودیت اختیاری تعداد درخواست از زمان فعال‌سازی روی همهٔ پروفایل‌های این پوشه اعمال می‌شود. شمارش، برآورد مصرف رسمی سرویس نیست. سرور و پایشگر قدیمی این محدودیت جدید را نمی‌شناسند. بازیابی دریافت ناتمام، همان تنظیمات را از ابتدای گزارش و پس از تأیید کاربر اجرا می‌کند. در بازهٔ شناور تاریخ‌ها ممکن است تغییر کنند.
- «سلامت و پشتیبان» وضعیت پایشگر را می‌خواند. اعلان مرورگر فقط با اجازه و تا زمان حضور در پنل فعال است. مجوز سیستم ممکن است جلوی نمایش را بگیرد. گزارش‌ها ۱، ۷ و ۳۰ روز منتهی به تاریخ گزارش هستند. فاصله‌های ناقص به صفر تبدیل نمی‌شوند.
- فایل تا یک ساعت پشتیبانی می‌شود. سقف رونویسی ۶۴۰ مگابایت و سقف بررسی بلندی صدا ۹۶ مگابایت است. برای فایل بزرگ‌تر یا کدک ناسازگار، خروجی صوتی بگیر. ضبط عمودی برای هر برش نیم تا ۹۰ ثانیه است. این ابزار تضمینی برای رعایت ضوابط پلتفرم یا مجوز محتوا صادر نمی‌کند.
- فایل‌های مدل را جداگانه در `models/whisper-large-v3-turbo` زیر پوشهٔ خصوصی قرار بده و `tools/optional/Start-Local-Models.cmd` را اجرا کن. هنگام استفاده در پرسش، فقط نمونه‌های ابتدا، میانه و پایان برای مدل نویسندهٔ محلی انتخاب می‌شوند. مقایسه محدود به ویدیوهای هم‌قالب همان گزارش با اختلاف مدت حداکثر ۲۵ درصد است. اختلاف آمار به‌تنهایی علت را روشن نمی‌کند.

<a id="backups"></a>

## پشتیبان و انتقال · Backups and transfer

On Windows, automatic encrypted backups are optional. Restoring one requires the same Windows account on the same device. Keep a separate copy of your media and studio projects. For another device, use the transfer workflow below. Protect transfer ZIP files as private data because they are unencrypted.

پشتیبان خودکار پیش‌فرض خاموش است. روی ویندوز، بعد از فعال‌سازی و هنگام اجرای داشبورد عادی یا پایشگر به‌روز، حداکثر یک بار در ۲۴ ساعت و تا سقف ۳۰ فایل ساخته می‌شود. زیرپوشهٔ `protected` در پروفایل را ببین. بازیابی به حساب ویندوز همین دستگاه وابسته است. گزارش‌های فعال، پروفایل، یادداشت‌ها، ایده‌ها و اطلاعات انتخابی کاری منتقل می‌شوند. کلیدها، مجوزها، زمان‌بندی‌ها، تاریخچهٔ نظارت و رسانه‌ها در این بسته نیستند. محدودیت مجموع فایل‌های ورودی ۶۴ مگابایت است.

```text
python -B tools/maintenance.py backup channel-slug
python -B tools/maintenance.py restore fresh-slug "path-to-backup.uca"
python -B tools/maintenance.py export channel-slug "../private-export.zip"
python -B tools/maintenance.py import fresh-slug "../private-export.zip"
```

برای انتقال فقط از فایل ساخته‌شده توسط خودت استفاده کن. ZIP انتقال بین دستگاه‌ها **رمزگذاری نشده** و شامل گزارش‌های خصوصی است. خارج از پوشهٔ پروژه در محل امن نگهش دار. مقصد باید پروفایل تازه باشد. برنامه روی پروفایل قبلی نمی‌نویسد.

## Installation and optional engines

Use Python 3.11 or newer. Run `python -B tools/uca.py --version`, `python -B tools/uca.py demo` or `python -B tools/uca.py serve`. From the project root, use `python -B tools/agent.py --help` for the full CLI. `tools/optional/Install-Local.cmd` and `python -B tools/local_release.py install DESTINATION` install a separate version directory without changing the existing version, account or data. Point `UCA_HOME` at the previous private directory when moving between prefixes. Close running writers first. Switching back means starting the older folder with the same data location after testing a separate restore.

The installer does not run a package manager or download models. UTC works without additional packages. For other time zones on Windows, run `python -m pip install -r tools/requirements.txt` from the project root if needed. On other platforms `sh tools/start-local.sh` is an experimental launcher. Windows DPAPI credential storage and protected backups require Windows. Local analysis works without linking a Google account.

- Ollama is optional and limited to installed models on `127.0.0.1:11434`. The app requests no downloads. Open-ended suggestions are drafts. It checks citation IDs, unsupported numerals and selected claim patterns. Metric comparisons use the report and surface the first six examples after ranking.
- The opt-in Windows launcher sets process-only defaults for existing trusted installations of Stability Matrix and the LM Studio llama.cpp backend. Only run this launcher if you trust these local installations. Paths can be specified by the operator in the launch environment. No browser-supplied executable paths are accepted. Start with `tools/optional/Start-Local-Models.cmd --check` to see detected assets. Detection does not verify inference.
- `UCA_MODEL_PYTHON` should point to a Python with torch, safetensors, transformers and Pillow. BGE small EN v1.5 uses config, vocabulary and safetensors in `models/bge-small-en-v1.5` under the private directory or an existing unsloth or BAAI Hugging Face snapshot. A separate `--benchmark` launcher mode compares sixteen fixed test cases. The Persian bridge maps selected words to English. It is not a Persian language model. Results on this small sample do not estimate general accuracy.
- `UCA_LLAMA_SERVER`, `UCA_LLAMA_VENDOR` and `UCA_QWEN` identify a trusted offline llama.cpp server, its optional binary directory and Qwen3.6-27B-Q4_K_M.gguf. A fresh loopback process handles one text request. It uses a temporary in-memory key, no UI, no tools, an 8192-token context and an automatic shutdown on success or error. Large prompts can exceed the context. Model loading is memory-intensive.
- `UCA_COMFY_ROOT` selects the local ComfyUI core with no server or custom nodes. `UCA_CHECKPOINT` selects local SD 1.5 safetensors. The isolated renderer uses a CUDA GPU with at least 5 GiB free and returns a 768 × 448 or 448 × 768 background in memory. The optional CLI check accepts `--comfy` when these environment variables are set.
- Use `tools/optional/Start-Local-Models.cmd` with `UCA_MODEL_PYTHON` pointing to an existing trusted Python 3.11+ environment with NumPy, Torch, Transformers and Safetensors. Tested with Torch 2.11 and Transformers 5.7 on CUDA. Turbo chooses CPU if CUDA is unavailable.
- Keep a local copy of `openai/whisper-large-v3-turbo` under `models/whisper-large-v3-turbo` in the private data directory or set `UCA_WHISPER_DIR` to an absolute, non-linked model folder. Copy model.safetensors, config.json, generation_config.json, preprocessor_config.json, tokenizer.json, tokenizer_config.json, vocab.json, merges.txt, special_tokens_map.json, added_tokens.json and normalizer.json from the same revision. The worker verifies the weights against SHA-256 `542566a422ae4f3fd23f1ba11add198fca01bbf82e66e6a2857b3f608b1eb9d1` on startup.
- Transcription decodes up to 640 MiB and 60 minutes using the browser, subject to codec and memory limits. Level checks accept up to 96 MiB. For larger sources, use a separate audio export. The browser sends mono 16 kHz PCM in short batches over loopback. Stop takes effect after the current batch. The app can also use a local FFmpeg Whisper filter with `models/ggml-whisper.bin` if Turbo is absent.
- Review names, subject-specific terms, numbers and timings near joins before export. Opening analysis covers cues starting before ten seconds. Comparison uses the same report and video format within 25% of the selected duration. Excerpts for the local writer require Use in Ask. The app does not save the selected link to the report.
- Image backgrounds optionally use an installed Python Stable Diffusion pipeline with torch, transformers, diffusers and safetensors available in isolated Python, plus a trusted, standalone `models/cover` directory. No custom Python code, symlinks or pickle-based weights are accepted in that directory. The offline child uses only the prompt typed into the cover panel. Manual covers and previews are independent of this engine.
- The models are not bundled. The app does not download them. For model-specific testing use local, trusted weights you have permission to use. Check storage and available RAM first.

## Content memory and retention

1. In Media check, transcribe media or open timed captions. Select the matching upload and analyze the opening. In Persian poker mode, check the exact occurrences you want to replace. Changes affect the editor only. Undo restores the previous text until the next edit, file change or session reset. In Memory, enter one pair such as `تکزاس = تگزاس` per line. Saving replaces the custom list.
2. Save a reviewed transcript against the exact upload. The app checks duration and membership. Only you can verify the edit. The private file `story-memory.json` in the channel directory holds added text with cue starts, reserved topics and custom terms. It has a separate revision. Removing a copy reveals any previous archived captions. Keep a separate copy of this file if migrating. Clearing notes and feedback is independent.
3. Use Memory to search or reserve topics. Titles and captions are deduplicated by upload ID across channel reports. Search includes profile topics and feedback. Matching uses literal phrases and shared normalized terms. Similar meanings with different wording can escape detection.
4. Compare Shorts and long videos separately. Only the selected period supplies metrics. Pairs need timed openings, known publication dates through the period end, both metrics, 30 or more views each and durations within a factor of 1.25. The highest-viewed eligible leader is paired with the lower performer with the widest average-viewed gap. Both metrics must agree. Release age, topic and distribution may differ.
5. Average viewed applies to the whole upload. The curve must match the upload, channel, dates and duration. Legacy curves need an exact saved report match. Drops use the existing sustained decline detector. Displayed lines start within the interval. Replays can exceed 100%. Cue words only approximate questions, examples and exercises.
6. Draft in channel style prepares a question and enables channel excerpts for local creative briefs. Choose the installed text model and submit. The model receives short opening and closing examples, a possible comparison, topics to avoid and an experiment. A lexical check rejects close repeats and extended copying. Review educational content and timing before use. This feature does not fine-tune weights, upload data or refresh YouTube.

## راهنمای حافظهٔ محتوا

در «کنترل ویدیو» متن را باز کن، ویدیوی متناظر را انتخاب کن و تحلیل را اجرا کن. پیشنهادهای واژه‌نامه را با صدا بسنج. هر جایگزینی با انتخاب خودت انجام می‌شود و می‌توانی آخرین تغییر را پیش از ویرایش بعدی برگردانی. ذخیره در حافظه جداست. متن ذخیره‌شده بر نسخهٔ آرشیو اولویت دارد. حذف نسخهٔ حافظه، متن آرشیو را دوباره در دسترس می‌گذارد.

در «حافظه» برای افزودن واژه از قالب «تکزاس = تگزاس» استفاده کن. از عنوان‌ها، متن‌ها و موضوع‌های رزروشده برای یافتن تکرار استفاده می‌شود. تشابه معنایی بدون واژهٔ مشترک ممکن است پیدا نشود. واژه‌ها، موضوع‌های رزروی و متن‌های ذخیره‌شده در فایل خصوصی `story-memory.json` هستند و هنگام جابه‌جایی باید جداگانه منتقل شوند.

مقایسه فقط در بازهٔ انتخابی و بین ویدیوهای هم‌قالب انجام می‌شود. هر نمونه باید دست‌کم ۳۰ بازدید، زمان انتشار معتبر، شروع زمان‌دار و هر دو شاخص بازدید و میانگین مشاهده را داشته باشد. مدت نمونهٔ بلندتر حداکثر ۱٫۲۵ برابر کوتاه‌تر است. ابتدا پربازدیدترین نمونه‌ای انتخاب می‌شود که هر دو شاخص آن بالاتر باشد، سپس نمونه‌ای که بیشترین اختلاف درصد مشاهده را با آن دارد. از مقایسه نمی‌شود دربارهٔ علت اختلاف نتیجه گرفت. نمودار لحظه‌ای فقط برای ویدیوی هم‌بازه با مدت منطبق نشان داده می‌شود.

«سناریو با سبک کانال» گزینهٔ استفاده از حافظه را برای پرسش آماده می‌کند. پس از انتخاب مدل محلی و ارسال سؤال، از شروع و پایان روایت‌ها و موضوعات قبلی به عنوان نمونه استفاده می‌شود. پیشنهادها و دقت آموزشی متن به بازبینی نیاز دارند. وزن‌های مدل تغییر نمی‌کنند.

## Local development

The entry point imports `ultimate_channel_agent.cli.main` from the skill’s `scripts` directory. Assistant operations are handled by `assistant_lab.py`. `channel_lab.py` handles reporting, `market.py` compares stored public samples, `craft.py` generates scripts, `quality.py` handles measurements, and the package module `maintenance.py` handles local controls. Main-mode UI modules are in `assets/assistant*.js` and `assets/assistant.css`. Never load a third-party script in the dashboard. Use the existing local request helper, channel guard and revision checks. Do not mount writable features in rehearsal.

An optional `topics-v1.json` alongside the profile can add single-concept aliases to the market and cover checks. Use the actual channel ID in the private file.

```json
{"version":1,"channel":"YOUR_CHANNEL_ID","groups":[["lens","optics"],["نور","روشنایی"]]}
```

Run the checks from the development project. The installed distribution excludes test fixtures and private workspace data.

```text
python -B -m unittest discover -s tests -v
python -B tests/test_v2_scale.py
python -B tests/check_optional_engines.py
python -B tests/check_local_profile.py channel-slug topic
node tests/ui-assistant.cjs
node tests/ui-poker-cover.cjs
node tests/ui-release.cjs
python -B tools/local_release.py verify
```

The optional engine checker reports local availability only by default. Choose a local Ollama name with `--text` or `--embeddings` for sample inference. Choose `--cover` to validate image dimensions. A separate `--voice sample.wav --expected "known phrase" --lang en` checks a known mono 16 kHz, 16-bit local sample. Test prompts are independent of channel data.

Browser tests require Playwright, a local Chromium browser, FFmpeg and ffprobe. The profile smoke check uses existing local reports and rejects writes and API calls. Only add reviewed source paths to `tools/release-files.txt`. `python -B tools/local_release.py bundle ../local-code.zip` creates an offline code archive at a new path. No upload or publication step is provided.
