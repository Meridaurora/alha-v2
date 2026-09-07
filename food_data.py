"""
food_data.py — ALHA Calorie Tracker Food Dataset
=================================================
Structure per entry:
  name        : canonical English name (used in UI and logs)
  aliases     : list of alternate search terms (Turkish name, common misspellings, etc.)
  calories    : kcal per standard serving
  serving     : human-readable serving description
  category    : cuisine / food group label

All values are approximate and based on typical restaurant / home-cooked portions.
Extend this list by adding new dicts to FOOD_DATABASE.

How lookup works:
  search_food(query) → checks if query matches name or any alias (case-insensitive,
  partial match allowed via fuzzy scoring). Returns best matches sorted by score.
"""

FOOD_DATABASE = [
    # ── WESTERN / INTERNATIONAL ──────────────────────────────────────────────
    {"name": "Pizza (cheese slice)", "aliases": ["pizza", "cheese pizza", "margherita", "margarita"], "calories": 285, "serving": "1 medium slice (~125 g)", "category": "Western"},
    {"name": "Hamburger", "aliases": ["burger", "cheeseburger", "beef burger", "ham burger"], "calories": 540, "serving": "1 burger with bun (~200 g)", "category": "Western"},
    {"name": "French Fries", "aliases": ["fries", "chips", "potato fries", "fried potato"], "calories": 365, "serving": "medium portion (~117 g)", "category": "Western"},
    {"name": "Grilled Chicken Breast", "aliases": ["chicken breast", "grilled chicken", "plain chicken"], "calories": 165, "serving": "1 breast (~150 g)", "category": "Protein"},
    {"name": "Caesar Salad", "aliases": ["caesar", "salad", "caesar dressing"], "calories": 220, "serving": "1 bowl (~200 g)", "category": "Salad"},
    {"name": "Spaghetti Bolognese", "aliases": ["spaghetti", "pasta bolognese", "bolognese", "pasta"], "calories": 450, "serving": "1 plate (~300 g)", "category": "Western"},
    {"name": "White Rice", "aliases": ["rice", "plain rice", "steamed rice", "boiled rice"], "calories": 200, "serving": "1 cup cooked (~180 g)", "category": "Grain"},
    {"name": "Oatmeal", "aliases": ["oats", "porridge", "rolled oats", "oat meal"], "calories": 150, "serving": "1 cup cooked (~240 ml)", "category": "Breakfast"},
    {"name": "Scrambled Eggs", "aliases": ["eggs", "scrambled egg", "fried egg", "boiled egg"], "calories": 200, "serving": "2 eggs with butter (~120 g)", "category": "Breakfast"},
    {"name": "Banana", "aliases": ["muz", "banan"], "calories": 105, "serving": "1 medium banana (~118 g)", "category": "Fruit"},
    {"name": "Apple", "aliases": ["elma", "red apple", "green apple"], "calories": 95, "serving": "1 medium apple (~182 g)", "category": "Fruit"},
    {"name": "Orange", "aliases": ["portakal", "mandarin", "tangerine"], "calories": 62, "serving": "1 medium orange (~131 g)", "category": "Fruit"},
    {"name": "Yogurt (plain)", "aliases": ["yogurt", "yoghurt", "plain yogurt", "yoğurt"], "calories": 100, "serving": "1 cup (~245 g)", "category": "Dairy"},
    {"name": "Whole Milk", "aliases": ["milk", "tam yağlı süt", "süt", "full fat milk"], "calories": 149, "serving": "1 cup (240 ml)", "category": "Dairy"},
    {"name": "Almonds", "aliases": ["almond", "badem", "mixed nuts"], "calories": 164, "serving": "28 g (~23 almonds)", "category": "Snack"},
    {"name": "Dark Chocolate", "aliases": ["chocolate", "dark choc", "bitter chocolate", "cikolata"], "calories": 170, "serving": "1 oz / 30 g", "category": "Snack"},
    {"name": "Orange Juice", "aliases": ["OJ", "fresh juice", "portakal suyu"], "calories": 112, "serving": "1 cup (240 ml)", "category": "Beverage"},
    {"name": "Coffee (black)", "aliases": ["coffee", "espresso", "black coffee", "kahve", "türk kahvesi"], "calories": 5, "serving": "1 cup (240 ml)", "category": "Beverage"},
    {"name": "Cola", "aliases": ["soda", "coke", "coca-cola", "pepsi", "soft drink"], "calories": 140, "serving": "1 can (355 ml)", "category": "Beverage"},
    {"name": "Avocado Toast", "aliases": ["avocado", "avo toast", "avokado"], "calories": 290, "serving": "1 slice toast + half avocado", "category": "Breakfast"},
    {"name": "Tuna Sandwich", "aliases": ["tuna", "tuna sub", "balık sandviç"], "calories": 380, "serving": "1 sandwich (~200 g)", "category": "Western"},
    {"name": "Greek Salad", "aliases": ["greek salad", "feta salad", "village salad"], "calories": 185, "serving": "1 bowl (~200 g)", "category": "Salad"},

    # ── TURKISH FOODS ─────────────────────────────────────────────────────────
    {"name": "Doner Kebab", "aliases": ["döner", "doner", "döner kebap", "chicken doner", "tavuk döner", "dürüm"], "calories": 500, "serving": "1 wrap / sandwich (~250 g)", "category": "Turkish"},
    {"name": "Iskender Kebab", "aliases": ["iskender", "iskender kebab", "iskender kebap"], "calories": 650, "serving": "1 standard plate (~350 g)", "category": "Turkish"},
    {"name": "Adana Kebab", "aliases": ["adana", "adana kebab", "adana kebap", "kıyma kebap"], "calories": 420, "serving": "2 skewers with bread (~280 g)", "category": "Turkish"},
    {"name": "Urfa Kebab", "aliases": ["urfa", "urfa kebap", "mild kebab"], "calories": 400, "serving": "2 skewers (~270 g)", "category": "Turkish"},
    {"name": "Lahmacun", "aliases": ["lahmajoon", "Turkish pizza", "lahma"], "calories": 290, "serving": "1 piece (~200 g)", "category": "Turkish"},
    {"name": "Pide", "aliases": ["pide", "Turkish flatbread", "kasarlı pide", "kiymali pide"], "calories": 480, "serving": "1 half pide (~300 g)", "category": "Turkish"},
    {"name": "Menemen", "aliases": ["menemen", "Turkish scrambled eggs", "tomato egg"], "calories": 230, "serving": "1 pan portion (~250 g)", "category": "Turkish"},
    {"name": "Simit", "aliases": ["simit", "sesame ring", "Turkish bagel", "gevrek"], "calories": 290, "serving": "1 simit (~130 g)", "category": "Turkish"},
    {"name": "Borek", "aliases": ["börek", "borek", "sigara böreği", "su böreği", "pastry roll"], "calories": 350, "serving": "2 rolls or 1 slice (~150 g)", "category": "Turkish"},
    {"name": "Gozleme", "aliases": ["gözleme", "gozleme", "Turkish crepe", "filled flatbread"], "calories": 380, "serving": "1 gözleme (~200 g)", "category": "Turkish"},
    {"name": "Manti", "aliases": ["mantı", "manti", "Turkish dumplings", "yogurt dumplings"], "calories": 430, "serving": "1 plate (~300 g)", "category": "Turkish"},
    {"name": "Kuru Fasulye", "aliases": ["kuru fasülye", "white bean stew", "bean stew", "fasulye"], "calories": 310, "serving": "1 bowl with rice (~300 g)", "category": "Turkish"},
    {"name": "Turkish Rice Pilaf", "aliases": ["pirinç pilavı", "pilav", "pilaf", "Turkish rice"], "calories": 250, "serving": "1 cup cooked (~180 g)", "category": "Turkish"},
    {"name": "Red Lentil Soup", "aliases": ["mercimek çorbası", "mercimek corbasi", "lentil soup", "red lentil"], "calories": 185, "serving": "1 bowl (~250 ml)", "category": "Turkish"},
    {"name": "Ezogelin Soup", "aliases": ["ezogelin", "ezogelin çorbası", "bulgur lentil soup"], "calories": 170, "serving": "1 bowl (~250 ml)", "category": "Turkish"},
    {"name": "Kofte", "aliases": ["köfte", "kofte", "Turkish meatball", "meatball", "izgara köfte"], "calories": 340, "serving": "4–5 patties (~180 g)", "category": "Turkish"},
    {"name": "Baklava", "aliases": ["baklava", "baklawa", "pistachio baklava", "fıstıklı baklava"], "calories": 335, "serving": "2 pieces (~100 g)", "category": "Turkish Dessert"},
    {"name": "Kunefe", "aliases": ["künefe", "kunefe", "cheese pastry dessert"], "calories": 410, "serving": "1 portion (~170 g)", "category": "Turkish Dessert"},
    {"name": "Sutlac", "aliases": ["sütlaç", "sutlac", "rice pudding", "Turkish rice pudding"], "calories": 220, "serving": "1 bowl (~200 g)", "category": "Turkish Dessert"},
    {"name": "Ayran", "aliases": ["ayran", "salted yogurt drink", "yogurt drink"], "calories": 70, "serving": "1 glass (250 ml)", "category": "Turkish Beverage"},
    {"name": "Cacik", "aliases": ["cacık", "cacik", "Turkish tzatziki", "yogurt cucumber"], "calories": 90, "serving": "1 bowl (~150 g)", "category": "Turkish"},
    {"name": "Dolma", "aliases": ["dolma", "stuffed grape leaves", "yaprak sarma", "grape leaf dolma"], "calories": 280, "serving": "5–6 pieces (~180 g)", "category": "Turkish"},
    {"name": "Sarma", "aliases": ["sarma", "cabbage roll", "stuffed cabbage", "lahana sarması"], "calories": 290, "serving": "4 rolls (~200 g)", "category": "Turkish"},
    {"name": "Imam Bayildi", "aliases": ["imam bayıldı", "imam bayildi", "stuffed eggplant", "patlıcan yemeği"], "calories": 200, "serving": "1 eggplant (~200 g)", "category": "Turkish"},
    {"name": "Cig Kofte", "aliases": ["çiğ köfte", "cig kofte", "spicy bulgur wrap"], "calories": 160, "serving": "1 wrap (~130 g)", "category": "Turkish"},
    {"name": "Turkish Tea", "aliases": ["çay", "cay", "black tea", "demli çay"], "calories": 5, "serving": "1 glass (200 ml)", "category": "Turkish Beverage"},
    {"name": "Tursu", "aliases": ["turşu", "tursu", "Turkish pickles", "pickled vegetables"], "calories": 20, "serving": "1 bowl (~80 g)", "category": "Turkish"},
    {"name": "Hummus (Turkish style)", "aliases": ["humus", "hummus", "chickpea spread"], "calories": 170, "serving": "4 tbsp / 100 g", "category": "Turkish"},

    # ── ARABIC / MIDDLE EASTERN FOODS ────────────────────────────────────────
    {"name": "Hummus", "aliases": ["hummus", "houmous", "chickpea dip", "humus"], "calories": 166, "serving": "100 g (about 4 tablespoons)", "category": "Middle Eastern"},
    {"name": "Falafel", "aliases": ["falafel", "falafel wrap", "falafel ball"], "calories": 330, "serving": "3–4 balls (~120 g)", "category": "Middle Eastern"},
    {"name": "Chicken Shawarma", "aliases": ["shawarma", "shwarma", "chicken shawarma", "tavuk shawarma"], "calories": 520, "serving": "1 wrap (~280 g)", "category": "Middle Eastern"},
    {"name": "Beef Shawarma", "aliases": ["beef shawarma", "meat shawarma", "doner shawarma"], "calories": 580, "serving": "1 wrap (~290 g)", "category": "Middle Eastern"},
    {"name": "Tabbouleh", "aliases": ["tabbouleh", "tabouli", "parsley salad", "tabule"], "calories": 110, "serving": "1 cup (~160 g)", "category": "Middle Eastern"},
    {"name": "Fattoush", "aliases": ["fattoush", "fatush", "Lebanese bread salad"], "calories": 130, "serving": "1 bowl (~200 g)", "category": "Middle Eastern"},
    {"name": "Baba Ganoush", "aliases": ["baba ganoush", "baba ghanoush", "eggplant dip", "mutabbal"], "calories": 130, "serving": "100 g", "category": "Middle Eastern"},
    {"name": "Kibbeh", "aliases": ["kibbeh", "kibbe", "kubba", "fried kibbeh"], "calories": 300, "serving": "3 pieces (~150 g)", "category": "Middle Eastern"},
    {"name": "Mansaf", "aliases": ["mansaf", "lamb mansaf", "Jordanian mansaf"], "calories": 650, "serving": "1 plate rice + lamb (~400 g)", "category": "Middle Eastern"},
    {"name": "Maqluba", "aliases": ["maqluba", "maqlooba", "Palestinian rice dish", "upside down rice"], "calories": 480, "serving": "1 serving (~350 g)", "category": "Middle Eastern"},
    {"name": "Mujaddara", "aliases": ["mujaddara", "mujadara", "lentils and rice", "mujadera"], "calories": 280, "serving": "1 cup (~200 g)", "category": "Middle Eastern"},
    {"name": "Middle Eastern Kofta", "aliases": ["kofta", "kafta", "grilled kofta", "minced meat skewer"], "calories": 360, "serving": "2 skewers (~180 g)", "category": "Middle Eastern"},
    {"name": "Za'atar Manakish", "aliases": ["manakish", "manaeesh", "zaatar bread", "za'atar flatbread"], "calories": 310, "serving": "1 flatbread (~150 g)", "category": "Middle Eastern"},
    {"name": "Labneh", "aliases": ["labneh", "labne", "strained yogurt", "cream cheese yogurt"], "calories": 150, "serving": "100 g", "category": "Middle Eastern"},
    {"name": "Foul Medames", "aliases": ["foul medames", "ful medames", "fava beans", "ful"], "calories": 190, "serving": "1 cup (~170 g)", "category": "Middle Eastern"},
    {"name": "Shakshuka", "aliases": ["shakshuka", "shakshouka", "eggs in tomato sauce", "egg shakshuka"], "calories": 270, "serving": "2 eggs in sauce (~300 g)", "category": "Middle Eastern"},
    {"name": "Basbousa", "aliases": ["basbousa", "basboosa", "semolina cake", "harissa sweet"], "calories": 340, "serving": "1 slice (~120 g)", "category": "Middle Eastern Dessert"},
    {"name": "Kanafeh", "aliases": ["kanafeh", "kunafa", "kadayıf with cheese", "sweet cheese pastry"], "calories": 420, "serving": "1 slice (~160 g)", "category": "Middle Eastern Dessert"},
    {"name": "Medjool Dates", "aliases": ["dates", "medjool dates", "hurma", "dried dates", "Arabic dates"], "calories": 277, "serving": "100 g (~4 large dates)", "category": "Middle Eastern"},
    {"name": "Arabic Rice", "aliases": ["Arabic rice", "fragrant rice", "spiced rice", "bukhari rice"], "calories": 320, "serving": "1 cup cooked with spices (~220 g)", "category": "Middle Eastern"},
    {"name": "Lentil Soup (Arabic)", "aliases": ["lentil soup", "Arabic lentil", "adas soup", "shorba adas"], "calories": 180, "serving": "1 bowl (~250 ml)", "category": "Middle Eastern"},
    {"name": "Pita Bread", "aliases": ["pita", "pitta", "Arabic bread", "pocket bread"], "calories": 165, "serving": "1 pita (~60 g)", "category": "Middle Eastern"},
    {"name": "Flatbread (Lavash)", "aliases": ["lavash", "lavaş", "thin flatbread", "wrap bread"], "calories": 130, "serving": "1 sheet (~50 g)", "category": "Bread"},
    {"name": "Tahini", "aliases": ["tahini", "tahin", "sesame paste"], "calories": 179, "serving": "2 tbsp (~30 g)", "category": "Middle Eastern"},
    {"name": "Laban (Ayran / Lassi)", "aliases": ["laban", "lassi", "yogurt drink", "salty yogurt"], "calories": 80, "serving": "1 glass (250 ml)", "category": "Middle Eastern Beverage"},

    # ── HEALTHY / FITNESS FOODS ───────────────────────────────────────────────
    {"name": "Boiled Chicken (lean)", "aliases": ["boiled chicken", "plain chicken", "diet chicken"], "calories": 135, "serving": "100 g", "category": "Protein"},
    {"name": "Canned Tuna", "aliases": ["canned tuna", "tuna in water", "tuna can"], "calories": 100, "serving": "100 g drained", "category": "Protein"},
    {"name": "Lentils (cooked)", "aliases": ["lentils", "green lentils", "brown lentils", "mercimek"], "calories": 230, "serving": "1 cup cooked (~200 g)", "category": "Legume"},
    {"name": "Chickpeas (cooked)", "aliases": ["chickpeas", "garbanzo", "nohut", "cooked chickpea"], "calories": 269, "serving": "1 cup cooked (~164 g)", "category": "Legume"},
    {"name": "Broccoli (steamed)", "aliases": ["broccoli", "steamed broccoli", "brokoli"], "calories": 55, "serving": "1 cup (~156 g)", "category": "Vegetable"},
    {"name": "Spinach", "aliases": ["spinach", "ıspanak", "baby spinach", "fresh spinach"], "calories": 23, "serving": "1 cup raw (~30 g)", "category": "Vegetable"},
    {"name": "Egg White", "aliases": ["egg white", "yumurta akı", "whites only", "protein egg"], "calories": 52, "serving": "3 egg whites (~99 g)", "category": "Protein"},
    {"name": "Cottage Cheese", "aliases": ["cottage cheese", "lor peyniri", "fresh cheese"], "calories": 110, "serving": "100 g", "category": "Dairy"},
    {"name": "Protein Bar", "aliases": ["protein bar", "energy bar", "fitness bar"], "calories": 200, "serving": "1 bar (~50 g)", "category": "Fitness"},
    {"name": "Sweet Potato", "aliases": ["sweet potato", "yam", "tatlı patates"], "calories": 103, "serving": "1 medium (~130 g)", "category": "Vegetable"},
    {"name": "Salmon (grilled)", "aliases": ["salmon", "grilled salmon", "somon", "baked salmon"], "calories": 208, "serving": "100 g", "category": "Protein"},
]


