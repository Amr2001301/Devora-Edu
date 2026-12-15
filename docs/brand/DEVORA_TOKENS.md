# Devora design tokens (مرجع للمشروع التعليمي)

مستخرجة من موقع Devora الرسمي (`src/app/globals.css`). **المنتج التعليمي (Devora Edu) بهوية Devora الكاملة** زي Clinic وHR وReal Estate: نفس الـtokens والخطوط والمكوّنات واللوجو، بثيمين فاتح وداكن. اللي بيميّزه لون تمييز خاص بيه بس.

## 1. الألوان

| Token | داكن (الافتراضي في الموقع) | فاتح | الاستخدام |
|---|---|---|---|
| `--bg` | `#05070c` | `#f6f7fb` | خلفية الصفحة |
| `--bg2` | `#080b13` | `#ffffff` | خلفية ثانوية |
| `--card` | `#0a0e18` | `#ffffff` | الكروت |
| `--card2` | `#070a12` | `#f3f5fa` | كروت متدرجة / مناطق |
| `--line` | `rgba(255,255,255,.08)` | `rgba(10,16,32,.08)` | حدود خفيفة |
| `--line2` | `rgba(255,255,255,.14)` | `rgba(10,16,32,.14)` | حدود أوضح |
| `--ink` | `#f1f3f8` | `#0b1020` | النص الأساسي |
| `--ink2` | `#9aa3b8` | `#4a5469` | نص ثانوي |
| `--ink3` | `#5f6880` | `#7f879b` | نص باهت / تلميحات |
| `--brand` | `#7d95ff` | `#3b5bfd` | اللون الأساسي لـDevora |
| `--gold` | `#f0a95b` | `#b8641c` | تمييز دافي |
| `--btn` | `#f1f3f8` | `#0b1020` | الزر الرئيسي (معكوس مع الثيم) |
| `--btn-ink` | `#05070c` | `#ffffff` | نص الزر الرئيسي |
| `--glass` | `rgba(5,7,12,.72)` | `rgba(246,247,251,.8)` | شريط التنقل الزجاجي (مع blur) |
| `--shadow` | `0 50px 100px -50px rgba(0,0,0,.9)` | `0 40px 80px -40px rgba(15,23,42,.35)` | ظل الكروت الكبيرة |

**ألوان المنتجات (كل منتج له لون تمييز):**

| المنتج | داكن | فاتح |
|---|---|---|
| Real Estate | `#d8bd84` | `#9a7631` |
| Clinic | `#8ea2ff` | `#3b5bfd` |
| HR | `#5fd4ea` | `#0891b2` |

### اقتراح للمنتج التعليمي (مقترح مني، مش قرار)

لازم لون تمييز خاص مختلف عن الأزرق والذهبي والسيان المستخدمين. أقترح **أخضر زمردي** يوحي بالنمو والتعلّم:

| | داكن | فاتح |
|---|---|---|
| `--accent` (Edu) | `#4fd1a1` | `#0f9d6c` |

ويتحقق من التباين (WCAG AA) قبل الاعتماد، وتتغيّر لو الهوية النهائية اتحددت.

**ألوان الحالة** (مش معرّفة في موقع Devora، فتتحدد في المنتج): نجاح، تحذير، خطأ، معلومة. كل واحد بنسخة فاتح ومظلم، ومع أيقونة ونص (مش لون بس).

## 2. الخطوط

- إنجليزي: `Inter Variable`، ثم `IBM Plex Sans Arabic`، ثم `system-ui`.
- عربي: `IBM Plex Sans Arabic`، ثم `Inter Variable`، ثم `system-ui`.
- الموقع بيبدّل الخط حسب `html[lang]`.
- الوزن: 500 للأزرار والنصوص المهمة، 600 للعناوين، 400 للنص العادي.
- العناوين الكبيرة: `letter-spacing` سالب (حوالي `-0.045em`) في الإنجليزي، وفي العربي **بدون** تباعد حروف (`letter-spacing: 0`).

## 3. الحواف والمسافات

**أنصاف الأقطار الأكثر استخدامًا في الموقع:** `8` `12` `14` `18` `22` `28` و`99` (للـpills).

| الاستخدام | القيمة |
|---|---|
| زر عادي | `10px` ارتفاع `42px`، padding أفقي `20px`، خط `14.5px` |
| زر كبير | `12px` ارتفاع `52px`، خط `15.5px` |
| كارت كبير | `22px` |
| أيقونة داخل مربع | `10px`، مقاس `38px` |
| pill / تبويب | `99px` |
| تحكمات صغيرة (لغة، ثيم) | `9px`، ارتفاع `36px` |

**المقياس المقترح للمسافات:** 4 / 8 / 12 / 16 / 20 / 24 / 32 / 40 / 56.

## 4. التفاعل والحركة

