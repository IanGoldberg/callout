"""Build docs/data/foods.json from USDA FoodData Central downloads (public domain).

Usage: python build_foods.py sr_legacy_csv_dir fndds_csv_dir
Each food is [name, calories, protein, carbs, fat, [[portion, grams], ...]] per 100 g.
SR Legacy (April 2018) covers ingredients; FNDDS (October 2024) covers dishes as people eat them.
"""
import csv, glob, json, os, re, sys
here = os.path.dirname(os.path.abspath(__file__))
KCAL, PROT, CARB, FAT = "1008", "1003", "1005", "1004"
OLD_ID = {"208": KCAL, "203": PROT, "205": CARB, "204": FAT}  # the survey download numbers its nutrients the older way
FDP = " (Includes foods for USDA's Food Distribution Program)"

def rows(d, f): return csv.DictReader(open(f"{d}/{f}.csv", encoding="utf-8"))
def r1(x): x = round(x, 1); return int(x) if x == int(x) else x

FRACTIONS = {0.125: "1/8", 0.2: "1/5", 0.25: "1/4", 0.33: "1/3", 0.333: "1/3", 0.5: "1/2", 0.67: "2/3", 0.667: "2/3", 0.75: "3/4"}

def portion(p, units):
    text = p["portion_description"].strip()
    if not text:
        n = float(p["amount"] or 1); unit = units.get(p["measure_unit_id"], "")
        text = " ".join(x for x in [FRACTIONS.get(n, str(r1(n))), "" if unit == "undetermined" else unit, p["modifier"].strip()] if x)
    return re.sub(r"\s+", " ", text)[:48]

def load(d, survey):
    units = {} if survey else {r["id"]: r["name"] for r in rows(d, "measure_unit")}
    foods, nut, por = {}, {}, {}
    for r in rows(d, "food"):
        c = r["food_category_id"]
        # Baby food, wild game parts and lab samples only get in the way of a search
        if c in ("3", "27") or re.search(r"\b(infant|baby food|babyfood|human milk|Milk, human|as ingredient|Industrial)\b", r["description"], re.I): continue
        foods[r["fdc_id"]] = r["description"].replace(FDP, "").strip()
    for r in rows(d, "food_nutrient"):
        n = OLD_ID.get(r["nutrient_id"], r["nutrient_id"]) if survey else r["nutrient_id"]
        if n in (KCAL, PROT, CARB, FAT) and r["fdc_id"] in foods: nut.setdefault(r["fdc_id"], {})[n] = float(r["amount"])
    for r in rows(d, "food_portion"):
        g = float(r["gram_weight"] or 0)
        if g > 0 and r["fdc_id"] in foods and "not specified" not in r["portion_description"]: por.setdefault(r["fdc_id"], []).append((int(r["seq_num"] or 0), portion(r, units), r1(g)))
    out = []
    for i, name in foods.items():
        n = nut.get(i, {})
        if KCAL not in n: continue
        seen, ps = set(), []
        for _, t, g in sorted(por.get(i, [])):
            if t.lower() not in seen: seen.add(t.lower()); ps.append([t, g])
        out.append([name, round(n[KCAL])] + [r1(n.get(k, 0)) for k in (PROT, CARB, FAT)] + [ps[:7]])
    return out

sr, survey = load(sys.argv[1], False), load(sys.argv[2], True)
seen = {f[0].lower() for f in sr}
foods = sr + [f for f in survey if f[0].lower() not in seen and not seen.add(f[0].lower())]
index = {}
for i, f in enumerate(foods): index.setdefault(f[0].lower(), i)
common, missing = [], []
for line in open(f"{here}/common_foods.txt", encoding="utf-8"):
    if line.startswith("#") or not line.strip(): continue
    names, desc = line.strip().split(" = ")
    if desc.lower() in index: common.append([names.split(", "), index[desc.lower()]])
    else: missing.append(line.strip())
if missing: sys.exit("No USDA match:\n" + "\n".join(missing))
os.makedirs(f"{here}/../docs/data", exist_ok=True)
json.dump({"common": common, "foods": foods}, open(f"{here}/../docs/data/foods.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print(len(foods), "foods,", len(common), "everyday names")
