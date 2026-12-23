from playwright.sync_api import sync_playwright
import json, time, os, threading
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
from urllib.parse import urlsplit

names = ["singles-half", "couples", "singles", "vault"]
products = [
    dict(
        id=i + 1,
        title=title,
        description="A miniature keepsake made from your favourite reference.",
        collection_id=g,
        price=500,
        price_4in=500,
        price_6in=750,
        price_8in=1000,
        images=[],
        image="/collection.webp#" + g.removesuffix("-half"),
        is_popular=True,
        rating=0,
        reviews=0,
    )
    for i, (g, title) in enumerate(
        zip(
            names,
            ["Half portrait", "Wedding Couple", "Doctor Miniature", "Ripple Vase"],
        )
    )
]
products[0]["size_prices"] = {"3": 500, "10.5": 750}
saved = []
ref = "sim_" + "a" * 32


defaults = []
requests = []


def intercept(route):
    r = route.request
    u = urlsplit(r.url)
    if u.hostname == "127.0.0.1":
        return route.continue_()
    h = {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "*",
        "Access-Control-Allow-Methods": "*",
    }
    if r.method == "OPTIONS":
        return route.fulfill(status=204, headers=h)

    def out(data):
        return route.fulfill(json=data, headers=h)

    if u.path == "/auth/v1/settings":
        return out({"external": {"phone": True}})
    if u.path == "/auth/v1/otp":
        requests.append(r.post_data_json)
        return out({})
    if u.path == "/auth/v1/verify":
        assert (
            r.post_data_json["type"] == "sms" and r.post_data_json["token"] == "123456"
        )
        return out(dict(auth, expires_in=3600, token_type="bearer"))
    if u.path == "/rest/v1/delivery_defaults":
        if r.method == "POST":
            defaults[:] = [r.post_data_json]
        return out(defaults)
    if u.path == "/rest/v1/orders":
        return out(saved)
    if u.path == "/api/photos/abc.jpg":
        return route.fulfill(path="frontend/public/sample.png", headers=h)
    if u.path == "/api/simulation":
        for i, row in enumerate(r.post_data_json):
            assert "Corrected" in row["address"]
            saved.append(
                dict(
                    row,
                    id=str(i),
                    product_title=products[i]["title"],
                    product_image=products[i]["image"],
                    created_at="2026-12-21T12:00:00Z",
                    reserved_until=time.strftime(
                        "%Y-%m-%dT%H:%M:%SZ", time.gmtime(time.time() + 900)
                    ),
                    payment_status="pending",
                    status="pending",
                    razorpay_order_id=ref,
                )
            )
        return out(dict(razorpay_order_id=ref))
    if u.path.endswith("/check"):
        return out(
            dict(razorpay_order_id=ref, state="resume", simulated=True, amount=125000)
        )
    if u.path == "/api/simulation/" + ref:
        for row in saved:
            row.update(payment_status="paid", status="processing")
        return out(dict(state="paid"))
    if u.path == "/rest/v1/products":
        return out(products)
    if u.path == "/rest/v1/reviews":
        return out([])
    if u.path == "/api/intake":
        if r.method == "PUT":
            controls.update(r.post_data_json)
        return out(controls)
    if u.path == "/api/orders" or u.path.startswith("/api/finance/"):
        return out([])
    if u.path == "/api/auth/role":
        return out(dict(role="admin"))
    if u.path == "/api/photos":
        return out(dict(path="fixture/abc.jpg"))
    if u.path.startswith("/api/products/"):
        saved.append(r.post_data_json)
        return out(dict(id=4, **saved[-1]))
    if u.path == "/healthz":
        return out(dict(payments="disabled", simulator=True))

    return route.abort()


