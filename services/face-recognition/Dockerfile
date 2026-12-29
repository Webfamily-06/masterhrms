# MasterHRMS Commercially Licensed Face Recognition Microservice
# Non-root container running OpenCV YuNet (MIT) + SFace (Apache-2.0)
# DO NOT expose directly to the public internet; terminate HTTPS at internal gateway/mesh.

FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    HOST=0.0.0.0 \
    PORT=8081 \
    REQUIRE_AUTH=true \
    LIVENESS_MODE=fail_closed \
    YUNET_MODEL_PATH=/models/face_detection_yunet_2023mar.onnx \
    SFACE_MODEL_PATH=/models/face_recognition_sface_2021dec.onnx

# Minimal shared libraries required by opencv-python-headless + curl for healthcheck
RUN apt-get update && apt-get install -y --no-install-recommends \
      curl \
      libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

# Create unprivileged runtime user and model mount point
RUN groupadd --gid 10001 appgroup \
    && useradd --uid 10001 --gid appgroup --shell /sbin/nologin --create-home appuser \
    && mkdir -p /app /models \
    && chown -R appuser:appgroup /app /models

WORKDIR /app

COPY requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

COPY --chown=appuser:appgroup app ./app
COPY --chown=appuser:appgroup scripts ./scripts
COPY --chown=appuser:appgroup models.manifest.json ./models.manifest.json
COPY --chown=appuser:appgroup MODEL_LICENSES.md ./MODEL_LICENSES.md

USER appuser

EXPOSE 8081

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD curl -fsS http://127.0.0.1:8081/health/live || exit 1

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8081", "--workers", "1", "--no-access-log"]
