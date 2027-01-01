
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

MAX_FILE_SIZE = 10 * 1024 * 1024
MAX_RESULT_ROWS = 100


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
    title="ORVANTA MAX Analytics API",
    version="2.0.0",
    description="Educational historical market data analysis",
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
    if not token or not init_data:
        return False

    try:
        values = dict(parse_qsl(init_data, keep_blank_values=True))
        received_hash = values.pop("hash", "")

        if not received_hash:
            return False

        data_check = "\n".join(
            f"{key}={value}"
            for key, value in sorted(values.items())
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


def safe_number(value):
    if value is None or pd.isna(value):
        return None

    number = float(value)

    if not np.isfinite(number):
        return None

    return number


def calculate_indicators(df):
    close = df["close"]
    high = df["high"]
    low = df["low"]

    # Exponential moving averages
    df["ema9"] = close.ewm(
        span=9, adjust=False
    ).mean()

    df["ema21"] = close.ewm(
        span=21, adjust=False
    ).mean()

    df["ema50"] = close.ewm(
        span=50, adjust=False
    ).mean()

    # RSI 14
    delta = close.diff()

    gain = delta.clip(lower=0).ewm(
        alpha=1 / 14,
        adjust=False
    ).mean()

    loss = (-delta.clip(upper=0)).ewm(
        alpha=1 / 14,
        adjust=False
    ).mean()

    rs = gain / loss.replace(0, np.nan)

    df["rsi14"] = 100 - (100 / (1 + rs))

    df.loc[
        (loss == 0) & (gain > 0),
        "rsi14"
    ] = 100

    df.loc[
        (loss == 0) & (gain == 0),
        "rsi14"
    ] = 50

    # MACD
    ema12 = close.ewm(
        span=12,
        adjust=False
    ).mean()

    ema26 = close.ewm(
        span=26,
        adjust=False
    ).mean()

    df["macd"] = ema12 - ema26

    df["macd_signal"] = df["macd"].ewm(
        span=9,
        adjust=False
    ).mean()

    df["macd_histogram"] = (
        df["macd"] - df["macd_signal"]
    )

    # Average True Range
    previous_close = close.shift(1)

    true_range = pd.concat(
        [
            high - low,
            (high - previous_close).abs(),
            (low - previous_close).abs()
        ],
        axis=1
    ).max(axis=1)

    df["atr14"] = true_range.ewm(
        alpha=1 / 14,
        adjust=False
    ).mean()

    # Bollinger Bands
    df["bb_middle"] = close.rolling(20).mean()

    rolling_std = close.rolling(20).std()

    df["bb_upper"] = (
        df["bb_middle"] + 2 * rolling_std
    )

    df["bb_lower"] = (
        df["bb_middle"] - 2 * rolling_std
    )

    # Historical percentage changes
    df["change_percent"] = close.pct_change() * 100

    # Rolling volatility
    df["volatility20"] = (
        df["change_percent"]
        .rolling(20)
        .std()
    )

    return df


def calculate_statistics(df, original_rows, invalid_rows):
    close = df["close"]
    changes = close.pct_change().dropna() * 100

    mean_change = (
        float(changes.mean())
        if len(changes)
        else 0.0
    )

    volatility = (
        float(changes.std())
        if len(changes) > 1
        else 0.0
    )

    first_close = float(close.iloc[0])
    last_close = float(close.iloc[-1])

    total_change = (
        ((last_close - first_close) / first_close) * 100
        if first_close != 0
        else 0.0
    )

    positive_periods = int((changes > 0).sum())
    negative_periods = int((changes < 0).sum())

    last = df.iloc[-1]

    return {
        "original_rows": int(original_rows),
        "valid_rows": int(len(df)),
        "invalid_rows": int(invalid_rows),
        "data_quality_percent": round(
            len(df) / original_rows * 100, 2
        ) if original_rows else 0,

        "first_close": safe_number(first_close),
        "last_close": safe_number(last_close),

        "minimum_close": safe_number(close.min()),
        "maximum_close": safe_number(close.max()),
        "average_close": safe_number(close.mean()),

        "total_change_percent": safe_number(total_change),
        "average_change_percent": safe_number(mean_change),
        "volatility_percent": safe_number(volatility),

        "positive_periods": positive_periods,
        "negative_periods": negative_periods,

        "average_volume": (
            safe_number(df["volume"].mean())
            if "volume" in df.columns
            else None
        ),

        "latest_indicators": {
            "ema9": safe_number(last["ema9"]),
            "ema21": safe_number(last["ema21"]),
            "ema50": safe_number(last["ema50"]),
            "rsi14": safe_number(last["rsi14"]),
            "macd": safe_number(last["macd"]),
            "macd_signal": safe_number(last["macd_signal"]),
            "macd_histogram": safe_number(last["macd_histogram"]),
            "atr14": safe_number(last["atr14"]),
            "bb_upper": safe_number(last["bb_upper"]),
            "bb_middle": safe_number(last["bb_middle"]),
            "bb_lower": safe_number(last["bb_lower"]),
            "volatility20": safe_number(last["volatility20"])
        }
    }


@app.get("/")
def root():
    return {
        "name": "ORVANTA MAX",
        "status": "online",
        "version": "2.0.0"
    }


@app.get("/api/health")
def health():
    return {
        "ok": True,
        "service": "orvanta-max-analytics",
        "version": "2.0.0"
    }


@app.post("/api/analyze-csv")
async def analyze_csv(
    file: UploadFile = File(...),
    x_telegram_init_data: str = Header(default="")
):
    token = os.getenv("BOT_TOKEN", "")

    if token and not verify_telegram_init_data(
        x_telegram_init_data,
        token
    ):
        raise HTTPException(
            status_code=401,
            detail="Telegram verification failed"
        )

    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(
            status_code=400,
            detail="Upload a CSV file"
        )

    raw = await file.read(MAX_FILE_SIZE + 1)

    if len(raw) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=413,
            detail="File is too large. Maximum size is 10 MB."
        )

    if not raw:
        raise HTTPException(
            status_code=400,
            detail="The uploaded file is empty."
        )

    try:
        df = pd.read_csv(io.BytesIO(raw))
    except Exception:
        raise HTTPException(
            status_code=400,
            detail="Unable to read CSV file."
        )

    if df.empty:
        raise HTTPException(
            status_code=400,
            detail="CSV contains no data."
        )

    original_rows = len(df)

    df.columns = [
        str(column).strip().lower()
        for column in df.columns
    ]

    required = {"open", "high", "low", "close"}

    if not required.issubset(df.columns):
        raise HTTPException(
            status_code=400,
            detail="CSV must contain open, high, low, close columns."
        )

    numeric_columns = list(required)

    if "volume" in df.columns:
        numeric_columns.append("volume")

    for column in numeric_columns:
        df[column] = pd.to_numeric(
            df[column],
            errors="coerce"
        )

    valid = df[numeric_columns].notna().all(axis=1)

    for column in numeric_columns:
        valid &= np.isfinite(df[column])

    valid &= (df["open"] > 0)
    valid &= (df["high"] > 0)
    valid &= (df["low"] > 0)
    valid &= (df["close"] > 0)

    valid &= (df["high"] >= df["low"])
    valid &= (df["high"] >= df["open"])
    valid &= (df["high"] >= df["close"])
    valid &= (df["low"] <= df["open"])
    valid &= (df["low"] <= df["close"])

    if "volume" in df.columns:
        valid &= (df["volume"] >= 0)

    df = df.loc[valid].copy()

    invalid_rows = original_rows - len(df)

    if len(df) < 50:
        raise HTTPException(
            status_code=400,
            detail=(
                "At least 50 valid OHLC rows are required. "
                f"Found: {len(df)}."
            )
        )

    df = calculate_indicators(df)

    statistics = calculate_statistics(
        df,
        original_rows,
        invalid_rows
    )

    columns = [
        "open",
        "high",
        "low",
        "close",
        "ema9",
        "ema21",
        "ema50",
        "rsi14",
        "macd",
        "macd_signal",
        "macd_histogram",
        "atr14",
        "bb_upper",
        "bb_middle",
        "bb_lower",
        "change_percent",
        "volatility20"
    ]

    if "volume" in df.columns:
        columns.append("volume")

    result_df = df[columns].tail(MAX_RESULT_ROWS)

    result = [
        {
            key: safe_number(value)
            for key, value in row.items()
        }
        for row in result_df.to_dict(orient="records")
    ]

    return {
        "success": True,
        "service": "ORVANTA MAX",
        "rows_analyzed": int(len(df)),
        "returned_rows": len(result),
        "statistics": statistics,
        "indicators": result
    }


