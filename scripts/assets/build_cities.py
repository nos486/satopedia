"""Builds src/data/cities.json, the offline city list behind the city search.

Not part of the site build: run it by hand only to refresh the list.

    pip download geonamescache --no-deps            # GeoNames, CC BY 4.0; unzip it
    npm pack @code-plate/iran-cities                # MIT, coordinates from GeoNames; untar it
    npm pack cldr-dates-full                        # Unicode CLDR; untar it
    python3 scripts/assets/build_cities.py <geonamescache dir> <iran-cities dir> <cldr-dates-full dir>

GeoNames does not say which language an alternate name is in, so a Persian name is only shown when it
is certain: from CLDR, from the hand-checked list below, or when just one spelling can be Persian.
The other spellings still work in the search.
"""

import json
import re
import sys
from pathlib import Path

ARABIC_SCRIPT = re.compile(r"^[\u0600-\u06ff\u200c \-]+$")
NOT_PERSIAN = re.compile("[كيىةٹڈےہۃںڑټډړږښګڼېۍݨڭۇۆۈۋەھڕڵێۀٱٺڊٽڀڤإأڄ\u064b-\u0652]|^ئ|^ضلع |^تحصیل ")
ONLY_PERSIAN = re.compile("[پچژگکی]")
SUFFIX = re.compile(r"\s*[،٬,].*$")
# Countries whose smaller towns are listed too: Iran's neighbours, and places many Persian speakers live in.
DENSE = set("AF TJ IQ TR AE AM AZ TM PK KW QA BH OM SY LB SA UZ DE SE NL GB".split())

CHECKED = {
    line.split("=")[0]: line.split("=")[1]
    for line in """
Córdoba|AR=کوردوبا
São Paulo|BR=سائوپائولو
Salvador|BR=سالوادور
Rio de Janeiro|BR=ریو دو ژانیرو
Brasília|BR=برازیلیا
Ürümqi|CN=ارومچی
Zhengzhou|CN=ژنگژو
Wuhan|CN=ووهان
Tianjin|CN=تیانجین
Shenzhen|CN=شنژن
Nanjing|CN=نانجینگ
Guangzhou|CN=گوانگژو
Chongqing|CN=چونگ‌کینگ
Chengdu|CN=چنگدو
Beijing|CN=پکن
Shenyang|CN=شن‌یانگ
Quito|EC=کیتو
Bandung|ID=باندونگ
Pune|IN=پونا
Chennai|IN=چنای
Lucknow|IN=لکهنو
Hyderabad|IN=حیدرآباد
Delhi|IN=دهلی
Mumbai|IN=بمبئی
Bengaluru|IN=بنگلور
Mosul|IQ=موصل
Yokohama|JP=یوکوهاما
Fukuoka|JP=فوکوئوکا
Sapporo|JP=ساپورو
Incheon|KR=اینچئون
Astana|KZ=آستانه
Rabat|MA=رباط
Yangon|MM=یانگون
Kano|NG=کانو
Abuja|NG=ابوجا
Peshawar|PK=پیشاور
Multan|PK=مولتان
Omdurman|SD=ام درمان
Diyarbakır|TR=دیاربکر
Adana|TR=آدانا
Bursa|TR=بورسا
Kyiv|UA=کی‌یف
Philadelphia|US=فیلادلفیا
Ajman|AE=عجمان
Jebel Ali|AE=جبل علی
Khōst|AF=خوست
Khulm|AF=خلم
Khanabad|AF=خان‌آباد
Jalālābād|AF=جلال‌آباد
Ghazni|AF=غزنی
Bāzārak|AF=بازارک
Graz|AT=گراتس
Newcastle|AU=نیوکاسل
Gold Coast|AU=گلد کوست
Wollongong|AU=ولونگونگ
Canberra|AU=کانبرا
Sumgayit|AZ=سومقاییت
Sheki|AZ=شکی
Manama|BH=منامه
Calgary|CA=کلگری
Kitchener|CA=کیچنر
Mississauga|CA=میسیساگا
Ottawa|CA=اتاوا
Zürich|CH=زوریخ
Stuttgart|DE=اشتوتگارت
Nuremberg|DE=نورنبرگ
Munich|DE=مونیخ
Leipzig|DE=لایپزیگ
Köln|DE=کلن
Essen|DE=اسن
Bonn|DE=بن
Bochum|DE=بوخوم
Augsburg|DE=آوگسبورگ
Valencia|ES=والنسیا
Málaga|ES=مالاگا
Bilbao|ES=بیلبائو
Strasbourg|FR=استراسبورگ
Marseille|FR=مارسی
Swansea|GB=سوانزی
Reading|GB=ردینگ
Plymouth|GB=پلیموث
Manchester|GB=منچستر
Liverpool|GB=لیورپول
Birmingham|GB=بیرمنگام
Thessaloníki|GR=تسالونیکی
Khānaqīn|IQ=خانقین
As Samawah|IQ=سماوه
Ramadi|IQ=رمادی
Nasiriyah|IQ=ناصریه
Najaf|IQ=نجف
Al-Kut|IQ=کوت
Al Hillah|IQ=حله
Al Fallūjah|IQ=فلوجه
Al Diwaniyah|IQ=دیوانیه
Palermo|IT=پالرمو
Naples|IT=ناپل
Milan|IT=میلان
Florence|IT=فلورانس
Bologna|IT=بولونیا
Al Aḩmadī|KW=احمدی
Kuwait City|KW=شهر کویت
Tripoli|LB=طرابلس
Tyre|LB=صور
Utrecht|NL=اوترخت
Rotterdam|NL=روتردام
Sur|OM=صور
Wrocław|PL=وروتسواف
Kraków|PL=کراکوف
Doha|QA=دوحه
Lusail|QA=لوسیل
Ufa|RU=اوفا
Sochi|RU=سوچی
Murmansk|RU=مورمانسک
Tabuk|SA=تبوک
Dhahran|SA=ظهران
Khobar|SA=خبر
Dammam|SA=دمام
Abha|SA=ابها
Ţarţūs|SY=طرطوس
Idlib|SY=ادلب
Deir ez-Zor|SY=دیرالزور
Türkmenbaşy|TM=ترکمن‌باشی
Mary|TM=مرو
Türkmenabat|TM=ترکمن‌آباد
Şırnak|TR=شرناق
Muş|TR=موش
Mersin|TR=مرسین
Kars|TR=قارص
Kayseri|TR=قیصریه
Kahramanmaraş|TR=قهرمان‌مرعش
Isparta|TR=اسپارتا
Iğdır|TR=ایغدیر
Eskişehir|TR=اسکی‌شهر
Erzurum|TR=ارزروم
Elazığ|TR=الازیغ
Aydın|TR=آیدین
Antalya|TR=آنتالیا
Alanya|TR=آلانیا
Trabzon|TR=ترابزون
Kastamonu|TR=قسطمونی
Çanakkale|TR=چاناق‌قلعه
Lviv|UA=لویو
Kharkiv|UA=خارکیف
Donetsk|UA=دونتسک
Dnipro|UA=دنیپرو
Washington|US=واشنگتن
Miami|US=میامی
Atlanta|US=آتلانتا
Dallas|US=دالاس
Boston|US=بوستون
Minneapolis|US=مینیاپولیس
Buffalo|US=بوفالو
Sacramento|US=ساکرامنتو
San Francisco|US=سان فرانسیسکو
Columbus|US=کلمبوس
Memphis|US=ممفیس
Milwaukee|US=میلواکی
Qarshi|UZ=قرشی
Bukhara|UZ=بخارا
Tirmiz|UZ=ترمذ
Xiva|UZ=خیوه
Navoiy|UZ=نوایی
Andijon|UZ=اندیجان
""".strip().splitlines()
}


