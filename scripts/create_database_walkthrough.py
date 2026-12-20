"""Create the landscape database walkthrough from the project's MySQL screenshots."""
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / ".tools" / "python"))

from reportlab.lib.colors import HexColor
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

SCREENS = ROOT / "docs/screenshots/database"
OUTPUT = ROOT / "output/pdf/Digital-Tailor-Database-Walkthrough.pdf"
W, H = 1600, 900
INK, PURPLE, PLUM, MUTED, GOLD, PAPER, WHITE = map(
    HexColor, ("#242136", "#5B21B6", "#331C60", "#514962", "#D7AF62", "#F7F6FC", "#FFFFFF")
)

# Each example uses the sample records in the corresponding query result.
SLIDES = [
    ("customers", "Customers",
     "The shop keeps contact details and preferences for each customer, including walk-ins.",
     "Leila Haddad’s customer ID is c1. Her notes say she prefers a relaxed fit."),
    ("user_accounts", "User accounts",
     "Each login has a role that determines what the person can do in the system.",
     "Leila’s login (a1) links to customer c1. Sulaiman (a2) is a helper and Mahmoud (a3) is the senior tailor."),
    ("designs", "Designs",
     "The design catalog groups garments by category and tracks which designs customers can see.",
     "The Everyday Blazer belongs to Suits & Jackets. Its active flag is 1, so it appears in the catalog."),
    ("fabrics", "Fabrics",
     "The catalog lists each fabric’s material, color, price per meter and reorder level.",
     "Midnight Wool (f2) costs $48 per meter. Its reorder level is 4 meters."),
    ("orders", "Orders",
     "An order links a customer to a service, its current status, the assigned tailor and the agreed price.",
     "Sulaiman (a2) is working on Leila’s order AT-1001. The agreed price is $180."),
    ("measurements", "Measurements",
     "Tailors record measurements in centimeters for each order. A new revision preserves the earlier values.",
     "Order AT-1001 has a chest measurement of 92 cm and a sleeve length of 58 cm."),
    ("fittings", "Fittings",
     "Each fitting records the appointment, the outcome and any changes the tailor needs to make.",
     "For order AT-1003, the tailor needs to take in the waist by 2 cm. A second fitting is scheduled."),
    ("order_events", "Order history",
     "Each event records what happened to an order, when it happened and which account made the change.",
     "Leila placed order AT-1001 through her account (a1). Sulaiman (a2) entered AT-1002 at the shop."),
    ("order_fabric_lines", "Fabric for each order",
     "Each line connects an order to a fabric and records the quantity and price per meter.",
     "The first line links order AT-1001 to 3 meters of Midnight Wool (f2) at $48 per meter."),
    ("stock_movements", "Stock movements",
     "Each movement records a change in the amount of fabric on hand or reserved for orders.",
     "Order AT-1001 reserves 3 of the 18 meters of Midnight Wool, leaving 15 meters for other orders."),
    ("payments", "Payments and refunds",
     "Each payment or refund has its own entry with the order, amount, payment method and receipt reference.",
     "Receipt RCPT-001 records a $60 payment on order AT-1001. That leaves $120 of the $180 total due."),
    ("tracking_links", "Tracking links",
     "This table records when the shop issues a tracking link, when it expires and whether staff revoked it.",
     "The link for AT-1001 lasts one year. A NULL value in revoked_at means the link has never been revoked."),
]


def fonts():
    for name, file in [("Regular", "segoeui.ttf"), ("Bold", "segoeuib.ttf"), ("Serif", "georgia.ttf")]:
        path = Path("C:/Windows/Fonts") / file
        pdfmetrics.registerFont(TTFont(name, str(path)))


def label(c, value, x, top, size, font="Regular", color=INK, width=None):
    length = pdfmetrics.stringWidth(value, font, size)
    if length > (width or W - x):
        raise ValueError(f"Text exceeds the slide: {value}")
    c.setFont(font, size)
    c.setFillColor(color)
    c.drawString(x, H - top, value)


def paragraph(c, value, x, top, width, size, color=INK):
    line = ""
    for word in value.split():
        trial = (line + " " + word).strip()
        if pdfmetrics.stringWidth(trial, "Regular", size) > width:
            label(c, line, x, top, size, color=color, width=width)
            top += size * 1.45
            line = word
        else:
            line = trial
    label(c, line, x, top, size, color=color, width=width)


def stitch(c, x, y, end):
    c.saveState()
    c.setStrokeColor(GOLD)
    c.setLineWidth(2)
    c.setDash(9, 7)
    c.line(x, H - y, end, H - y)
    c.restoreState()


