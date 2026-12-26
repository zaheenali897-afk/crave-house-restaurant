"""Sample content for load_starter. Names, prices and texts are starting points to edit in the dashboard."""

ADDON_GROUPS = [
    ("meal", {"name": "Make it a meal", "help_text": "Fries and a drink on the side."},
     [("House fries and mint lemonade", 450), ("Parmesan fries and mint lemonade", 590)]),
    ("extras", {"name": "Build it up", "max_select": 5},
     [("Extra cheese", 90), ("Extra beef patty", 320), ("Fried onions", 80), ("Pickles", 50), ("Jalapeños", 60)]),
    ("sauce", {"name": "Dips", "max_select": 4},
     [("House sauce", 70), ("Garlic mayo", 70), ("Hot honey", 90), ("Smoky barbecue", 70)]),
    ("heat", {"name": "How hot?", "min_select": 1}, [("Mild", 0), ("Hot", 0), ("Extra hot", 0)]),
    ("top", {"name": "On top", "max_select": 3}, [("Whipped cream", 60), ("Chocolate sauce", 60), ("Cookie crumbs", 70)]),
]

BURGER = {"addons": ["meal", "extras", "sauce"], "allergens": "Gluten, milk, egg, mustard, sesame"}
CHICKEN = {"allergens": "Gluten, milk, egg, mustard"}

