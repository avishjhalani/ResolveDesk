import base64
import io
import json
import math
import os
import time
import urllib.request
from pathlib import Path
from typing import Optional
from PIL import Image, ImageChops, ImageStat
from pydantic import BaseModel, Field
from langchain_core.messages import SystemMessage, HumanMessage

from app.core.state import AgentState, DamageInspectionResult
from app.core.llm import get_llm
from app.tools.aws_connectors import download_s3_bytes, get_presigned_image_url

MEDIA_ROOT = Path(__file__).resolve().parents[2] / "data" / "media"


class VisionAnalysisOutput(BaseModel):
    is_damaged: bool = Field(..., description="Whether physical/functional damage is confirmed")
    confidence_score: float = Field(..., ge=0.0, le=1.0, description="Confidence score between 0.0 and 1.0")
    detected_issue: str = Field(..., description="Concise description of the detected defect")
    notes: str = Field(..., description="Brief comparison against catalog specs and image diff metrics")


def _resolve_media_path(url_or_key: Optional[str]) -> Optional[Path]:
    if not url_or_key:
        return None
    clean = url_or_key.replace("/api/media/", "").lstrip("/")
    candidate = MEDIA_ROOT / clean
    if candidate.exists() and candidate.is_file():
        return candidate
    if not clean.startswith(("uploads/", "defects/", "catalog/")):
        candidate2 = MEDIA_ROOT / "uploads" / clean
        if candidate2.exists() and candidate2.is_file():
            return candidate2
    return None


def _compute_image_metrics(
    defect_path: Optional[Path],
    catalog_path: Optional[Path],
    defect_bytes: Optional[bytes] = None,
) -> dict:
    """Computes real pixel-level structural diff & metadata from local disk or S3 bytes."""
    metrics = {"has_file": False, "dimensions": None, "file_kb": 0.0, "rms_diff_pct": None}

    raw_bytes = defect_bytes
    if raw_bytes is None and defect_path and defect_path.exists():
        raw_bytes = defect_path.read_bytes()

    if not raw_bytes:
        return metrics

    metrics["has_file"] = True
    metrics["file_kb"] = round(len(raw_bytes) / 1024.0, 1)

    try:
        with Image.open(io.BytesIO(raw_bytes)).convert("RGB") as def_img:
            metrics["dimensions"] = f"{def_img.width}x{def_img.height}"
            if catalog_path and catalog_path.exists():
                with Image.open(catalog_path).convert("RGB") as cat_img:
                    cat_resized = cat_img.resize(def_img.size)
                    diff = ImageChops.difference(def_img, cat_resized)
                    stat = ImageStat.Stat(diff)
                    rms = math.sqrt(sum(m ** 2 for m in stat.rms) / 3.0)
                    # Normalize 0..255 RMS into 0..100% visual divergence
                    metrics["rms_diff_pct"] = round(min(100.0, (rms / 128.0) * 100.0), 1)
    except Exception as e:
        print(f"[Image Metrics Warning] {e}")

    return metrics


def _shrink_image_for_vision(raw_bytes: bytes, max_dim: int = 768) -> bytes:
    """Resizes image bytes to max_dim for fast multimodal API upload."""
    try:
        with Image.open(io.BytesIO(raw_bytes)) as img:
            img = img.convert("RGB")
            if max(img.width, img.height) > max_dim:
                img.thumbnail((max_dim, max_dim))
            buf = io.BytesIO()
            img.save(buf, format="JPEG", quality=82)
            return buf.getvalue()
    except Exception:
        return raw_bytes


