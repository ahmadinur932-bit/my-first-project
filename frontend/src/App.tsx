
import { useState } from 'react';

declare global {
  interface Window {
    Telegram?: {
      WebApp?: {
        initData: string;
        ready: () => void;
        expand: () => void;
      };
    };
  }
}

type Row = {
  open?: number;
  high?: number;
  low?: number;
  close: number;
  ema9: number;
  ema21: number;
  ema50: number;
  rsi14: number;
  macd: number;
  macd_signal: number;
};

const API =
  'https://telegram-market-backend-qlvk.onrender.com/api/analyze-csv';

function format(value: number | undefined) {
  if (value === undefined || !Number.isFinite(value)) return '—';
  return value.toFixed(4);
}

function Metric({
  name,
  value,
  description
}: {
  name: string;
  value: string;
  description: string;
}) {
  return (
    <div className="metric-card">
      <span className="metric-name">{name}</span>
      <strong>{value}</strong>
      <small>{description}</small>
    </div>
  );
}

function PriceChart({ rows }: { rows: Row[] }) {
  if (!rows.length) {
    return <div className="empty-chart">Загрузите CSV для отображения графика</div>;
  }

  const values = rows.slice(-60);
  const prices = values.map(r => r.close);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const range = max - min || 1;

  const points = prices.map((price, index) => {
    const x = (index / Math.max(prices.length - 1, 1)) * 100;
    const y = 90 - ((price - min) / range) * 80;
    return `${x},${y}`;
  }).join(' ');

  return (
    <div className="chart-wrap">
      <div className="chart-labels">
        <span>{format(max)}</span>
        <span>{format(min)}</span>
      </div>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none">
        {[20, 40, 60, 80].map(y => (
          <line
            key={y}
            x1="0"
            y1={y}
            x2="100"
            y2={y}
            stroke="#263346"
            strokeWidth=".35"
          />
        ))}
        <polyline
          points={points}
          fill="none"
          stroke="#54A9FF"
          strokeWidth="1.5"
          vectorEffect="non-scaling-stroke"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </svg>
      <div className="chart-caption">
        Последние {values.length} значений CLOSE
      </div>
    </div>
  );
}

