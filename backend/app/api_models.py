from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any

class TryOnRequest(BaseModel):
    image: str  # Base64 encoded string of user photo
    garment_id: Optional[str] = "custom"
    garment_image: Optional[str] = None # Base64 string, URL, or local path
    garment_name: Optional[str] = "A beautiful garment"
    garment_category: Optional[str] = "Tops"
    garment_color: Optional[str] = None
    garment_size: Optional[str] = "M"
    garment_measurements: Optional[Dict[str, Any]] = None
    pose_landmarks: Optional[List[Any]] = None
    fit_scale: Optional[float] = 1.0
    vertical_offset: Optional[float] = 0.0

class TryOnResponse(BaseModel):
    mesh_url: str
    garment_mesh_url: Optional[str] = None
    status: str
    message: Optional[str] = None
    try_on_image_url: Optional[str] = None
    ai_try_on_image_url: Optional[str] = None

class OrderRequest(BaseModel):
    id: str
    items: List[Any] = Field(default_factory=list)
    address: Dict[str, Any] = Field(default_factory=dict)
    totalPrice: str
    paymentMethod: str
    customerEmail: str

class OrderResponse(BaseModel):
    status: str
    message: str
    emailSent: bool = False

class ForgotPasswordRequest(BaseModel):
    email: str

class ResetPasswordRequest(BaseModel):
    email: str
    otp: str
    new_password: str

class RegisterRequest(BaseModel):
    email: str
    password: str
    name: Optional[str] = None

class LoginRequest(BaseModel):
    email: str
    password: str

class UpdateOrderStatusRequest(BaseModel):
    id: str
    status: str