def cover(c):
    c.bookmarkPage("cover")
    c.addOutlineEntry("The Good Fit | MySQL database", "cover")
    c.setFillColor(PLUM)
    c.rect(0, 0, W, H, stroke=0, fill=1)
    # Fill the right panel with the same tailoring photo as the web app.
    photo = ImageReader(str(ROOT / "public/images/hero.jpg"))
    iw, ih = photo.getSize()
    panel = 735
    c.saveState()
    path = c.beginPath()
    path.rect(W - panel, 0, panel, H)
    c.clipPath(path, stroke=0)
    c.drawImage(photo, W - (panel + iw * H / ih) / 2, 0, iw * H / ih, H)
    c.restoreState()
    label(c, "CSCI490    /    SENIOR PROJECT", 80, 94, 21, "Bold", GOLD)
    stitch(c, 80, 130, 775)
    label(c, "The Good Fit", 76, 342, 99, "Serif", WHITE, 730)
    label(c, "MySQL database walkthrough", 82, 427, 46, "Bold", WHITE, 720)
    paragraph(c, "Explore the shop’s 12 tables through sample orders, fabric reservations and payments.",
              82, 526, 660, 31, WHITE)
    label(c, "Digital Tailor Management System", 82, 785, 25, "Bold", WHITE)
    label(c, "LIU, Al Khyara - West Bekaa", 82, 826, 22, "Regular", WHITE)
    c.showPage()


def result(c, shot, x, top, width, height):
    # The screenshot header is repeated by the slide. Keep the complete SQL and all rows.
    iw, ih = shot.getSize()
    left, start, bottom = 40, 155, 40
    if iw != 1380:
        raise ValueError("Check the screenshot layout before changing the crop.")
    grid_w, grid_h = iw - 2 * left, ih - start - bottom
    scale = min(width / grid_w, height / grid_h)
    dx = x + (width - grid_w * scale) / 2
    dy = H - top - (height + grid_h * scale) / 2
    c.saveState()
    path = c.beginPath()
    path.rect(dx - 8, dy - 12, grid_w * scale + 16, grid_h * scale + 22)
    c.clipPath(path, stroke=0)
    c.drawImage(shot, dx - left * scale, dy - bottom * scale, iw * scale, ih * scale)
    c.restoreState()


def slide(c, number, entry):
    table, title, intro, example = entry
    shot = ImageReader(str(SCREENS / f"{number:02d}-{table}.png"))
    c.bookmarkPage(table)
    c.addOutlineEntry(f"{number:02d}  {title}", table)
    c.setFillColor(PAPER)
    c.rect(0, 0, W, H, stroke=0, fill=1)
    c.setFillColor(PURPLE)
    c.rect(0, H - 8, W, 8, stroke=0, fill=1)
    label(c, "THE GOOD FIT    /    MYSQL DATABASE", 65, 57, 18, "Bold", PURPLE)
    index = f"{table}      /      {number:02d} OF {len(SLIDES):02d}"
    label(c, index, W - 65 - pdfmetrics.stringWidth(index, "Bold", 18), 57, 18, "Bold", PURPLE)
    if table == "measurements":
        # Give the long result the full slide height so all 16 rows stay visible.
        label(c, title, 64, 234, 46, "Bold")
        paragraph(c, intro, 65, 302, 380, 28, MUTED)
        stitch(c, 65, 535, 425)
        label(c, "EXAMPLE", 65, 588, 18, "Bold", PURPLE)
        paragraph(c, example, 65, 640, 370, 26)
        result(c, shot, 485, 89, 1050, 760)
    else:
        label(c, title, 62, 134, 54, "Bold")
        label(c, intro, 65, 185, 28, color=MUTED, width=1470)
        result(c, shot, 65, 219, 1470, 553)
        stitch(c, 65, 806, 1535)
        label(c, "EXAMPLE", 65, 855, 18, "Bold", PURPLE)
        label(c, example, 193, 857, 25, width=1342)
    c.showPage()


if __name__ == "__main__":
    fonts()
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    pdf = canvas.Canvas(str(OUTPUT), pagesize=(W, H), pageCompression=1)
    pdf.setCreator("The Good Fit")
    pdf.setTitle("The Good Fit | MySQL Database Walkthrough")
    pdf.setAuthor("The Good Fit Senior Project")
    pdf.setSubject("The 12 MySQL tables in the Digital Tailor Management System")
    cover(pdf)
    for index, item in enumerate(SLIDES, start=1):
        slide(pdf, index, item)
    pdf.save()
    print(f"Created {1 + len(SLIDES)} slides in {OUTPUT}")