function App() {
  const [file, setFile] = useState<File | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [message, setMessage] = useState(
    'Загрузите CSV-файл с историческими данными.'
  );
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState('');

  async function analyze() {
    if (!file || busy) return;

    setBusy(true);
    setMessage('Обрабатываем исторические данные...');
    setReport('');

    const body = new FormData();
    body.append('file', file);

    try {
      const initData = window.Telegram?.WebApp?.initData || '';

      if (!initData) {
        throw new Error('Откройте приложение через Telegram.');
      }

      const response = await fetch(API, {
        method: 'POST',
        headers: {
          'X-Telegram-Init-Data': initData
        },
        body
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || 'Ошибка обработки CSV');
      }

      const result: Row[] = data.indicators || [];
      setRows(result);

      if (!result.length) {
        throw new Error('Сервер не вернул показатели.');
      }

      const last = result[result.length - 1];

      const trend =
        last.ema9 > last.ema21 && last.ema21 > last.ema50
          ? 'Короткая, средняя и длинная EMA расположены по убыванию. Это описывает текущую структуру средних.'
          : last.ema9 < last.ema21 && last.ema21 < last.ema50
          ? 'Короткая, средняя и длинная EMA расположены по возрастанию. Это описывает текущую структуру средних.'
          : 'EMA расположены неоднородно. Между скользящими средними есть расхождение.';

      const rsi =
        last.rsi14 >= 70
          ? 'RSI находится выше 70.'
          : last.rsi14 <= 30
          ? 'RSI находится ниже 30.'
          : 'RSI находится между 30 и 70.';

      const macd =
        last.macd > last.macd_signal
          ? 'MACD выше сигнальной линии.'
          : last.macd < last.macd_signal
          ? 'MACD ниже сигнальной линии.'
          : 'MACD совпадает с сигнальной линией.';

      setReport(
        `СТРУКТУРА EMA\n${trend}\n\n` +
        `RSI 14\n${rsi} Значение: ${format(last.rsi14)}.\n\n` +
        `MACD\n${macd}\n\n` +
        `ИТОГ\n` +
        `Обработано ${data.rows_analyzed} строк исторических данных. ` +
        `Показатели описывают загруженную выборку и не являются прогнозом.`
      );

      setMessage(`Успешно обработано строк: ${data.rows_analyzed}`);
    } catch (error) {
      setRows([]);
      setReport('');
      setMessage(
        error instanceof Error
          ? error.message
          : 'Не удалось соединиться с сервером.'
      );
    } finally {
      setBusy(false);
    }
  }

  const last = rows[rows.length - 1];

  return (
    <main className="orvanta">
      <style>{`
        * { box-sizing: border-box; }

        body {
          margin: 0;
          background: #080D16;
          color: #EDF3FC;
          font-family: Inter, Arial, sans-serif;
        }

        .orvanta {
          min-height: 100vh;
          max-width: 900px;
          margin: auto;
          padding: 22px 16px 35px;
          background: #080D16;
        }

        .topbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding-bottom: 22px;
          border-bottom: 1px solid #1D293A;
        }

        .brand {
          display: flex;
          align-items: center;
          gap: 11px;
          font-size: 21px;
          font-weight: 800;
          letter-spacing: 2px;
        }

        .brand-icon {
          display: grid;
          place-items: center;
          width: 38px;
          height: 38px;
          border-radius: 11px;
          background: #142B45;
          color: #65B6FF;
          font-size: 21px;
        }

        .online {
          color: #54D6A0;
          font-size: 10px;
          letter-spacing: 1px;
          border: 1px solid #245744;
          padding: 7px 10px;
          border-radius: 20px;
        }

        .hero {
          padding: 28px 0 22px;
        }

        .eyebrow {
          color: #61AFFF;
          font-size: 10px;
          letter-spacing: 2px;
          font-weight: 700;
        }

        h1 {
          font-size: clamp(26px, 6vw, 38px);
          margin: 12px 0 8px;
          letter-spacing: -1px;
        }

        .muted {
          color: #8494AA;
          font-size: 13px;
          line-height: 1.6;
        }

        .panel {
          background: #101927;
          border: 1px solid #1E2C40;
          border-radius: 17px;
          padding: 19px;
          margin-bottom: 16px;
        }

        .panel h2 {
          font-size: 16px;
          margin: 0 0 15px;
        }

        .upload {
          border: 1px dashed #35516F;
          border-radius: 12px;
          padding: 20px 13px;
          text-align: center;
          background: #0C1522;
        }

        .upload-icon {
          font-size: 27px;
          margin-bottom: 8px;
        }

        input[type=file] {
          display: block;
          width: 100%;
          margin-top: 15px;
          color: #A9B7CA;
          font-size: 12px;
        }

        button {
          width: 100%;
          padding: 14px;
          margin-top: 15px;
          border: 0;
          border-radius: 11px;
          background: #2879CE;
          color: white;
          font-size: 14px;
          font-weight: 700;
          cursor: pointer;
        }

        button:disabled {
          opacity: .5;
          cursor: not-allowed;
        }

        .status {
          color: #8FA4BC;
          font-size: 12px;
          margin-top: 13px;
          line-height: 1.5;
        }

        .grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 11px;
        }

        .metric-card {
          min-width: 0;
          background: #142033;
          border: 1px solid #24364E;
          border-radius: 12px;
          padding: 14px;
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .metric-name {
          color: #8EA2BC;
          font-size: 11px;
          letter-spacing: 1px;
        }

        .metric-card strong {
          font-size: 21px;
          overflow-wrap: anywhere;
        }

        .metric-card small {
          color: #8293A9;
          font-size: 10px;
        }

        .chart-wrap {
          height: 220px;
          position: relative;
          padding: 10px 0 22px 47px;
        }

        .chart-wrap svg {
          width: 100%;
          height: 170px;
          overflow: visible;
        }

        .chart-labels {
          position: absolute;
          left: 0;
          top: 8px;
          bottom: 34px;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          color: #8395AD;
          font-size: 10px;
        }

        .chart-caption {
          text-align: center;
          color: #8293A9;
          font-size: 10px;
          margin-top: 4px;
        }

        .empty-chart {
          display: grid;
          place-items: center;
          height: 180px;
          color: #8192A8;
          font-size: 12px;
        }

        .report {
          white-space: pre-line;
          color: #C2D0E1;
          font-size: 13px;
          line-height: 1.8;
        }

        .footer {
          text-align: center;
          color: #586B83;
          font-size: 10px;
          padding: 20px 0 5px;
          letter-spacing: 1px;
        }

        @media (min-width: 600px) {
          .grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
        }
      `}</style>

      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">◈</div>
          ORVANTA
        </div>
        <div className="online">● SYSTEM ONLINE</div>
      </header>

      <section className="hero">
        <div className="eyebrow">ANALYTICAL PLATFORM</div>
        <h1>Market Analytics</h1>
        <p className="muted">
          Профессиональный просмотр и изучение исторических рыночных данных.
        </p>
      </section>

      <section className="panel">
        <h2>Загрузка данных</h2>
        <div className="upload">
          <div className="upload-icon">⇧</div>
          <strong>Импорт CSV-файла</strong>
          <p className="muted">
            Столбцы open, high, low, close. Минимум 50 строк.
          </p>
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={e => setFile(e.target.files?.[0] || null)}
          />
        </div>
        <button onClick={analyze} disabled={!file || busy}>
          {busy ? 'АНАЛИЗ ДАННЫХ...' : 'РАССЧИТАТЬ ПОКАЗАТЕЛИ'}
        </button>
        <div className="status">{message}</div>
      </section>

      {last && (
        <>
          <section className="panel">
            <h2>Технические показатели</h2>
            <div className="grid">
              <Metric name="CLOSE" value={format(last.close)} description="Последняя цена в данных" />
              <Metric name="EMA 9" value={format(last.ema9)} description="Краткосрочная средняя" />
              <Metric name="EMA 21" value={format(last.ema21)} description="Среднесрочная средняя" />
              <Metric name="EMA 50" value={format(last.ema50)} description="Долгосрочная средняя" />
              <Metric name="RSI 14" value={format(last.rsi14)} description="Индекс относительной силы" />
              <Metric name="MACD" value={format(last.macd)} description="Разница EMA 12 и EMA 26" />
            </div>
          </section>

          <section className="panel">
            <h2>Историческая динамика</h2>
            <PriceChart rows={rows} />
          </section>

          <section className="panel">
            <h2>Аналитический отчёт</h2>
            <div className="report">{report}</div>
          </section>
        </>
      )}

      <footer className="footer">
        ORVANTA · EDUCATIONAL ANALYTICS · 2027
        <p>Исторические данные. Не прогноз и не торговая рекомендация.</p>
      </footer>
    </main>
  );
}

export default App;