MENU = [
    ("burgers", "Burgers", "Smashed, stacked and dripping.", "cat-burgers", [
        {**BURGER, "name": "House Stack", "slug": "house-stack", "pictures": ["house-stack", "house-stack-2", "house-stack-3"],
         "summary": "Beef patties, melted cheddar, pickles and house sauce in a toasted sesame bun.",
         "description": "The one the house is named for. Beef pressed hard on a hot plate until the edges crisp, cheddar laid on while it is still sizzling, then lettuce, tomato, red onion, pickles and a heavy spoon of house sauce.",
         "ingredients": "Beef, cheddar, sesame bun, lettuce, tomato, red onion, pickles, house sauce",
         "sizes": [("Single", "One patty, one cheese", 790), ("Double", "Two patties, two cheese", 1090), ("Triple", "Three patties, three cheese", 1390)],
         "is_featured": True, "prep_minutes": 15},
        {**BURGER, "name": "Smokehouse", "slug": "smokehouse", "pictures": ["smokehouse"],
         "summary": "Charred double beef, two cheeses, pickles and smoky barbecue sauce.",
         "description": "Cooked a shade darker on purpose. Two patties with a hard char, cheese melted down the sides, sharp pickles and barbecue sauce that gets everywhere.",
         "ingredients": "Beef, cheddar, mozzarella, bun, pickles, smoky barbecue sauce",
         "sizes": [("Double", "Two patties", 1190), ("Triple", "Three patties", 1490)], "is_featured": True, "prep_minutes": 18},
        {**BURGER, "name": "The Original", "slug": "the-original", "is_bestseller": True, "pictures": ["original", "original-2"],
         "summary": "One beef patty, cheese, tomato, onion and plenty of lettuce.",
         "description": "Nothing to hide behind. A single thick patty, a slice of cheese, crisp salad and a soft sesame bun.",
         "ingredients": "Beef, cheese, sesame bun, lettuce, tomato, onion, mayonnaise", "price": 690, "prep_minutes": 12},
        {**BURGER, "name": "Mushroom Melt", "slug": "mushroom-melt", "pictures": ["mushroom-melt"],
         "summary": "Thick beef patty under sliced mushrooms and melted cheese, with rocket and pickles.",
         "description": "Mushrooms cooked down until they are almost sauce, spooned over a thick patty and sealed with melted cheese.",
         "ingredients": "Beef, mushrooms, mozzarella, rocket, pickles, tomato, house sauce, bun", "price": 990, "prep_minutes": 18},
        {**BURGER, "name": "Mustard Melt", "slug": "mustard-melt", "pictures": ["mustard-melt"],
         "summary": "Beef, molten cheddar, greens and a sharp mustard sauce on a glazed bun.",
         "description": "Cheddar poured over the patty while the plate is still hot, with mustard to cut straight through it.",
         "ingredients": "Beef, cheddar, mustard sauce, salad leaves, pickles, glazed bun", "price": 890, "prep_minutes": 15},
        {**BURGER, "name": "Garden Stack", "slug": "garden-stack", "pictures": ["garden-stack"], "label": "Vegetarian",
         "summary": "Crisp grain and vegetable patty with tomato, avocado and herbs.",
         "description": "A patty with real crunch, thick tomato, crushed avocado and a handful of herbs. No beef missed.",
         "ingredients": "Grains, vegetables, tomato, avocado, herbs, bun", "allergens": "Gluten, egg, sesame", "price": 750, "prep_minutes": 15},
    ]),
    ("chicken", "Chicken", "Brined, floured and fried until it shatters.", "fried-chicken-2", [
        {**CHICKEN, "name": "Slaw Chicken Sandwich", "slug": "slaw-chicken-sandwich", "pictures": ["slaw-chicken"], "addons": ["heat", "meal", "sauce"],
         "summary": "Crispy fried chicken, spicy slaw and pickles in a glazed bun.",
         "description": "A fried chicken thigh that hangs out of the bun, buried under creamy slaw with a slow burn.",
         "ingredients": "Chicken thigh, cabbage slaw, pickles, chilli mayonnaise, spring onion, glazed bun", "price": 850, "is_featured": True, "prep_minutes": 16},
        {**CHICKEN, "name": "Fried Chicken", "slug": "fried-chicken", "is_bestseller": True, "pictures": ["fried-chicken", "fried-chicken-2"], "addons": ["heat", "sauce"], "variation_label": "Pieces",
         "summary": "On the bone, double floured, properly crunchy.",
         "description": "Drumsticks and thighs, soaked overnight in spiced buttermilk and floured twice so the crust stays loud all the way home.",
         "ingredients": "Chicken on the bone, buttermilk, seasoned flour, spices",
         "sizes": [("3 pieces", "", 790), ("6 pieces", "", 1450), ("12 pieces", "Feeds four", 2750)], "prep_minutes": 20},
        {**CHICKEN, "name": "Chicken Tenders", "slug": "chicken-tenders", "is_bestseller": True, "pictures": ["tenders", "tenders-2"], "addons": ["sauce"], "variation_label": "Pieces",
         "summary": "Breaded breast strips with a creamy dip.", "description": "Whole strips of breast in a rough golden crumb. One dip is included; two is better.",
         "ingredients": "Chicken breast, breadcrumbs, egg, spices, creamy dip", "sizes": [("4 pieces", "", 690), ("8 pieces", "", 1250)], "prep_minutes": 14},
        {**CHICKEN, "name": "Buffalo Wings", "slug": "buffalo-wings", "pictures": ["buffalo-wings"], "addons": ["heat", "sauce"], "variation_label": "Pieces",
         "summary": "Tossed in hot butter sauce, with a cool white dip.", "description": "Fried crisp, then thrown around a bowl of buttery hot sauce until every one is coated.",
         "ingredients": "Chicken wings, hot sauce, butter, spring onion, white dip", "sizes": [("6 pieces", "", 750), ("12 pieces", "", 1390)], "prep_minutes": 18},
        {**CHICKEN, "name": "Sesame Glazed Wings", "slug": "sesame-glazed-wings", "is_bestseller": True, "pictures": ["sesame-wings"], "addons": ["sauce"], "variation_label": "Pieces",
         "summary": "Sticky, sweet and smoky, with pickled onion.", "description": "Lacquered in a dark sweet glaze and finished with sesame. Bring napkins.",
         "ingredients": "Chicken wings, soy glaze, sesame, pickled red onion, yoghurt dip", "allergens": "Soy, sesame, milk, gluten", "sizes": [("6 pieces", "", 790), ("12 pieces", "", 1450)], "prep_minutes": 18},
        {**CHICKEN, "name": "Firecracker Bites", "slug": "firecracker-bites", "pictures": ["firecracker-bites"], "label": "New",
         "summary": "Crispy chicken bites in a sticky chilli glaze.", "description": "Bite-sized, glossy and hotter than they look. Fresh herbs and a cooling dip on the side.",
         "ingredients": "Chicken, chilli glaze, coriander, cooling dip", "price": 720, "prep_minutes": 14},
    ]),
    ("fries", "Fries", "Cut thick, fried twice.", "cat-fries", [
        {"name": "House Fries", "slug": "house-fries", "is_bestseller": True, "pictures": ["house-fries", "house-fries-2"], "addons": ["sauce"],
         "summary": "Fried twice, salted once.", "description": "First a slow fry to cook them through, then a fast one for the crunch.",
         "ingredients": "Potatoes, sea salt", "sizes": [("Regular", "", 290), ("Large", "For sharing", 450)], "prep_minutes": 8},
        {"name": "Loaded Parmesan Fries", "slug": "loaded-parmesan-fries", "pictures": ["parmesan-fries"], "addons": ["sauce"],
         "summary": "House fries under a drift of parmesan and herbs.", "description": "Hot fries, a storm of finely grated parmesan and chopped parsley. It melts on the way to the table.",
         "ingredients": "Potatoes, parmesan, parsley, garlic oil", "allergens": "Milk", "price": 490, "is_featured": True, "prep_minutes": 10},
        {"name": "Garlic Dip Fries", "slug": "garlic-dip-fries", "pictures": ["garlic-fries"], "addons": ["sauce"],
         "summary": "Thick-cut fries with a full pot of garlic mayo.", "description": "Skin-on and thick, with enough garlic mayo to reach the last one.",
         "ingredients": "Potatoes, garlic mayonnaise", "allergens": "Egg", "price": 420, "prep_minutes": 10},
        {"name": "Onion Rings", "slug": "onion-rings", "pictures": ["onion-rings"], "addons": ["sauce"],
         "summary": "Whole rings in a craggy golden crumb.", "description": "Thick slices of onion that go soft and sweet inside the crust.",
         "ingredients": "Onion, breadcrumbs, batter", "allergens": "Gluten, egg", "price": 390, "prep_minutes": 10},
    ]),
    ("combos", "Combos", "The whole craving on one tray.", "cat-combos", [
        {"name": "House Combo", "slug": "house-combo", "pictures": ["house-combo"], "addons": ["sauce"],
         "summary": "The Original, a cup of house fries and a mint lemonade.", "description": "Burger, fries, drink. Sorted.",
         "ingredients": "The Original, house fries, mint lemonade", "allergens": "Gluten, milk, egg, sesame", "price": 1290, "sale_price": 1150, "prep_minutes": 18},
        {"name": "Double Down", "slug": "double-down", "pictures": ["double-combo"], "addons": ["sauce"],
         "summary": "A double House Stack with a pile of fries that should be for two.", "description": "The double, large fries and a drink of your choice at the counter.",
         "ingredients": "House Stack Double, large house fries, mint lemonade", "allergens": "Gluten, milk, egg, mustard, sesame", "price": 1690, "prep_minutes": 20},
        {"name": "Slider Box", "slug": "slider-box", "pictures": ["slider-box"], "addons": ["sauce"],
         "summary": "Three small burgers over a tray of fries, with two dips.", "description": "Made for passing around. Three sliders, a full tray of fries, ketchup and garlic mayo.",
         "ingredients": "Three beef sliders, house fries, ketchup, garlic mayonnaise", "allergens": "Gluten, milk, egg, sesame", "price": 1890, "prep_minutes": 22},
    ]),
    ("drinks", "Drinks", "Shakes thick enough to fight the straw.", "cat-drinks", [
        {"name": "Cookie Shake", "slug": "cookie-shake", "is_bestseller": True, "pictures": ["cookie-shake", "cookie-shake-2"], "addons": ["top"],
         "summary": "Vanilla ice cream blended with chocolate cookies.", "description": "More cookie than is strictly sensible, blended thick and finished with chocolate.",
         "ingredients": "Milk, vanilla ice cream, chocolate cookies, chocolate sauce", "allergens": "Milk, gluten, soy", "price": 590, "prep_minutes": 6},
        {"name": "Chocolate Shake", "slug": "chocolate-shake", "pictures": ["chocolate-shake"], "addons": ["top"],
         "summary": "Dark chocolate, ice cream and nothing shy about it.", "description": "Chocolate through the shake, down the glass and over the top.",
         "ingredients": "Milk, chocolate ice cream, dark chocolate sauce, cream", "allergens": "Milk, soy", "price": 560, "prep_minutes": 6},
        {"name": "Strawberry Shake", "slug": "strawberry-shake", "pictures": ["strawberry-shake"], "addons": ["top"],
         "summary": "Real strawberries, cold milk, vanilla ice cream.", "description": "Pink because of the fruit.",
         "ingredients": "Strawberries, milk, vanilla ice cream", "allergens": "Milk", "price": 560, "prep_minutes": 6},
        {"name": "Mint Lemonade", "slug": "mint-lemonade", "pictures": ["mint-lemonade"],
         "summary": "Lemon, lime and mint over ice.", "description": "Squeezed, not poured from a bottle. The best thing next to anything fried.",
         "ingredients": "Lemon, lime, mint, sugar, sparkling water", "price": 320, "prep_minutes": 4},
        {"name": "Berry Slush", "slug": "berry-slush", "pictures": ["berry-slush"],
         "summary": "Frozen red berries crushed with basil.", "description": "Ice cold and sharp, with basil on top.",
         "ingredients": "Mixed berries, basil, lemon, ice", "price": 420, "prep_minutes": 5},
    ]),
    ("desserts", "Desserts", "You said you were full.", "cat-desserts", [
        {"name": "Caramel Brownie Sundae", "slug": "caramel-brownie-sundae", "pictures": ["caramel-brownie"], "addons": ["top"],
         "summary": "Warm brownie, vanilla ice cream, hot caramel.", "description": "The caramel goes on last, so it reaches you still running.",
         "ingredients": "Chocolate brownie, vanilla ice cream, caramel, wafer", "allergens": "Milk, gluten, egg, soy", "price": 620, "is_featured": True, "prep_minutes": 8},
        {"name": "Fudge Brownie", "slug": "fudge-brownie", "is_bestseller": True, "pictures": ["fudge-brownie"], "summary": "Dense, dark and barely set.",
         "description": "Baked just long enough to hold together, then drizzled with chocolate.", "ingredients": "Dark chocolate, butter, eggs, flour, sugar", "allergens": "Milk, gluten, egg", "price": 390, "prep_minutes": 4},
        {"name": "Cookie Sundae", "slug": "cookie-sundae", "pictures": ["cookie-sundae"], "addons": ["top"], "summary": "Chocolate mousse, cream and crushed cookies in layers.",
         "description": "Dig to the bottom for the good spoonful.", "ingredients": "Chocolate mousse, whipped cream, chocolate cookies", "allergens": "Milk, gluten, soy", "price": 540, "prep_minutes": 6},
        {"name": "Blueberry Cheesecake", "slug": "blueberry-cheesecake", "pictures": ["blueberry-cheesecake"], "summary": "Cold cheesecake, warm blueberries, biscuit crust.",
         "description": "A thick slice with blueberries cooked down until they shine.", "ingredients": "Cream cheese, blueberries, biscuit, butter", "allergens": "Milk, gluten, egg", "price": 560, "prep_minutes": 4},
    ]),
]


