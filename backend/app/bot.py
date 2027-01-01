import os
from dotenv import load_dotenv
from telegram import Update, InlineKeyboardButton, InlineKeyboardMarkup, WebAppInfo
from telegram.ext import Application, CommandHandler, ContextTypes

load_dotenv()
TOKEN = os.getenv("BOT_TOKEN")
WEBAPP_URL = os.getenv("WEBAPP_URL")

async def start(update: Update, context: ContextTypes.DEFAULT_TYPE):
    if not WEBAPP_URL or "https://" not in WEBAPP_URL:
        await update.message.reply_text("Mini App пока не опубликован. Сначала настройте публичный HTTPS адрес в WEBAPP_URL.")
        return
    keyboard = [[InlineKeyboardButton("Открыть анализатор", web_app=WebAppInfo(url=WEBAPP_URL))]]
    await update.message.reply_text(
        "Учебный анализатор исторических данных. Загрузите CSV со свечами OHLC.",
        reply_markup=InlineKeyboardMarkup(keyboard),
    )

def main():
    if not TOKEN:
        raise RuntimeError("Set BOT_TOKEN in .env")
    app = Application.builder().token(TOKEN).build()
    app.add_handler(CommandHandler("start", start))
    app.run_polling()

if __name__ == "__main__":
    main()
