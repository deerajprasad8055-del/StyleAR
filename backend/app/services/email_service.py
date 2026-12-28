import datetime
from html import escape
import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
import os
import json
from pathlib import Path

# Load .env explicitly from the backend directory
_env_path = Path(__file__).resolve().parent.parent.parent / ".env"
if _env_path.exists():
    from dotenv import load_dotenv
    load_dotenv(dotenv_path=_env_path, override=True)

SMTP_SERVER = "smtp.gmail.com"
SMTP_PORT = 465
SMTP_USERNAME = os.getenv("SMTP_USERNAME", "")
# Gmail App Passwords must have NO spaces
_raw_pw = os.getenv("SMTP_PASSWORD", "")
SMTP_PASSWORD = _raw_pw.replace(" ", "")

def _create_server():
    """Create an authenticated SMTP connection using SSL."""
    server = smtplib.SMTP_SSL(SMTP_SERVER, SMTP_PORT, timeout=8)
    server.login(SMTP_USERNAME, SMTP_PASSWORD)
    return server


def send_order_confirmation(customer_email: str, order_details: dict) -> bool:
    """Sends an order confirmation email to the customer."""
    if not SMTP_USERNAME or not SMTP_PASSWORD:
        return False
    try:
        now = datetime.datetime.now()
        formatted_date = now.strftime("%B %d, %Y")
        formatted_time = now.strftime("%I:%M %p")

        # Resolve items
        items = order_details.get("items", [])
        if isinstance(items, str):
            try:
                items = json.loads(items)
            except Exception:
                items = []

        # Resolve product name
        product_names = order_details.get("productName")
        if not product_names and items:
            product_names = ", ".join([it.get("name", "Product") for it in items if isinstance(it, dict)])
        if not product_names:
            product_names = "StyleAR Fashion Selection"

        # Resolve address
        address = order_details.get("address", {})
        if isinstance(address, str):
            try:
                address = json.loads(address)
            except Exception:
                address = {}

        total_price = order_details.get("totalPrice") or order_details.get("total_price") or "$0.00"
        payment_method = order_details.get("paymentMethod") or order_details.get("payment_method") or "Card"
        order_id = order_details.get("id", "StyleAR-Order")

        msg = MIMEMultipart("alternative")
        msg["From"] = SMTP_USERNAME
        msg["To"] = customer_email
        msg["Subject"] = f"Order Confirmation – {order_id}"

        product_names = escape(product_names)
        address = {k: escape(str(v)) for k, v in address.items()}
        items_html = "".join([
            f"<li>{escape(str(item.get('name', 'Product')))} - {escape(str(item.get('price', '')))}</li>"
            for item in items if isinstance(item, dict)
        ]) or "<li>Fashion Item</li>"

        body = f"""
        <div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:24px;background:#0f172a;color:#e2e8f0;border-radius:16px;">
          <h2 style="color:#60a5fa;">🛍️ Thank You for Your Order!</h2>
          <p>Your order <strong style="color:#fff;">{order_id}</strong> has been placed successfully.</p>
          <p style="color:#cbd5e1;font-size:14px;margin-bottom:24px;">Date: {formatted_date} at {formatted_time}</p>
          <table style="width:100%;border-collapse:collapse;margin:16px 0;">
            <tr><td style="padding:8px;color:#94a3b8;">Items</td><td style="padding:8px;color:#fff;font-weight:bold;">{product_names}</td></tr>
            <tr><td style="padding:8px;color:#94a3b8;">Total Price</td><td style="padding:8px;color:#fff;font-weight:bold;">{total_price}</td></tr>
            <tr><td style="padding:8px;color:#94a3b8;">Payment</td><td style="padding:8px;color:#fff;">{payment_method}</td></tr>
          </table>
          <h3 style="color:#60a5fa;">Products</h3>
          <ul style="color:#cbd5e1;padding-left:20px;margin-bottom:24px;">
            {items_html}
          </ul>
          <h3 style="color:#60a5fa;">Delivery Address</h3>
          <p style="color:#cbd5e1;">
            {address.get('fullName', '')}<br/>
            {address.get('addressLine1', '')}<br/>
            {address.get('city', '')}, {address.get('pincode', '')}
          </p>
          <p style="margin-top:24px;color:#64748b;font-size:13px;">Regards,<br/>StyleAR Team</p>
        </div>
        """
        msg.attach(MIMEText(body, "html"))

        server = _create_server()
        server.send_message(msg)
        server.quit()
        print(f"[Email] Order confirmation sent to {customer_email}")
        return True
    except Exception as e:
        print(f"[Email ERROR] Order confirmation failed (logged for offline testing): {e}")
        return False


def send_otp_email(customer_email: str, otp: str) -> bool:
    """Sends a password reset OTP to the customer."""
    try:
        msg = MIMEMultipart("alternative")
        msg["From"] = SMTP_USERNAME
        msg["To"] = customer_email
        msg["Subject"] = "Password Reset OTP – StyleAR"

        body = f"""
        <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:32px;background:#0f172a;color:#e2e8f0;border-radius:16px;">
          <div style="text-align:center;margin-bottom:24px;">
            <div style="font-size:40px;">🔐</div>
            <h2 style="color:#60a5fa;margin:8px 0;">Password Reset</h2>
            <p style="color:#94a3b8;font-size:14px;">Use the code below to reset your StyleAR password.</p>
          </div>
          <div style="background:#1e293b;border:1px solid #334155;border-radius:12px;padding:24px;text-align:center;margin:24px 0;">
            <div style="font-size:40px;font-weight:900;letter-spacing:10px;color:#60a5fa;font-family:monospace;">{otp}</div>
          </div>
          <p style="color:#64748b;font-size:13px;text-align:center;">This code expires in <strong>10 minutes</strong>. If you didn't request this, please ignore.</p>
          <p style="margin-top:24px;color:#64748b;font-size:12px;text-align:center;">Regards,<br/>StyleAR Team</p>
        </div>
        """
        msg.attach(MIMEText(body, "html"))

        server = _create_server()
        server.send_message(msg)
        server.quit()
        print(f"[Email] OTP sent to {customer_email}")
        return True
    except Exception as e:
        print(f"[Email ERROR] OTP send failed (logged for offline testing): {e}")
        return False
