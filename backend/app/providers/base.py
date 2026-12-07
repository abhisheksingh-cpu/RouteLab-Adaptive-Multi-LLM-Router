from dataclasses import dataclass
from typing import Protocol

@dataclass
class Generation:
    text: str
    model: str
    input_tokens: int = 0
    output_tokens: int = 0
    cost_usd: float = 0.0

class Provider(Protocol):
    name: str
    async def generate(self, prompt: str, system: str = "") -> Generation: ...