def layer(name, note, image, shift, anchor):
    return {"name": name, "note": note, "image": f"layer-{image}", "shift": shift, "anchor": anchor}


HOMEPAGE = [
    ("hero", {
        "headline": "Give in to it.",
        "description": "Smashed beef, loud chicken and fries worth fighting over. Made when you order, not before.",
        "primary_label": "Order now", "primary_link": "/menu", "secondary_label": "See the House Stack", "secondary_link": "/menu/house-stack",
        "burger": ("layer-whole", "The House Stack: two beef patties, cheddar, tomato, lettuce and house sauce in a sesame bun"),
        "scene_title": "Nine layers. One bite.", "scene_text": "The House Stack is built in this order for a reason: sauce up top, pickles down low, cheese on everything hot.",
        "scene_link_label": "Get the House Stack", "scene_link": "/menu/house-stack",
        "layers": [
            layer("Sesame crown", "Toasted cut side down", "crown", -30, 30),
            layer("House sauce", "Tangy, smoky, a little sweet", "sauce", -29, 45),
            layer("Lettuce", "Cold crunch", "lettuce", -16, 46),
            layer("Tomato and onion", "Sliced to order", "tomato", -7, 50),
            layer("Cheddar", "On while the beef still sizzles", "cheese", -3, 56),
            layer("Beef patty", "Pressed hard for crisp edges", "patty", 8, 58),
            layer("Second patty", "With its own cheese", "patty-lower", 15, 66),
            layer("Pickles", "Sharp, to cut the rich", "pickles", 24, 72),
            layer("Toasted heel", "Holds it all together", "heel", 32, 76),
        ],
    }),
    ("featured", {"title": "Start here", "text": "If it is your first time, or your fortieth, these are the ones to beat.", "limit": 4}),
    ("categories", {"title": "What are you craving?"}),
    ("bestsellers", {"title": "The regulars", "text": "What we think you will come back for.", "limit": 8}),
    ("combos", {"title": "Hungry? Go big.", "text": "Burger, fries and something cold, at a kinder price than one by one.", "category": "combos", "limit": 3}),
    ("story", {
        "title": "The house",
        "text": "Fast food was never the problem. Careless food was. So we kept the speed, the noise and the greasy fingers, and started caring about everything else.\n\nThe grill is hot, the kitchen is open and the menu is short on purpose. We would rather make thirty things properly than a hundred things quickly.\n\nCome hungry. Leave with sauce on your sleeve.",
        "image": ("kitchen-flames", "A cook working a flaming pan in a steel kitchen"), "detail_image": ("kitchen-hands", "Hands chopping greens on a white board"), "caption": "Prepared by hand, all day",
    }),
    ("ingredients", {
        "title": "Good stuff in", "text": "A burger has nowhere to hide a bad tomato.",
        "items": [
            {"name": "Beef", "note": "Coarsely ground and never packed tight, so it crisps outside and stays juicy inside.", "image": ("beef", "Raw beef cuts on a wooden board")},
            {"name": "Cheese", "note": "Sliced thick enough to melt over the edge.", "image": ("cheese", "A block of yellow cheese with tomatoes")},
            {"name": "Tomatoes", "note": "Ripe, red, and cut when your order comes in.", "image": ("tomato", "Three ripe tomatoes on the vine")},
            {"name": "Lettuce", "note": "Kept cold until the last second. That is where the crunch lives.", "image": ("lettuce", "A whole head of green lettuce")},
            {"name": "Onions", "note": "Raw and sharp in the burger, or sliced thick and fried in rings.", "image": ("onions", "A pile of red onions")},
            {"name": "Potatoes", "note": "Cut thick, fried slow, then fried again.", "image": ("potatoes", "A pile of potatoes")},
        ],
    }),
    ("banners", {}),
    ("experience", {
        "title": "Pull up a chair", "text": "Bring the group chat. We have the tables.",
        "items": [
            {"image": ("table", "Friends sharing burgers and fries, seen from above"), "caption": "Order for the table"},
            {"image": ("room-night", "A dark dining room lit by hanging lamps"), "caption": "Late, when it is best"},
            {"image": ("room-red", "A bright restaurant floor with red seating"), "caption": "Room for everyone"},
            {"image": ("room-day", "A tall industrial dining hall in daylight"), "caption": "Lunch, unhurried"},
        ],
    }),
    ("offers", {"title": "Going on now"}),
    ("reviews", {"title": "From our guests"}),
    ("delivery", {"title": "Hot at your door", "steps": [
        {"title": "Pick your craving", "text": "Choose sizes, extras and heat. The price updates as you go."},
        {"title": "We cook it then", "text": "The kitchen starts when your order comes in, not before."},
        {"title": "Follow it home", "text": "Your order page shows every step, from the grill to your street."},
    ]}),
    ("visit", {"title": "Eat with us", "text": "Straight from the grill to the table is still the best way.", "image": ("room-dark", "Dining tables in a dark wood restaurant")}),
    ("newsletter", {"title": "First dibs", "text": "New burgers and offers by email. Only when there is something to say.", "button_label": "Sign me up"}),
]