- الأزرار: `transition: background .2s, transform .2s`. الزر الرئيسي عند hover يرتفع `translateY(-1px)`.
- زر ثانوي: خلفية `color-mix(in srgb, var(--ink) 6%, transparent)` عند hover.
- الـfocus: `outline: 2px solid var(--brand); outline-offset: 3px; border-radius: 8px`.
- شريط التنقل: `backdrop-filter: blur(18px) saturate(1.3)` على `--glass` مع `border-bottom: 1px solid var(--line)`.
- القوائم المنسدلة: `opacity` و`translateY(-6px)` خلال `.2s`.

## 5. الشخصية البصرية

- داكن افتراضيًا في الموقع التسويقي، لكن **أجزاء معينة تفضل داكنة في الثيمين** (الهيرو، قسم الـCTA، لقطات التطبيقات) لأنها مرسومة على كحلي.
- ملمس premium: ظلال عميقة ناعمة، حدود خفيفة بدل ألوان صلبة، تدرجات هادية، وزجاج (glass) للتنقل.
- لوجو Devora: بلورة داكنة. الملفات الأصلية: `public/brand/devora-logo-512.png` و`devora-logo-1024.png` في ريبو Devora. **المنتج التعليمي ياخد نفس اللوجو** مع اسم المنتج جنبه (Devora Edu)، زي باقي المنتجات.

## 6. كود جاهز للاستخدام

### CSS variables

```css
:root {
  --bg: #f6f7fb;  --bg2: #ffffff;  --card: #ffffff;  --card2: #f3f5fa;
  --line: rgba(10,16,32,.08);  --line2: rgba(10,16,32,.14);
  --ink: #0b1020;  --ink2: #4a5469;  --ink3: #7f879b;
  --brand: #3b5bfd;  --gold: #b8641c;
  --accent: #0f9d6c;            /* Edu (مقترح) */
  --btn: #0b1020;  --btn-ink: #ffffff;
  --glass: rgba(246,247,251,.8);
  --shadow: 0 40px 80px -40px rgba(15,23,42,.35);
  --font: 'Inter Variable','IBM Plex Sans Arabic',system-ui,sans-serif;
  --font-ar: 'IBM Plex Sans Arabic','Inter Variable',system-ui,sans-serif;
  color-scheme: light;
}
:root[data-theme='dark'] {
  --bg: #05070c;  --bg2: #080b13;  --card: #0a0e18;  --card2: #070a12;
  --line: rgba(255,255,255,.08);  --line2: rgba(255,255,255,.14);
  --ink: #f1f3f8;  --ink2: #9aa3b8;  --ink3: #5f6880;
  --brand: #7d95ff;  --gold: #f0a95b;
  --accent: #4fd1a1;
  --btn: #f1f3f8;  --btn-ink: #05070c;
  --glass: rgba(5,7,12,.72);
  --shadow: 0 50px 100px -50px rgba(0,0,0,.9);
  color-scheme: dark;
}
```

### Flutter (مقترح للتحويل)

```dart
// مسميات نفسها، وقيم لكل ثيم. لا ألوان hard-coded في الشاشات.
class EduColors {
  final Color bg, bg2, card, card2, line, line2, ink, ink2, ink3, brand, gold, accent, btn, btnInk;
  const EduColors({
    required this.bg, required this.bg2, required this.card, required this.card2,
    required this.line, required this.line2, required this.ink, required this.ink2,
    required this.ink3, required this.brand, required this.gold, required this.accent,
    required this.btn, required this.btnInk,
  });
  static const light = EduColors(
    bg: Color(0xFFF6F7FB), bg2: Color(0xFFFFFFFF), card: Color(0xFFFFFFFF), card2: Color(0xFFF3F5FA),
    line: Color(0x140A1020), line2: Color(0x240A1020),
    ink: Color(0xFF0B1020), ink2: Color(0xFF4A5469), ink3: Color(0xFF7F879B),
    brand: Color(0xFF3B5BFD), gold: Color(0xFFB8641C), accent: Color(0xFF0F9D6C),
    btn: Color(0xFF0B1020), btnInk: Color(0xFFFFFFFF),
  );
  static const dark = EduColors(
    bg: Color(0xFF05070C), bg2: Color(0xFF080B13), card: Color(0xFF0A0E18), card2: Color(0xFF070A12),
    line: Color(0x14FFFFFF), line2: Color(0x24FFFFFF),
    ink: Color(0xFFF1F3F8), ink2: Color(0xFF9AA3B8), ink3: Color(0xFF5F6880),
    brand: Color(0xFF7D95FF), gold: Color(0xFFF0A95B), accent: Color(0xFF4FD1A1),
    btn: Color(0xFFF1F3F8), btnInk: Color(0xFF05070C),
  );
}
```

## 7. ملاحظات للمنتج التعليمي

- لوحة الإدارة والتطبيق: **الفاتح هو الافتراضي** (الاستخدام اليومي الطويل وولي الأمر). الداكن متاح من الإعدادات. موقع Devora التسويقي داكن، لكن ده منتج عمل يومي.
- `--brand` (الأزرق) يفضل للروابط والـfocus وعناصر الهيكل، و`--accent` (الأخضر) للإجراء الرئيسي والنجاح والحضور.
- خلّي كل الألوان تتبدّل عن طريق الـtokens بس.