# The city centre that the reference table in tests/unit/look.test.ts uses.
CENTRES = {"Tehran": (35.6892, 51.389)}


def exemplar_cities(cldr: Path) -> dict[str, str]:
    data = json.loads((cldr / "main/fa/timeZoneNames.json").read_text())
    found: dict[str, str] = {}

    def walk(node: dict, last: str) -> None:
        for key, value in node.items():
            if key == "exemplarCity":
                found[last.replace("_", " ").lower()] = value
            elif isinstance(value, dict):
                walk(value, key)

    walk(data["main"]["fa"]["dates"]["timeZoneNames"]["zone"], "")
    return found


def main(geonames: Path, iran: Path, cldr: Path) -> None:
    cities = json.loads((geonames / "data/cities15000.json").read_text()).values()
    capitals = {c["iso"]: c["capital"] for c in json.loads((geonames / "data/countries.json").read_text()).values()}
    exemplars = exemplar_cities(cldr)
    rows = []

    for c in cities:
        name, country, population = c["name"], c["countrycode"], c["population"]
        is_capital = capitals.get(country) == name
        if country == "IR" or (population < (30_000 if country in DENSE else 100_000) and not is_capital):
            continue
        spellings = [a.strip() for a in c["alternatenames"] if ARABIC_SCRIPT.match(a.strip())]
        possible = list(dict.fromkeys(SUFFIX.sub("", a) for a in spellings if not NOT_PERSIAN.search(a)))
        certain = [a for a in possible if ONLY_PERSIAN.search(a)] or possible
        persian = CHECKED.get(f"{name}|{country}")
        if not persian and (population > 300_000 or is_capital):
            persian = exemplars.get(name.lower())
        if not persian and len(certain) == 1:
            persian = certain[0]
        others = [a for a in possible if a != persian][:4]
        rows.append((population, [name, persian, country, round(c["latitude"], 3), round(c["longitude"], 3), " ".join(others)]))

    in_iran = [c for c in cities if c["countrycode"] == "IR"]
    for c in json.loads((iran / "dist/data/cities.json").read_text()):
        at = c.get("coordinates")
        if not at:
            continue
        near = [
            g["population"]
            for g in in_iran
            if abs(g["latitude"] - at["lat"]) < 0.1 and abs(g["longitude"] - at["lng"]) < 0.1
        ]
        population = max(near, default=0) or (100_000 if c["isCapital"] else 5_000)
        lat, lon = CENTRES.get(c["nameEn"], (round(at["lat"], 3), round(at["lng"], 3)))
        rows.append((population, [c["nameEn"], c["fa"], "IR", lat, lon, " ".join(c["aliases"])]))

    rows.sort(key=lambda row: -row[0])
    out = []
    for _, (name, persian, country, lat, lon, others) in rows:
        row = [name, persian or 0, country, lat, lon]
        out.append(row + [others] if others else row)
    lines = ",\n".join(json.dumps(row, ensure_ascii=False, separators=(",", ":")) for row in out)
    Path("src/data/cities.json").write_text(f"[\n{lines}\n]\n")
    print(len(out), "cities,", sum(1 for row in out if row[1]), "with a Persian name")


main(*map(Path, sys.argv[1:4]))
