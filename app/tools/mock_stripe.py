import uuid
import time
from typing import Dict,Any

IDEMPOTENCY_CACHE: Dict[str,Dict[str,Any]]={}

def process_stripe_refund(
        order_id:str,
        amount:float,
        idempotency_key:str,
        reason:str ="customer_dispute"
)->Dict[str,Any]:

    if idempotency_key in IDEMPOTENCY_CACHE:
        print(f"[STRIPE IDEMPOTENCY HIT] Returning cached refund for: {idempotency_key}")
        return IDEMPOTENCY_CACHE[idempotency_key]

    time.sleep(0.2)

    refund_id = f"re_{uuid.uuid4().hex[:18]}"

    transaction_response ={
        "id":refund_id,
        "object":"refund",
        "amount":int(amount*100),
        "currency":"usd",
        "status":"succeeded",
        "order_id":order_id,
        "reason":reason,
        "createdAt":int(time.time()),
        "receipt_url":f"https://mock-stripe-receipts.internal/{refund_id}"
    }

    IDEMPOTENCY_CACHE[idempotency_key] = transaction_response
    print(f"[STRIPE SUCCESS] Processed ${amount:.2f} refund (ID: {refund_id})")
    return transaction_response

