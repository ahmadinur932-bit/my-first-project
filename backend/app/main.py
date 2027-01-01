
import os
import io
import hmac
import hashlib
from urllib.parse import parse_qsl
from contextlib import asynccontextmanager

import numpy as np
import pandas as pd
from fastapi import FastAPI, UploadFile, File, HTTPException, Header
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
from telegram.ext import Application, CommandHandler

from .bot import start

load_dotenv()


@asynccontextmanager
async def lifespan(app: FastAPI):
    token = os.getenv("BOT_TOKEN", "")
    telegram_app = None

    if token:
        telegram_app = Application.builder().token(token).build()
        telegram_app.add_handler(CommandHandler("start", start))

        await telegram_app.initialize()
        await telegram_app.start()

        if telegram_app.updater:
            await telegram_app.updater.start_polling()

        print("Telegram bot started")
    else:
        print("BOT_TOKEN is missing. Telegram bot is disabled.")

    app.state.telegram_app = telegram_app

    yield

    if telegram_app:
        if telegram_app.updater and telegram_app.updater.running:
            await telegram_app.updater.stop()

        await telegram_app.stop()
        await telegram_app.shutdown()

        print("Telegram bot stopped")


app = FastAPI(
    title="Educational Market Data Analyzer",
    lifespan=lifespan
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


def verify_telegram_init_data(init_data: str, token: str) -> bool:
    if not token:
        return True

    try:
        values = dict(parse_qsl(init_data, keep_blank_values=True))
        received_hash = values.pop("hash", "")

        data_check = "\n".join(
            f"{k}={v}" for k, v in sorted(values.items())
        )

        secret = hmac.new(
            b"WebAppData",
            token.encode(),
            hashlib.sha256
        ).digest()

        calculated = hmac.new(
            secret,
            data_check.encode(),
            hashlib.sha256
        ).hexdigest()

        return hmac.compare_digest(calculated, received_hash)

    except Exception:
        return False


@app.get("/api/health")
def health():
    return {
        "ok": True,
        "service": "educational-market-data-analyzer"
    }


@app.post("/api/analyze-csv")
async def analyze_csv(
    file: UploadFile = File(...),
    x_telegram_init_data: str = Header(default="")
):
    token = os.getenv("BOT_TOKEN", "")

    if token and not verify_telegram_init_data(
        x_telegram_init_data, token
    ):
        raise HTTPException(
            status_code=401,
            detail="Telegram verification failed"
        )

    if not file.filename.lower().endswith(".csv"):
        raise HTTPException(
            status_code=400,
            detail="Upload a CSV file"
        )

    raw = await file.read()

    try:
        df = pd.read_csv(io.BytesIO(raw))
    except Exception as exc:
        raise HTTPException(
            status_code=400,
            detail=f"CSV read error: {exc}"
        )

    required = {"open", "high", "low", "close"}
    df.columns = [str(c).strip().lower() for c in df.columns]

    if not required.issubset(df.columns):
        raise HTTPException(
            status_code=400,
            detail="CSV must contain open, high, low, close columns"
        )

    for col in required:
        df[col] = pd.to_numeric(df[col], errors="coerce")

    df = df.dropna(subset=list(required)).copy()

    if len(df) < 50:
        raise HTTPException(
            status_code=400,
            detail="At least 50 valid rows are required"
        )

    close = df["close"]

    df["ema9"] = close.ewm(span=9, adjust=False).mean()
    df["ema21"] = close.ewm(span=21, adjust=False).mean()
    df["ema50"] = close.ewm(span=50, adjust=False).mean()

    delta = close.diff()
    gain = delta.clip(lower=0).ewm(
        alpha=1/14, adjust=False
    ).mean()
    loss = (-delta.clip(upper=0)).ewm(
        alpha=1/14, adjust=False
    ).mean()

    rs = gain / loss.replace(0, np.nan)
    df["rsi14"] = 100 - (100 / (1 + rs))

    ema12 = close.ewm(span=12, adjust=False).mean()
    ema26 = close.ewm(span=26, adjust=False).mean()

    df["macd"] = ema12 - ema26
    df["macd_signal"] = df["macd"].ewm(
        span=9, adjust=False
    ).mean()

    cols = [
        "open", "high", "low", "close",
        "ema9", "ema21", "ema50",
        "rsi14", "macd", "macd_signal"
    ]

    result = (
        df[cols]
        .tail(100)
        .replace({np.nan: None})
        .to_dict(orient="records")
    )

    return {
        "rows_analyzed": int(len(df)),
        "indicators": result
    }
