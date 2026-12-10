# Swiss Ephemeris（pyswisseph）で照合用の値を作る。開発時に1回だけ使う。
#   pip install pyswisseph && python tools/gen_swe_fixture.py > test/fixtures/swe.json
import swisseph as swe, json
swe.set_sid_mode(swe.SIDM_LAHIRI)
CASES = [
    # 名前, UTCの年月日, UTCの時, 緯度, 経度
    ("アインシュタイン 1879-03-14 11:30 LMT ウルム", 1879, 3, 14, 11.5 - 40/60, 48.4, 10.0),
    ("テストA 1985-07-15 12:30 東京", 1985, 7, 15, 3.5, 35.6895, 139.6917),
    ("テストB 2000-01-01 21:00 札幌", 2000, 1, 1, 12.0, 43.0621, 141.3544),
    ("テストC 1970-11-25 04:10 ニューヨーク", 1970, 11, 25, 9 + 10/60, 40.7128, -74.006),
    ("テストD 2012-02-29 23:45 シドニー", 2012, 2, 29, 12.75, -33.8688, 151.2093),
]
NAMES = [("sun", swe.SUN), ("moon", swe.MOON), ("mars", swe.MARS), ("mercury", swe.MERCURY),
         ("jupiter", swe.JUPITER), ("venus", swe.VENUS), ("saturn", swe.SATURN), ("rahu", swe.MEAN_NODE)]
ORDER = ["ketu", "venus", "sun", "moon", "mars", "rahu", "jupiter", "saturn", "mercury"]
YEARS = dict(ketu=7, venus=20, sun=6, moon=10, mars=7, rahu=18, jupiter=16, saturn=19, mercury=17)
out = []
for name, y, m, d, h, lat, lon in CASES:
    jd = swe.julday(y, m, d, h, swe.GREG_CAL)
    r = {"name": name, "utcMs": round((jd - 2440587.5) * 86400000), "lat": lat, "lon": lon}
    for n, b in NAMES:
        r[n] = swe.calc_ut(jd, b, swe.FLG_SWIEPH | swe.FLG_SIDEREAL)[0][0]
    r["asc"] = swe.houses_ex(jd, lat, lon, b"W", swe.FLG_SIDEREAL)[1][0]
    nak = 360 / 27
    moon = r["moon"]
    ni = int(moon // nak)
    r["nakshatra"] = ni
    r["pada"] = int((moon % nak) // (nak / 4)) + 1
    r["lagnaSign"] = int(r["asc"] // 30)
    r["moonSign"] = int(moon // 30)
    frac = (moon % nak) / nak
    lord = ORDER[ni % 9]
    r["firstDasha"] = lord
    start = jd - frac * YEARS[lord] * 365.25
    seq = []
    for i in range(4):
        l = ORDER[(ni + i) % 9]
        y2, m2, d2, _ = swe.revjul(start, swe.GREG_CAL)
        seq.append({"lord": l, "startYear": y2, "startMonth": m2})
        start += YEARS[l] * 365.25
    r["dasha"] = seq
    out.append(r)
print(json.dumps(out, ensure_ascii=False, indent=1))
