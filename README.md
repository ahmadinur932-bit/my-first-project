# Telegram Mini App — учебный анализатор исторических данных

Это учебный проект: он анализирует загруженный CSV с историческими OHLC-свечами и показывает EMA, RSI и MACD.
Он не подключается к Pocket Option или другим торговым платформам, не выдаёт торговые сигналы и не выполняет сделки.

## Требования
- Python 3.10+
- Node.js 18+
- Telegram bot token от BotFather (хранить в секрете)

## Backend
```bash
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
```
Откройте `.env` и задайте BOT_TOKEN и WEBAPP_URL, когда будет готов публичный HTTPS адрес фронтенда.
Запуск:
```bash
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

## Frontend
В отдельном окне CMD:
```bash
cd frontend
npm install
npm run dev
```
Локальный адрес Vite сам покажет в терминале. Telegram Mini App требует публичный HTTPS URL; для публикации понадобится хостинг.

## Telegram bot
После настройки WEBAPP_URL в backend/.env:
```bash
cd backend
python -m app.bot
```
