"""Independent liveness verification contract (decoupled from face recognition).

SECURITY NOTE:
A single RGB frame—or even a simple active blink or head-turn challenge alone—does NOT
provide sufficient protection against high-resolution video replay or deepfake injection attacks.
Therefore:
- The default verifier (`FailClosedLivenessVerifier`) ALWAYS fails closed (`isLive=False`).
- Production deployment MUST plug in a commercially licensed, independently validated
  Presentation Attack Detection (PAD) / anti-spoofing model (ISO/IEC 30107-3 tested)
  or combine multi-frame active challenges (randomized head-turn + blink + motion consistency)
  with passive texture/frequency/depth anti-spoof scoring.
"""

from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import List, Optional


@dataclass(frozen=True)
class LivenessOutcome:
    is_live: bool
    confidence: float
    provider: str
    mode: str
    code: str
    reason: str


class LivenessVerifier(ABC):
    @abstractmethod
    def verify(self, image_bytes: bytes, frames_bytes: Optional[List[bytes]] = None, challenge_type: Optional[str] = None) -> LivenessOutcome:
        raise NotImplementedError


class FailClosedLivenessVerifier(LivenessVerifier):
    """Safe default: rejects all requests until a licensed PAD anti-spoof verifier is configured."""

    provider = "fail_closed_unconfigured"

    def verify(self, image_bytes: bytes, frames_bytes: Optional[List[bytes]] = None, challenge_type: Optional[str] = None) -> LivenessOutcome:
        return LivenessOutcome(
            is_live=False,
            confidence=0.0,
            provider=self.provider,
            mode="fail_closed",
            code="LIVENESS_MODEL_NOT_CONFIGURED",
            reason=(
                "Independent anti-spoof liveness verifier is not configured. "
                "Fail-closed active: single-frame blink/head-turn heuristics are intentionally disabled "
                "because they do not prevent sophisticated replay attacks."
            ),
        )


def resolve_liveness_verifier(mode: str) -> LivenessVerifier:
    """Resolve liveness verifier strictly failing closed for unknown or unconfigured modes."""
    _ = mode  # Future licensed PAD adapters (e.g., MiniFASNet-verified / commercial SDK) plug in here.
    return FailClosedLivenessVerifier()