server = ThreadingHTTPServer(
    ("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory="frontend/dist")
)
threading.Thread(target=server.serve_forever, daemon=True).start()
errors = []
controls = dict(revision=0, paused=False, daily_units=None)
with sync_playwright() as p:
    b = p.chromium.launch(
        executable_path=os.getenv("CHROME"), args=["--no-sandbox"], timeout=120000
    )
    t = b.new_page(viewport={"width": 1440, "height": 960})
    t.route("**/*", intercept)
    t.set_default_timeout(60000)
    t.on("pageerror", lambda e: errors.append(str(e)))
    t.on(
        "dialog",
        lambda d: (
            d.accept()
            if d.type == "confirm"
            else (errors.append(d.message), d.dismiss())
        ),
    )
    auth = dict(
        access_token="fixture",
        refresh_token="fixture",
        expires_at=int(time.time()) + 3600,
        user=dict(id="fixture", email="test@example.invalid", user_metadata={}),
    )
    t.add_init_script(
        "localStorage.setItem('sb-wperpxdowjrqmrdikpzy-auth-token',"
        + json.dumps(json.dumps(auth))
        + ")"
    )

    def shot(name):
        assert t.evaluate("innerWidth===document.documentElement.scrollWidth"), name
        print(
            name,
            t.evaluate("[innerWidth,document.documentElement.scrollWidth]"),
            flush=True,
        )

    def go(hash):
        t.evaluate("v=>location.hash=v", hash)
        t.wait_for_timeout(800)

    t.goto(
        f"http://127.0.0.1:{server.server_port}/",
        wait_until="domcontentloaded",
        timeout=90000,
    )
    t.locator(".gift-card").first.wait_for()
    shot("P4-Shop")
    t.locator(".unboxing:not([data-active=loading])").wait_for(state="attached")
    if t.locator(".parcel").is_visible():
        t.locator(".unwrap").click()
        t.get_by_role("button", name="Wrap again").wait_for()
        t.locator(".unwrap").click()
        t.get_by_role("button", name="Scroll to unwrap").wait_for()
    t.emulate_media(reduced_motion="reduce")
    t.locator(".parcel").wait_for(state="hidden")
    assert t.locator(".portrait img").is_visible()
    assert not t.locator(".unwrap").is_visible()
    assert t.locator(".gift-mark svg").count() >= 3
    go("#collections/vault")
    assert t.locator(".gift-card").count() == 1
    go("#collections/custom")
    assert t.locator(".directory nav a").count() == 12
    assert t.locator(".directory nav img").count() == 12
    t.locator('.directory a[href="#collections/pets"]').click()
    t.get_by_role("heading", name="Pet Miniatures").wait_for()
    go("#collections/custom")
    assert t.locator(".gift-card").count() == 3
    t.locator('.portraits a[href="#collections/singles-half"]').click()
    t.locator(".trail").wait_for()
    assert t.locator(".gift-card").count() == 1
    assert "Half portrait" in t.locator(".gift-card").inner_text()
    t.locator(".gift-card").first.focus()
    t.keyboard.press("Enter")
    t.locator(".details .primary").wait_for()
    assert not t.evaluate(
        "performance.getEntriesByType('resource').some(r=>r.name.includes('razorpay.com'))"
    )
    t.set_viewport_size({"width": 390, "height": 844})
    shot("P4-Mobile")
    go("#product/1")
    t.locator(".size-options button").nth(1).click()
    shot("P4-Half")
    t.locator(".details .primary").click()
    assert "750" in t.locator(".size-btn-option.active").inner_text()
    t.locator("#cust-photo-upload").set_input_files("frontend/public/sample.png")
    t.locator(".cust-preview-image").wait_for()
    t.locator(".customize-modal button").last.click()
    t.locator(".cart-drawer").wait_for()
    shot("P4-Cart")
    t.reload(wait_until="domcontentloaded")
    t.locator(".cart-badge").first.wait_for()
    go("#product/2")
    t.locator(".details .primary").click()
    t.locator("#cust-photo-upload").set_input_files("frontend/public/sample.png")
    t.locator(".cust-preview-image").wait_for()
    t.locator(".customize-modal button").last.click()
    t.locator(".cart-drawer").wait_for()
    shot("Cart")
    t.locator(".cart-checkout-btn").click()
    t.locator("#cart-ship-name").fill("Test Buyer")
    t.get_by_label("Area or locality").fill("Fort")
    t.get_by_label("City", exact=True).fill("Mumbai")
    t.get_by_label("State or UT").fill("Maharashtra")
    t.locator(".remember input").check()
    t.locator("#cart-ship-mobile").fill("9999999999")
    t.locator("#cart-ship-address").fill("Old street")
    t.locator(".pin-field input").fill("400001")
    t.locator(".cart-checkout-btn").click()
    t.locator(".delivery-review button").click()
    t.locator("#cart-ship-address").fill("Corrected street, Mumbai")
    t.locator(".cart-checkout-btn").click()
    assert defaults[0]["street"] == "Old street"
    shot("Review")
    t.locator(".cart-checkout-btn").click()
    t.locator(".receipt").wait_for()
    assert len(saved) == 2 and saved[0]["selected_size"] == '10.5"'
    t.reload(wait_until="domcontentloaded")
    t.get_by_text("Check payment status").click()
    t.get_by_text("No payment received yet.", exact=False).wait_for()
    t.get_by_text("Simulate payment", exact=False).click()
    t.get_by_text("Payment confirmed").wait_for()
    t.evaluate('window.scrollTo({top:0,behavior:"instant"})')
    shot("P4-receipt")
    t.set_viewport_size({"width": 1280, "height": 900})
    shot("P4-desktop")
    assert t.locator(".receipt-line").count() == 2
    go("#profile")
    t.get_by_text("Edit address").wait_for()
    assert "Old street" in t.locator(".account-page").inner_text()
    shot("Profile")
    t.get_by_text("Shopping cart (0)", exact=True).click()
    t.locator(".bag-empty").wait_for()
    t.keyboard.press("Escape")
    go("#admin")
    t.locator(".intake summary").click()
    t.locator("input[name=units]").fill("12")
    t.locator("input[name=paused]").check()
    t.locator(".intake button").click()
    t.get_by_text("Checkout settings saved.").wait_for()
    assert controls["paused"] and controls["daily_units"] == 12
    t.get_by_text("Products", exact=True).first.click()
    t.locator(".admin-add-btn").click()
    t.locator("#prod-collection").select_option("couples")
    t.locator("#statue-style").select_option("couples-half")
    assert t.locator("#statue-style").input_value() == "couples-half"
    t.locator("#prod-collection").select_option("pets")
    assert t.locator("#statue-style").count() == 0
    t.locator(".kind-switch button").last.click()
    assert t.locator("#prod-collection").count() == 0
    for register in [True, False]:
        page = b.new_page(viewport={"width": 390, "height": 844})
        page.route("**/*", intercept)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(f"http://127.0.0.1:{server.server_port}/")
        page.get_by_label("Profile", exact=True).click()
        if register:
            page.get_by_role("button", name="Register", exact=True).click()
        page.get_by_text("Mobile OTP").click()
        if register:
            page.get_by_label("Full name", exact=True).fill("Test User")
        page.get_by_label("Indian mobile number", exact=False).fill("9999999999")
        page.get_by_text("Send OTP").click()
        page.get_by_label("Verification code").fill("123456")
        assert requests[-1]["create_user"] == register
        assert requests[-1]["phone"] == "+919999999999"
        page.get_by_text("Verify code").click()
        page.locator(".cart-icon-btn").first.wait_for()
        page.close()
    assert not errors, errors
    print("PASS")
    b.close()
