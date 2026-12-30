# استودیوی محتوا · Content studio

[راهنمای پنل](GUIDE.fa.md) · [English quick start](#english-quick-start) · [User guide](GUIDE.md)

## اولین ویدیو

از «میز تولید» وارد «استودیوی محتوا» شو. برای اولین آزمایش می‌توانی موضوع خودت یا یکی از نمونه‌ها مثل معرفی کفش یا شنیدن فعال را انتخاب کنی. برای نوشتن با الگو نیازی به کانال یا کلید API نداری. نسخه‌های استودیو جدا از کارت‌های میز تولید ذخیره می‌شوند.

1. **ایده**. از پیشنهادهای روز، موضوع دلخواه یا یک کارت میز تولید شروع کن. ایده‌ها از پنجرهٔ آماری انتخابی، آخرین پایش محلی و موضوع‌های پروفایل می‌آیند. هر روز بین موارد موجود جابه‌جا می‌شوند. آمار زنده یا پیش‌بینی موفقیت نیستند. دو نکتهٔ واقعی بده و زبان را انتخاب کن. روش اولیه یک قالب آفلاین است. برای نگارش با مدل، Qwen نصب‌شده را از «روش نگارش» انتخاب کن. اگر Gemini را در مرکز هوش مصنوعی وصل کرده‌ای، فقط پس از پیش‌نمایش و تأیید متن فراخوانی می‌شود و می‌تواند سهمیه مصرف کند. GPT در استودیو انتخاب نمی‌شود. تنظیمات بخش‌های دیگر تغییری نکرده‌اند.
2. **سناریو و تصویر**. متن هر صحنه، گفتار و یادداشت تدوین را بازبینی کن. طرح را انتخاب کن یا برای هر صحنه عکس JPEG، PNG یا WebP خودت را وارد کن. طرح‌ها گرافیک‌های برنامه‌ریزی‌شده هستند. یادداشت نما به تصویری فوتورئال تبدیل نمی‌شود. متن روی تصویر را کوتاه نگه دار. زمان هر صحنه بین ۱ تا ۴۵ ثانیه و تعداد صحنه‌ها تا ۱۲ است.
3. **صدا و کاور**. عنوان، متن کاور، توضیحات و برچسب‌ها را ویرایش کن. از صدای ضبط‌شدهٔ خودت (۱ تا ۱۲۰ ثانیه)، خروجی بی‌صدا یا صدای نصب‌شده استفاده کن. فایل ورودی در مرورگر به مونو تبدیل می‌شود. در حالت بی‌صدا فقط متن تصویر روی ویدیو دیده می‌شود. در حالت ضبط‌شده زمان صحنه‌ها نسبت به طول صدای کامل تنظیم می‌شود. زیرنویس از متن گفتار ساخته می‌شود. قبل از استفاده تطابق آن را با ضبط بررسی کن.
4. **خروجی**. FFmpeg در PATH با libx264 و zoompan لازم است. خروجی H.264 در ۲۴ فریم، قاب عمودی ۷۲۰ در ۱۲۸۰ یا افقی ۱۲۸۰ در ۷۲۰، حداکثر ۵ دقیقه است. پروژه و تصاویر با هم باید در محدودیت ۸ مگابایتی درخواست محلی جا شوند. فایل MP4، کاور JPEG، تصاویر، استوری‌بورد JSON، زیرنویس SRT و در صورت وجود صدا WAV را جداگانه بردار. هر ذخیره یا ساخت یک نسخهٔ جدید در مسیر خصوصی `channels/<slug>/content-studio` می‌سازد. نسخه‌ها ممکن است شامل صدای ورودی و عکس‌ها باشند. از آن‌ها مثل سایر داده‌های خصوصی کانال محافظت کن. پشتیبان کارت‌های میز تولید شامل این پوشه نیست.

## استودیوی گویندگی

در «صدا و کاور» گوینده، لحن و سرعت را انتخاب کن. «پیش‌شنوی صحنه» را روی بخش موردنظر بگذار و «شنیدن صدا» را بزن. برای گفت‌وگو، صدای هر صحنه را با «صدای این صحنه» تغییر بده. پیش‌شنوی گوینده تا ۲۰ ثانیه و پیش‌شنوی میکس تا ۱۲ ثانیه است. قبل از رندر، تلفظ اسم‌ها و اصطلاحات را گوش کن. اگر کلمه‌ای درست خوانده نشد اعراب‌گذاری یا جمله را اصلاح کن.

- فارسی با رضا، امیر و مانا، انگلیسی و سوئدی هر کدام با دو صدا اجرا می‌شوند. انتخاب زبان محتوا در مرحلهٔ «ایده» است.
- لحن‌های آموزشی، تبلیغاتی، هیجانی و داستانی با سرعت، مکث، زیر و بمی و تغییرات ریتم ساخته می‌شوند. می‌توانی سرعت را بین ۸۰ تا ۱۲۰ درصد تنظیم کنی. پیش‌شنوی و رندر دو اجرای جداگانه‌اند و ممکن است اندکی با هم فرق کنند.
- «زیرنویس کلمه‌به‌کلمه» در خروجی متحرک واژهٔ جاری را روشن می‌کند. در حالت کلاسیک یک واژه روی تصویر می‌آید. زیرنویس جمله‌ها در subtitles.srt و زیرنویس واژه‌ها در words.srt است. زمان‌های داخل storyboard.json برحسب میلی‌ثانیه از ابتدای همان نما هستند. زمان واژه‌ها از واج‌های مدل خوانده می‌شود. در صورت ادغام واژه یا بازکردن عدد، زمان‌بندی تقریبی با aligned=false مشخص می‌شود.
- مدت‌زمان گفتار، طول خودکار نماها و مکث شمارش معکوس سه‌ثانیه‌ای کارگردان را تنظیم می‌کند. در پروژهٔ دستی، زمان تعیین‌شدهٔ کاربر حداقل طول نماست. «کم‌شدن خودکار هنگام گفتار» را در پنل موسیقی روشن نگه دار تا موسیقی موقع حرف زدن آرام‌تر شود.
- صدای ضبط‌شده، بی‌صدا و صداهای قدیمی انگلیسی همچنان قابل انتخاب هستند. تنظیم لحن و زمان‌بندی واژه‌ها برای صداهای عصبی نصب‌شده است. برای ساخت با کارگردان، از «گوینده، قاب و تصویر اختیاری» هم می‌توانی گوینده و لحن را تعیین کنی.

## کارگردان هوشمند محلی

برای استفاده از کارگردان محلی، [راه‌انداز مدل‌های نصب‌شده](GUIDE.fa.md#optional-tools) را اجرا کن. در «استودیوی محتوا» یک موضوع بنویس و «ساخت ویدیو با Qwen» را بزن. برای بازبینی سناریو قبل از رندر، تیک بازبینی را فعال کن. انتخاب نویسندهٔ بخش دستی روی کارگردان اثر ندارد. می‌توانی زبان و قاب را انتخاب کنی، برای معرفی محصول تصویر خودت را وارد کنی یا جزئیات واقعی موضوع را در دو فیلد نکته بنویسی.

مدل محلی Qwen متن و فهرست نماها را پیشنهاد و بازنویسی می‌کند. استودیو از تصویرهای برداری، چیدمان متن، نمودارها و عکس اختیاری کاربر استفاده می‌کند. اگر محصولی معرفی می‌کنی، تصویر را با ویژگی‌های واقعی آن تطبیق بده. قبل از رندر، طول متن و زمان، تکرار زیرنویس، ساختار لایه‌ها و حدود فایل بررسی می‌شوند. درستی ادعاها و جزئیات تصویر را خودت بازبینی کن.

اگر صدای محلی زبان انتخابی نصب نباشد، ویدیو با موسیقی، افکت و متن ساخته می‌شود. در «صدا و کاور» می‌توانی صدای ضبط‌شده را اضافه کنی. ویدیوی رندرشده در نسخه‌های محلی کانال ذخیره می‌شود. کارگردان مجوز آپلود ندارد.

## موسیقی و افکت‌ها

در «صدا و کاور» صدای گوینده و موسیقی را جداگانه تنظیم کن. در نسخه‌های قدیمی موسیقی و افکت‌ها تا زمان فعال‌سازی خاموش می‌مانند. برای میکس محلی به Node.js و FFmpeg در PATH نیاز داری. موتور صدا از مدل، API یا نمونه‌های صوتی اینترنتی استفاده نمی‌کند.

- «آهنگ‌سازی روی دستگاه» با پنج سبک معمایی، آرام، شاد و آموزشی، پرانرژی و سینمایی کار می‌کند. «ساخت ملودی دیگر» تنظیم تازه‌ای می‌سازد. شمارهٔ تنظیم در پروژه ذخیره می‌شود.
- «کتابخانهٔ محلی» برای فایلی است که اجازهٔ استفاده از آن را داری. قطعه‌ای بین ۱ تا ۳۰۰ ثانیه و حداکثر ۸۰ مگابایت انتخاب کن. مرورگر فایل را می‌خواند و نسخهٔ استریو را در پوشهٔ خصوصی همین کانال ذخیره می‌کند. برای جابه‌جایی پروژه کتابخانهٔ کانال را هم نگه دار. زمان شروع قطعه را به ثانیه مشخص کن. با تکرار نرم، دو سر قطعه در هم محو می‌شوند.
- در «سناریو و تصویر»، «صدای این صحنه» را برای حس موسیقی ساخته‌شده و افکت صحنه باز کن. در «لایه‌ها و زمان‌بندی» افکت صوتی هر لایه مستقل است. «خودکار» از زمان حرکت، ورق‌خوردن، تیک تأیید و شمارش معکوس استفاده می‌کند.
- در «صدا و کاور» افکت‌ها را فعال کن. بلندی موسیقی و افکت‌ها را جدا تنظیم کن. اگر «کاهش خودکار» روشن باشد، موسیقی در زمان گفتار پایین می‌آید. برای شنیدن حداکثر ۱۲ ثانیه از میکس، صحنهٔ شروع را انتخاب کن. در خروجی، mix.wav میکس استریو و narration.wav صدای گویندهٔ جداگانه است. پیش‌شنوی و رندر چیزی منتشر نمی‌کنند.

## حرکت و انیمیشن محلی

وقتی بخش «لایه‌ها و زمان‌بندی» باز است، روی لایه در پیش‌نمایش بزن و آن را بکش. برای لایه‌ای که قبلاً نقطهٔ حرکت دارد، کشیدن در زمان جدید یک نقطهٔ دیگر در همان لحظه ثبت می‌کند. کنترل «تأثیر دوربین» را برای نوشته‌های ثابت روی صفر بگذار.

در «سناریو و تصویر» یک صحنه و حالت «انیمیشن محلی» را انتخاب کن. برای لیست یا مقایسه، موارد کوتاه را با علامت | از هم جدا کن. برای نمایش عدد از طرح «آمار» و برای طراحی دستی از «چیدمان آزاد» استفاده کن. عکس صحنه در حالت آزاد پس‌زمینه است. برای حرکت مستقل عکس یا لوگو، از «لایه‌ها و زمان‌بندی» گزینهٔ «+ تصویر» را بزن. PNG شفاف پشتیبانی می‌شود. در حالت کلاسیک تنظیمات حرکت حفظ می‌شوند.

موقعیت اولیه و زمان ورود و خروج را تنظیم کن. نوار پیش‌نمایش را مثلاً تا ۶۰٪ ببر، یک نقطهٔ حرکت اضافه کن و جای لایه، چرخش یا اندازهٔ آن را تغییر بده. برای ویرایش نقطهٔ قبلی روی درصد آن بزن. زمان هر نقطه نسبت به مدت همان صحنه است. پیش‌نمایش بی‌صدا است. زمان‌بندی نهایی با صدای ضبط‌شده یا ساخته‌شده روی دستگاه تطبیق داده می‌شود. در هر صحنه تا ۳۲ لایه و برای هر لایه تا ۳۲ نقطه می‌توانی تعریف کنی. ویدیو با ۲۴ فریم در ثانیه ساخته می‌شود.

برای نصب آفلاین روی سیستم دیگر، علاوه بر FFmpeg به Node.js و بستهٔ بومی Canvas سازگار با همان سیستم نیاز داری. مسیرها پایین‌تر آمده‌اند. فایل‌های اجرایی و فونت خصوصی در بستهٔ کد قرار ندارند.

## صدای فارسی روی ویندوز

برای استفاده از مدل‌های محلی اختیاری، می‌توانی به جای اجرای عادی، برنامه را با [راه‌انداز مدل‌های محلی](GUIDE.fa.md#optional-tools) باز کنی. با شناسایی مدل سازگار، گزینهٔ ساخت عکس محلی در بخش‌های صحنه و کاور فعال می‌شود. برای ساخت پس‌زمینه، راهنمای نما یا توصیف کاور را ترجیحاً انگلیسی بنویس و دکمهٔ ساخت تصویر را بزن. نتیجه را پیش از ساخت ویدیو بررسی کن. بارگذاری مدل ممکن است چند دقیقه طول بکشد. این اجراکننده برای نصب‌های مورد اعتماد خودت است.

نصب اولیهٔ اختیاری با [نصب‌کنندهٔ صدا](../tools/optional/Install-Voice.cmd) ابزارها را از PyPI و حدود ۳۹۶ مگابایت مدل را از Hugging Face دریافت می‌کند. مدل‌ها در پوشهٔ خصوصی studio-voice هستند و داخل بستهٔ ویندوز قرار نمی‌گیرند. فایل متفاوت موجود بازنویسی نمی‌شود. پس از نصب، استودیو را دوباره باز کن. هیچ متن یا دادهٔ کانالی برای ساخت صدا از دستگاه خارج نمی‌شود.

### منابع صدا

- [Piper](https://github.com/OHF-Voice/piper1-gpl) · [امیر](https://huggingface.co/rhasspy/piper-voices/blob/main/fa/fa_IR/amir/medium/MODEL_CARD) · [مانا، Mahta Fetrat](https://huggingface.co/MahtaFetrat/Mana-Persian-Piper) · [رضا، Reza Hedayatfar و Ibrahim Walk](https://huggingface.co/rhasspy/piper-voices/blob/main/fa/fa_IR/reza_ibrahim/medium/MODEL_CARD)
- [LibriTTS-R، گویندگان ۰ و ۵](https://huggingface.co/rhasspy/piper-voices/blob/main/en/en_US/libritts_r/medium/MODEL_CARD) · [NST](https://huggingface.co/rhasspy/piper-voices/blob/main/sv/sv_SE/nst/medium/MODEL_CARD) · [Alma، yeagersthlm](https://huggingface.co/rhasspy/piper-voices/blob/main/sv/sv_SE/alma/medium/MODEL_CARD) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

پیش از بازتوزیع هر مدل، مجوز مربوط به همان مدل و دادهٔ آموزشی را بررسی کن.

<a id="upload"></a>

## ارسال اختیاری به یوتیوب

اتصال آمار فقط‌خواندنی است. با انتخاب خروجی، هیچ فایلی ارسال نمی‌شود. برای ارسال، کانال متصل، تنظیمات OAuth نوع Desktop و YouTube Data API لازم است. مخاطب کودک، وضعیت محتوای مصنوعی واقع‌نما، نمایش و زمان را مشخص کن. حالت اولیه خصوصی است. زمان برنامه‌ریزی را به وقت دستگاه وارد کن و در بازبینی، نام، شناسهٔ کانال و زمان UTC را کنترل کن.

بعد از تأیید صریح، پنجرهٔ گوگل مجوز جداگانهٔ youtube.upload و youtube.readonly می‌خواهد. کد مجوز آپلود را روی دیسک ذخیره نمی‌کند. اگر کانال دیگری انتخاب شود، ویدیو ارسال نمی‌شود. آپلود از نوع multipart با سقف محلی ۱۰۰ مگابایت است. زمان‌بندی با ویدیوی خصوصی و publishAt در یوتیوب ثبت می‌شود. عنوان، توضیحات، زبان، برچسب‌ها و گزینه‌های بررسی‌شده به همراه MP4 ارسال می‌شوند. در صورت انتخاب، کاور جداگانه ارسال می‌شود. زیرنویس خودکار آپلود نمی‌شود. برای شورت، انتخاب فریم در خود یوتیوب ممکن است لازم باشد.

اگر شناسهٔ ویدیو دریافت شد، نتیجهٔ پردازش، کاور و زمان‌بندی نهایی را در YouTube Studio کنترل کن. امکان دارد یوتیوب پروژه‌های تأییدنشده را خصوصی نگه دارد. پس از قطع ارتباط وسط ارسال، استودیو برای پیشگیری از آپلود تکراری همان نسخه را دوباره نمی‌فرستد. اول وضعیت را در YouTube Studio بررسی کن. سطح دسترسی و سهمیهٔ واقعی به تنظیمات حساب گوگل وابسته است.

## English quick start

Open **Production → Content studio**. Choose a saved project, local suggestion or sample. Supply two details. Use the offline template, a local model, or a separately approved Gemini request. Edit each scene, choose a graphic or photo, add voice, review metadata and render locally. This creates a graphic video with animated framing. The renderer does not synthesize footage from shot notes. FFmpeg is required.

The optional [voice installer](../tools/optional/Install-Voice.cmd) downloads Piper and seven voice profiles into private storage. In Voice & cover, choose a narrator, tone and speed. Preview one scene, or assign a different speaker per scene. Neural narration can highlight the current word and export words.srt alongside sentence captions. Word intervals are derived from phoneme durations, with approximate groups marked aligned=false. The four styles are prosody settings. Speech inference and mixing stay local.

Save each draft explicitly. Downloads include video, cover, storyboard, scene images, captions and optional audio. The private studio folder is separate from Production backups.

### Local AI Director

Use the [local models launcher](GUIDE.md#optional-tools) with existing trusted Qwen 3.6 27B and llama.cpp files, the local motion runtime, Node and FFmpeg. Enter a topic and choose Create with Qwen. Optionally add verified details, a subject photo or check Review shots before rendering. The director always uses the private loopback runner, regardless of the manual writer selection. It runs two Qwen passes and assembles editable graphics and per-scene audio cues. The built-in shoe, flush draw and conversation illustrations are examples. Other subjects can use text, numbers, comparison and photo layouts. Automatic checks cover structure, duration and some copy problems. Verify claims and visuals before publication. Without a local voice for the selected language the render uses captions, effects and music. No publication is triggered.

### Music and effects

Use Voice & cover to enable an offline instrumental score or import your own licensed file into this channel's private music library. Local mixing requires Node.js and FFmpeg on PATH. The score uses oscillators, seeded patterns, synthesized percussion and scene cues. Select a style and choose New melody for a different arrangement. The saved variation reproduces the same mix with the same project and runtime.

Import browser-decodable audio lasting 1–300 seconds, up to 80 MB. Import saves a separate stereo PCM copy under the channel's content-studio/music directory. Keep that folder with the projects that reference it. Select a start offset and optionally loop with a crossfade. In Storyboard select the score mood and a scene cue. Animated layers also support individual sounds. Enable effects, adjust levels or speech ducking and preview up to 12 seconds from a selected scene. The stereo mix.wav is exported alongside the video and any dry narration.wav. No remote music requests or model inference are involved in this mix.

### Motion and layers

With Layers & timing expanded, drag a visible layer in the preview to reposition it. After adding the first keyframe, dragging at a new time adds another keyframe. Set camera influence to zero for a screen-fixed label.

In Storyboard choose Local motion. Pick Spotlight, Steps, Comparison, Statistic, Quote or Free layout. Separate short items with |. Add an independent PNG/JPEG image, text or shape under Layers & timing. Set its starting pose, scrub the scene, add a keyframe and change its position, scale or angle. Keyframe times are percentages of that scene. Scrub or play the silent preview. The final render uses the audio timing. The classic mode keeps existing motion settings for later editing.

Offline setup for another installation requires FFmpeg and Node.js on PATH. The tested configuration uses Node 22, @napi-rs/canvas 0.1.100 and its matching native package. Copy the trusted, platform-matched runtime into `<UCA_HOME>/runtime/motion` with `node_modules/@napi-rs/canvas` and its native sibling (on Windows x64, `canvas-win32-x64-msvc`). An optional licensed `Bold.ttf` at the runtime root sets the render font. An absolute local `UCA_MOTION_RUNTIME` can override this directory. Restart the dashboard. The renderer makes no downloads. Runtime packages, fonts and private projects stay outside the code archive.

### Optional YouTube upload

Review the channel ID, audience, disclosure and visibility before upload. The default is private. Upload requires a separate interactive Google consent and a matching channel. The read-only analytics connection remains separate. Processing, thumbnail eligibility and actual scheduled visibility depend on YouTube. Check YouTube Studio before any retry.

[YouTube video insert](https://developers.google.com/youtube/v3/docs/videos/insert) · [Scheduling and status](https://developers.google.com/youtube/v3/docs/videos) · [Thumbnail upload](https://developers.google.com/youtube/v3/docs/thumbnails/set)