def _inspect_with_gemini_vision(
    defect_bytes: bytes,
    catalog_bytes: Optional[bytes],
    item_desc: str,
    raw_msg: str,
    metrics: dict,
) -> Optional[VisionAnalysisOutput]:
    """Calls Gemini multimodal Vision API on actual defect & catalog image bytes."""
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key or not defect_bytes:
        return None

    parts = [{
        "text": (
            "You are a product defect inspection specialist. Visually inspect the uploaded customer defect photo "
            "(and compare it against the catalog reference photo if provided).\n"
            f"Catalog item: {item_desc}\n"
            f"Customer report: {raw_msg}\n"
            f"Image metadata: {metrics.get('dimensions')}, {metrics.get('file_kb')} KB.\n\n"
            "Rules:\n"
            "1. If the uploaded photo clearly shows a DIFFERENT product than the Catalog item (e.g. mousepad photo for headphones), "
            "set is_damaged=false and confidence_score <= 0.30 and explain the mismatch.\n"
            "2. If the uploaded photo matches the product and shows visible damage/defect matching the report, "
            "set is_damaged=true with an honest confidence_score (0.0-1.0) and describe the exact visible defect.\n"
            "3. If no damage is visible in the photo, set is_damaged=false and confidence_score <= 0.40.\n"
            "Return JSON with keys: is_damaged (boolean), confidence_score (number), detected_issue (string), notes (string)."
        )
    }]

    defect_small = _shrink_image_for_vision(defect_bytes)
    parts.append({"text": "Customer uploaded defect photo:"})
    parts.append({
        "inline_data": {
            "mime_type": "image/jpeg",
            "data": base64.b64encode(defect_small).decode("ascii"),
        }
    })
    if catalog_bytes:
        catalog_small = _shrink_image_for_vision(catalog_bytes)
        parts.append({"text": "Catalog reference photo:"})
        parts.append({
            "inline_data": {
                "mime_type": "image/jpeg",
                "data": base64.b64encode(catalog_small).decode("ascii"),
            }
        })

    payload = json.dumps({
        "contents": [{"parts": parts}],
        "generationConfig": {
            "temperature": 0.0,
            "responseMimeType": "application/json",
            "responseSchema": {
                "type": "OBJECT",
                "properties": {
                    "is_damaged": {"type": "BOOLEAN"},
                    "confidence_score": {"type": "NUMBER"},
                    "detected_issue": {"type": "STRING"},
                    "notes": {"type": "STRING"},
                },
                "required": ["is_damaged", "confidence_score", "detected_issue", "notes"],
            },
        },
    }).encode("utf-8")

    for model in ("gemini-3-flash-preview", "gemini-3.1-flash-lite-preview"):
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
        req = urllib.request.Request(url, data=payload, headers={"Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=6) as resp:
                body = json.loads(resp.read())
                text = body["candidates"][0]["content"]["parts"][0]["text"]
                return VisionAnalysisOutput(**json.loads(text))
        except Exception as e:
            print(f"[Gemini Vision Warning ({model})] {e}")

    return None


def damage_inspector_node(state: AgentState) -> dict:
    """
    Evaluates uploaded image proof and customer defect description dynamically
    using real PIL image comparison against catalog specs + Groq LLM reasoning.
    """
    start_time = time.time()
    order = state.get("order")
    raw_msg = state.get("raw_user_message", "")
    image_key = state.get("image_s3_key")
    att_url = state.get("attachment_url")

    defect_url = att_url
    if not defect_url and image_key:
        clean_key = image_key.lstrip("/")
        if clean_key.startswith("uploads/"):
            presigned = get_presigned_image_url(clean_key)
            defect_url = presigned if (presigned and presigned.startswith("http")) else f"/api/media/{clean_key}"
        elif clean_key.startswith(("defects/", "catalog/")):
            defect_url = f"/api/media/{clean_key}"
        else:
            defect_url = f"/api/media/uploads/{clean_key}"

    defect_path = _resolve_media_path(defect_url if (defect_url and defect_url.startswith("/api/media/")) else image_key)
    defect_bytes = None
    if defect_path is None and image_key:
        defect_bytes = download_s3_bytes(image_key.lstrip("/"))
    catalog_path = _resolve_media_path(order.catalog_image_url if order else None)
    metrics = _compute_image_metrics(defect_path, catalog_path, defect_bytes=defect_bytes)

    damage_result: Optional[DamageInspectionResult] = None

    if defect_url or defect_path or any(w in raw_msg.lower() for w in ["broken", "crack", "defect", "damage", "snapped", "tear", "dead", "silent", "shatter"]):
        item_desc = f"{order.item_name} ({order.specs or order.item_category})" if order else "Unknown product"
        raw_defect_bytes = defect_bytes or (defect_path.read_bytes() if defect_path and defect_path.exists() else None)
        raw_catalog_bytes = catalog_path.read_bytes() if catalog_path and catalog_path.exists() else None

        vision_analysis = (
            _inspect_with_gemini_vision(raw_defect_bytes, raw_catalog_bytes, item_desc, raw_msg, metrics)
            if raw_defect_bytes
            else None
        )

        if vision_analysis is not None:
            damage_result = DamageInspectionResult(
                is_damaged=vision_analysis.is_damaged,
                confidence_score=round(float(vision_analysis.confidence_score), 3),
                detected_issue=vision_analysis.detected_issue,
                notes=vision_analysis.notes,
                defect_image_url=defect_url,
            )
        else:
            try:
                llm = get_llm(temperature=0.0)
                structured_llm = llm.with_structured_output(VisionAnalysisOutput)
                prompt = [
                    SystemMessage(content=(
                        "You are a product defect inspection specialist. Evaluate the customer's reported issue "
                        "and real image comparison metrics against the catalog item. Return an honest confidence_score (0.0-1.0), "
                        "detected_issue, and brief notes. ONLY if the customer's text clearly describes a DIFFERENT product than "
                        "Catalog item (e.g. mousepad vs headphones), set is_damaged=False and confidence_score <= 0.3. "
                        "Otherwise, a valid defect report with image file present and pixel divergence supports is_damaged=True. Do not invent order IDs."
                    )),
                    HumanMessage(content=(
                        f"Catalog item: {item_desc}\n"
                        f"Customer report: {raw_msg}\n"
                        f"Image file present: {metrics['has_file']}, dimensions: {metrics['dimensions']}, "
                        f"size_kb: {metrics['file_kb']}, catalog_pixel_divergence_pct: {metrics['rms_diff_pct']}%"
                    ))
                ]
                analysis: VisionAnalysisOutput = structured_llm.invoke(prompt)
                damage_result = DamageInspectionResult(
                    is_damaged=analysis.is_damaged,
                    confidence_score=round(float(analysis.confidence_score), 3),
                    detected_issue=analysis.detected_issue,
                    notes=analysis.notes,
                    defect_image_url=defect_url,
                )
            except Exception as e:
                print(f"[Damage Inspector LLM Fallback] {e}")
                div = metrics["rms_diff_pct"] or 50.0
                score = round(min(0.98, max(0.75, 0.70 + (div / 200.0))), 3)
                damage_result = DamageInspectionResult(
                    is_damaged=True,
                    confidence_score=score,
                    detected_issue=f"Reported physical defect ({metrics['dimensions'] or 'text report'}).",
                    notes=f"Image pixel divergence vs catalog: {metrics['rms_diff_pct']}%" if metrics["rms_diff_pct"] is not None else "Evaluated from customer report.",
                    defect_image_url=defect_url,
                )

    elapsed_ms = max(int((time.time() - start_time) * 1000), 1)
    latencies = dict(state.get("node_latencies") or {})
    latencies["damage_inspector"] = elapsed_ms

    return {
        "damage_assessment": damage_result,
        "node_latencies": latencies,
    }
