"""Add a task to the sample page and complete it."""

from pathlib import Path

from playwright.sync_api import expect

PAGE = Path(__file__).with_name("task_list.html").as_uri()


def run(rec, task: str) -> None:
    rec.page.goto(PAGE)
    rec.pause(1)
    rec.type("#task", task)
    rec.click("button")
    item = rec.page.locator("li", has_text=task)
    expect(item).to_be_visible()
    rec.click(item.locator("input"))
    expect(item.locator("input")).to_be_checked()
    rec.pause(1)
