
import { useState } from 'react';
declare global {
  interface Window {
    Telegram?: {
      WebApp?: {
        initData: string;
      };
    };
  }
}

type Row = {
  close: number;
  ema9: number;
  ema21: number;
  ema50: number;
  rsi14: number;
  macd: number;
  macd_signal: number;
};

export default function App() {
  const [file, setFile] = useState<File | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [message, setMessage] = useState(
    'Выберите CSV-файл с колонками open, high, low, close.'
  );
  const [busy, setBusy] = useState(false);

  async function analyze() {
    if (!file) return;

    setBusy(true);
    setMessage('Анализируем исторические данные…');

    const body = new FormData();
    body.append('file', file);

    try {
      const initData = window.Telegram?.WebApp?.initData || '';

      if (!initData) {
        throw new Error('Откройте приложение через Telegram.');
      }

      const response = await fetch(
        'https://telegram-market-backend-qlvk.onrender.com/api/analyze-csv',
        {
          method: 'POST',
          headers: {
            'X-Telegram-Init-Data': initData
          },
          body
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || 'Не удалось обработать файл');
      }

      setRows(data.indicators || []);

      setMessage(
        `Обработано строк: ${data.rows_analyzed}. Это справочные индикаторы исторических данных, не прогноз и не торговая рекомендация.`
      );

    } catch (e) {
      setMessage(
        e instanceof Error
          ? e.message
          : 'Ошибка соединения с сервером'
      );
    } finally {
      setBusy(false);
    }
  }

  const last = rows[rows.length - 1];

  return (
    <main>
      <header>
        <div className="eyebrow">TELEGRAM MINI APP</div>
        <h1>Анализатор исторических данных</h1>
        <p>Учебный просмотр технических индикаторов по CSV.</p>
      </header>

      <section className="panel">
        <h2>Загрузить данные</h2>

        <p>
          CSV должен содержать столбцы
          <code> open, high, low, close </code>
          и не менее 50 строк.
        </p>

        <input
          type="file"
          accept=".csv,text/csv"
          onChange={e =>
            setFile(e.target.files?.[0] || null)
          }
        />

        <button
          onClick={analyze}
          disabled={!file || busy}
        >
          {busy ? 'Обработка…' : 'Рассчитать индикаторы'}
        </button>

        <p className="status">{message}</p>
      </section>

      {last && (
        <section className="panel">
          <h2>Последняя строка</h2>

          <div className="grid">
            {Object.entries(last).map(([k, v]) => (
              <div className="metric" key={k}>
                <span>{k.toUpperCase()}</span>
                <strong>{Number(v).toFixed(4)}</strong>
              </div>
            ))}
          </div>
        </section>
      )}

      <footer>
        Учебный инструмент. Не подключается к торговым
        платформам и не выполняет сделки.
      </footer>
    </main>
  );
}

