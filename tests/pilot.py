from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as api:
    browser = api.chromium.launch()
    for width in (360, 1280):
        p = browser.new_page(viewport={"width": width, "height": 800})
        p.set_default_timeout(1800)
        p.goto((Path(__file__).resolve().parents[1]/"frontend/index.html").as_uri())
        def click(name):
            p.get_by_role("button", name=name, exact=True).click()
            assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
        click("Sales")
        p.fill("input", "<b>Example</b>")
        click("Add prospect")
        assert not p.locator("article b").count()
        p.fill("textarea", "First")
        click("Submit for review")
        assert not p.locator("input").count()
        click("Revise")
        p.fill("textarea", "Second")
        click("Resubmit")
        click("Approve")
        p.fill("input", "Demo receipt")
        click("Log handoff")
        click("Finance")
        for kind, amount in [("Receipt","3000"),("Expense","100")]:
            p.select_option("select",kind)
            p.fill("[name=amount]",amount)
            p.fill("[name=ref]","Demo")
            click("Record entry")
        p.reload()
        click("Finance")
        assert "2,900" in p.inner_text("section")
        click("Review")
        assert "Demo receipt" in p.inner_text("main")
        click("Team")
        assert p.locator("article").count() == 10
        print(width, "passed")
    browser.close()