def _normalize(text: str) -> str:
    """Lowercase and strip for matching."""
    return text.lower().strip()


def search_food(query: str, top_n: int = 5) -> list[dict]:
    """
    Search the food database for a given query string.

    Matching priority:
      1. Exact name match (score 100)
      2. Exact alias match (score 90)
      3. Name starts-with / alias starts-with (score 70)
      4. Name contains / alias contains substring (score 50)

    Returns list of result dicts sorted by score descending, limited to top_n.
    Each result dict contains: name, calories, serving, category, score.
    """
    q = _normalize(query)
    if not q:
        return []

    results = []
    for item in FOOD_DATABASE:
        score = 0
        norm_name = _normalize(item["name"])
        norm_aliases = [_normalize(a) for a in item["aliases"]]

        if norm_name == q:
            score = 100
        elif q in norm_aliases:
            score = 90
        elif norm_name.startswith(q) or any(a.startswith(q) for a in norm_aliases):
            score = 70
        elif q in norm_name or any(q in a for a in norm_aliases):
            score = 50

        if score > 0:
            results.append({
                "name": item["name"],
                "calories": item["calories"],
                "serving": item["serving"],
                "category": item["category"],
                "score": score,
            })

    results.sort(key=lambda x: x["score"], reverse=True)
    return results[:top_n]


def get_all_food_names() -> list[str]:
    """Return all canonical food names (for autocomplete or listing)."""
    return [item["name"] for item in FOOD_DATABASE]
