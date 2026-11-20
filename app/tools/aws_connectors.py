import os
import boto3
from typing import Optional, Dict, Any
from dotenv import load_dotenv

load_dotenv()

AWS_REGION = os.getenv("AWS_REGION", "eu-north-1")
S3_BUCKET = os.getenv("S3_BUCKET_NAME", "customer-dispute-proofs-avish")
SQS_URL = os.getenv("SQS_QUEUE_URL", "")

try:
    s3_client = boto3.client(
        "s3",
        region_name=AWS_REGION,
        aws_access_key_id=os.getenv("AWS_ACCESS_KEY_ID"),
        aws_secret_access_key=os.getenv("AWS_SECRET_ACCESS_KEY"),
    )
    sqs_client = boto3.client(
        "sqs",
        region_name=AWS_REGION,
        aws_access_key_id=os.getenv("AWS_ACCESS_KEY_ID"),
        aws_secret_access_key=os.getenv("AWS_SECRET_ACCESS_KEY"),
    )
    AWS_AVAILABLE = True
except Exception:
    AWS_AVAILABLE = False


def get_presigned_image_url(s3_key: str, expires_in: int = 3600) -> Optional[str]:
    """Generates a pre-signed GET URL from S3, or falls back to local file."""
    if not s3_key:
        return None

    if not AWS_AVAILABLE or not os.getenv("AWS_ACCESS_KEY_ID"):
        return f"file://local-storage/{s3_key}"

    try:
        return s3_client.generate_presigned_url(
            "get_object",
            Params={"Bucket": S3_BUCKET, "Key": s3_key},
            ExpiresIn=expires_in,
        )
    except Exception as e:
        print(f"[AWS S3 Warning] Presigned URL fallback: {e}")
        return f"file://local-storage/{s3_key}"


def upload_file_to_s3(file_obj, s3_key: str, content_type: Optional[str] = None) -> bool:
    """Uploads a file-like object directly to S3. Returns True on success."""
    if not s3_key or not AWS_AVAILABLE or not os.getenv("AWS_ACCESS_KEY_ID"):
        return False
    try:
        extra_args = {"ContentType": content_type} if content_type else None
        if extra_args:
            s3_client.upload_fileobj(file_obj, S3_BUCKET, s3_key, ExtraArgs=extra_args)
        else:
            s3_client.upload_fileobj(file_obj, S3_BUCKET, s3_key)
        return True
    except Exception as e:
        print(f"[AWS S3 Upload Error] {e}")
        return False


def download_s3_bytes(s3_key: str) -> Optional[bytes]:
    """Downloads an object's bytes from S3, or returns None if unavailable."""
    if not s3_key or not AWS_AVAILABLE or not os.getenv("AWS_ACCESS_KEY_ID"):
        return None
    try:
        obj = s3_client.get_object(Bucket=S3_BUCKET, Key=s3_key)
        return obj["Body"].read()
    except Exception as e:
        print(f"[AWS S3 Download Warning] {e}")
        return None


def enqueue_dispute_ticket(ticket_data: Dict[str, Any]) -> str:
    """Sends dispute into real SQS queue, or falls back to local memory."""
    import json
    if AWS_AVAILABLE and SQS_URL:
        try:
            res = sqs_client.send_message(
                QueueUrl=SQS_URL,
                MessageBody=json.dumps(ticket_data)
            )
            return res.get("MessageId", "sqs_sent")
        except Exception as e:
            print(f"[AWS SQS Error] {e}")
    return "local_queued"


def push_dispute_to_sqs(message: str, s3_key: Optional[str] = None) -> str:
    """Helper wrapper for enqueueing dispute into SQS."""
    return enqueue_dispute_ticket({"message": message, "s3_key": s3_key})


def generate_presigned_upload_url(s3_key: str) -> Optional[str]:
    """Generates presigned PUT URL for customer defect photo upload."""
    if not s3_key:
        return None
    if not AWS_AVAILABLE or not os.getenv("AWS_ACCESS_KEY_ID"):
        return f"http://localhost:8000/mock-upload/{s3_key}"
    try:
        return s3_client.generate_presigned_url(
            "put_object",
            Params={"Bucket": S3_BUCKET, "Key": s3_key},
            ExpiresIn=900
        )
    except Exception as e:
        print(f"[AWS S3 Warning] Presigned upload URL error: {e}")
        return f"http://localhost:8000/mock-upload/{s3_key}"
