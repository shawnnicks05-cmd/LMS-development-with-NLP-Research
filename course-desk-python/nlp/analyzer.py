"""Local CourseDesk inference. Message text is processed on this server."""
import json
from functools import lru_cache
from pathlib import Path
import re
import sys

from nlp.scoring import assess, config
from nlp.datasets import load_categories
from nlp.titles import ABSENCE, EXTENSION

ROOT = Path(__file__).resolve().parents[1]
MODEL = "Xenova/paraphrase-multilingual-MiniLM-L12-v2"
URGENCY = re.compile(
    r"\b(?:urgent|urgently|asap|immediately|immediate|today|tonight|tomorrow|deadline|due soon|bukas|ngayon|agad|apurahan)\b",
    re.IGNORECASE,
)


def read_data(name):
    return json.loads((ROOT / "data" / name).read_text(encoding="utf-8-sig"))


@lru_cache(maxsize=1)
def load_encoder():
    import numpy as np
    from huggingface_hub import hf_hub_download
    from onnxruntime import InferenceSession
    from tokenizers import Tokenizer

    tokenizer = Tokenizer.from_file(hf_hub_download(MODEL, "tokenizer.json"))
    config = json.loads(Path(hf_hub_download(MODEL, "tokenizer_config.json")).read_text(encoding="utf-8"))
    pad_token = config["pad_token"]
    tokenizer.enable_padding(pad_id=tokenizer.token_to_id(pad_token), pad_token=pad_token)
    tokenizer.enable_truncation(max_length=min(config.get("model_max_length", 512), 512))
    session = InferenceSession(
        hf_hub_download(MODEL, "onnx/model_quantized.onnx"),
        providers=["CPUExecutionProvider"],
    )
    input_names = {item.name for item in session.get_inputs()}

    def encode(texts):
        batch = tokenizer.encode_batch(texts)
        inputs = {
            "input_ids": np.asarray([item.ids for item in batch], dtype=np.int64),
            "attention_mask": np.asarray([item.attention_mask for item in batch], dtype=np.int64),
            "token_type_ids": np.asarray([item.type_ids for item in batch], dtype=np.int64),
        }
        hidden = session.run(["last_hidden_state"], {name: inputs[name] for name in input_names})[0]
        mask = inputs["attention_mask"][..., None]
        mean = (hidden * mask).sum(axis=1) / mask.sum(axis=1).clip(min=1)
        return mean / np.linalg.norm(mean, axis=1, keepdims=True).clip(min=1e-12)

    return encode


@lru_cache(maxsize=1)
def load_references():
    categories = load_categories()
    encode = load_encoder()
    prototypes = {key: encode(category["examples"]) for key, category in categories.items()}
    return categories, prototypes, encode(read_data("urgency.json"))


def winning_category(scores, text):
    if "excuse" in scores and (EXTENSION.search(text) or ABSENCE.search(text)):
        return "excuse"
    return max(scores, key=scores.get)


def classify_scores(categories, scores, urgency_score, text, distinct_reports=1):
    key = winning_category(scores, text)
    category = categories[key]
    return {
        "classification": category["classification"],
        "category": category["category"],
        "categoryId": key,
        "group": category["group"],
        "summary": category["summary"],
        **assess(key, category["classification"], text, urgency_score, distinct_reports),
        "model": "python-multilingual-embeddings",
        "semanticScore": round(scores[key], 4),
    }


def analyze(text, related_messages=(), student=None):
    categories, prototypes, urgency = load_references()
    encode = load_encoder()
    vector = encode([text])[0]
    scores = {key: float((samples @ vector).max()) for key, samples in prototypes.items()}
    key = winning_category(scores, text)
    active = categories[key]["classification"] in ("Student concern", "Ordinary question")
    related = [(name, message) for category, name, message in related_messages
               if active and category == categories[key]["category"] and name != student]
    matched = set()
    settings = config()
    for start in range(0, len(related), 32):
        batch = related[start:start + 32]
        similarities = encode([message for _, message in batch]) @ vector
        matched.update(name for (name, _), score in zip(batch, similarities)
                       if score >= settings["similarityThreshold"])
        if len(matched) + 1 >= settings["frequencyCap"]:
            break
    return classify_scores(categories, scores, float((urgency @ vector).max()), text, 1 + len(matched))


def serve():
    for line in sys.stdin:
        request = json.loads(line)
        try:
            result = {"analysis": analyze(request["text"])}
        except Exception as error:
            print(f"CourseDesk Python analysis failed: {type(error).__name__}: {error}", file=sys.stderr)
            result = {"error": "Python analysis is unavailable."}
        print(json.dumps({"id": request["id"], **result}), flush=True)


if __name__ == "__main__":
    serve()
