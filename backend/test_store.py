import os
import tempfile
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from app.services import database


class StoreTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.enterContext(patch.object(database, "DB_PATH", os.path.join(directory.name, "test.db")))
        self.enterContext(patch.dict(os.environ, STYLEAR_ADMIN_EMAIL="", STYLEAR_ADMIN_PASSWORD=""))
        from app import main
        database.init_db()
        self.enterContext(patch.object(main, "sessions", {}))
        self.send = self.enterContext(patch.object(main, "send_order_confirmation", return_value=False))
        self.client = TestClient(main.app)
        self.addCleanup(self.client.close)
        database.create_user("admin@example.test", "test-only", "admin")
        self.admin = self.sign_in("login", "admin@example.test")
        self.customer = self.sign_in("register", "buyer@example.test")
        self.order = dict(id="AR-test", customerEmail="buyer@example.test", paymentMethod="cod",
                          totalPrice="$28.00", items=[dict(name="Tee", price="$28.00", size="M")],
                          address=dict(fullName="Test Buyer", phone="0000000000", city="Test",
                                       addressLine1="1 Test St", pincode="000000"))

    def sign_in(self, action, email):
        user = self.client.post("/" + action, json=dict(email=email, password="test-only")).json()["user"]
        return {"Authorization": "Bearer " + user["token"]}

    def test_checkout_status_and_removal(self):
        receipt = self.client.post("/order", headers=self.customer, json=self.order)
        self.assertEqual(receipt.status_code, 200, receipt.text)
        self.assertFalse(receipt.json()["emailSent"])
        self.assertEqual(self.client.post("/order", headers=self.customer, json=self.order).status_code, 409)
        self.send.assert_called_once()
        self.assertEqual(self.client.get("/admin/orders", headers=self.admin).json()["orders"][0]["id"], "AR-test")
        for status in ("Shipped", "Delivered"):
            result = self.client.post("/admin/update-order", headers=self.admin, json=dict(id="AR-test", status=status))
            self.assertEqual(result.status_code, 200)
            history = self.client.get("/orders/buyer@example.test", headers=self.customer).json()
            self.assertEqual(history["orders"][0]["status"], status)
        self.assertEqual(self.client.delete("/admin/orders/AR-test", headers=self.admin).status_code, 200)
        self.assertEqual(database.get_all_orders(), [])

    def test_permissions_and_validation(self):
        self.assertEqual(self.client.get("/admin/orders").status_code, 401)
        self.assertEqual(self.client.get("/admin/orders", headers=self.customer).status_code, 403)
        self.assertEqual(self.client.delete("/admin/orders/AR-test", headers=self.customer).status_code, 403)
        self.assertEqual(self.client.get("/orders/other@example.test", headers=self.customer).status_code, 403)
        self.assertEqual(self.client.post("/order", headers=self.customer, json={**self.order,"items":[]}).status_code, 422)
        self.assertEqual(self.client.post("/order", headers=self.customer, json={**self.order,"totalPrice":"$1.00"}).status_code, 422)
        self.client.post("/logout", headers=self.admin)
        self.assertEqual(self.client.get("/admin/orders", headers=self.admin).status_code, 401)
        self.send.assert_not_called()