LINKS = {
    "header": [("Menu", "/menu"), ("Combos", "/menu?category=combos"), ("Our story", "/#story"), ("Delivery", "/#delivery"), ("Visit", "/#visit")],
    "footer": [("Menu", "/menu"), ("Burgers", "/menu?category=burgers"), ("Chicken", "/menu?category=chicken"), ("Your account", "/account"), ("Visit", "/#visit")],
}
SITE = {
    "tagline": "Burgers, crispy chicken and loaded fries", "footer_text": "Come hungry.",
    "seo_title": "Crave House | Burgers, crispy chicken and loaded fries",
    "seo_description": "Smashed beef burgers, crispy chicken, loaded fries and thick shakes, made when you order. Delivery and pickup from Crave House.",
    "menu_seo_title": "Menu | Crave House", "menu_seo_description": "Burgers, crispy chicken, fries, combos, shakes and desserts. See prices and order online.",
}
DELIVERY = {"delivery_fee": 150, "free_delivery_threshold": 3000, "minimum_order_amount": 500, "delivery_minutes": 40, "pickup_minutes": 20}
COUPON = {"code": "CRAVE10", "description": "Sample offer", "kind": "percent", "value": 10, "minimum_order": 1500}
PROMOTION = {"title": "10% off your next feast", "text": "Use the code at checkout on any order from Rs 1,500.", "button_label": "Order now", "link": "/menu"}
BANNERS = [
    {"placement": "announcement", "title": "Free delivery from Rs 3,000", "button_label": "Order now", "link": "/menu"},
    {"placement": "home", "title": "Two hands. No plans.", "text": "The Original: one patty, plenty of everything else.", "button_label": "Meet The Original", "link": "/menu/the-original", "image": "banner-burger"},
]
