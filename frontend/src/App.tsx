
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
  return value !== undefined && Number.isFinite(value)
    ? value.toFixed(4)
    : '—';
}

function makePoints(values: number[], min: number, max: number) {
  const range = max - min || 1;

  return values.map((value, index) => {
    const x = index / Math.max(values.length - 1, 1) * 100;
    const y = 90 - ((value - min) / range) * 80;
    return `${x},${y}`;
  }).join(' ');
}

function Chart({
  title,
  values,
  secondValues,
  min,
  max,
  thresholds = [],
  labels
}: {
  title: string;
  values: number[];
  secondValues?: number[];
  min?: number;
  max?: number;
  thresholds?: number[];
  labels?: string[];
}) {
  if (!values.length) {
    return (
      <section className="panel">
        <h2>{title}</h2>
        <div className="empty">Нет данных</div>
      </section>
    );
  }

  const all = [...values, ...(secondValues || [])];
  const low = min ?? Math.min(...all);
  const high = max ?? Math.max(...all);
  const range = high - low || 1;

  const yPosition = (value: number) =>
    90 - ((value - low) / range) * 80;

  return (
    <section className="panel">
      <h2>{title}</h2>

      <div className="chart-labels">
        <span>{format(high)}</span>
        <span>{format(low)}</span>
      </div>

      <div className="chart">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          {[20, 40, 60, 80].map(y => (
            <line
              key={y}
              x1="0"
              y1={y}
              x2="100"
              y2={y}
              stroke="#26364B"
              strokeWidth=".35"
            />
          ))}

          {thresholds.map(level => (
            <line
              key={level}
              x1="0"
              x2="100"
              y1={yPosition(level)}
              y2={yPosition(level)}
              stroke="#D5A64D"
              strokeWidth=".65"
              strokeDasharray="2 2"
            />
          ))}

          <polyline
            points={makePoints(values, low, high)}
            fill="none"
            stroke="#55ADFF"
            strokeWidth="1.6"
            vectorEffect="non-scaling-stroke"
            strokeLinejoin="round"
          />

          {secondValues && (
            <polyline
              points={makePoints(secondValues, low, high)}
              fill="none"
              stroke="#E7AD59"
              strokeWidth="1.3"
              vectorEffect="non-scaling-stroke"
              strokeLinejoin="round"
            />
          )}
        </svg>
      </div>

      {labels && (
        <div className="legend">
          {labels.map((label, index) => (
            <span key={label}>
              <i className={index === 0 ? 'blue' : 'gold'} />
              {label}
            </span>
          ))}
        </div>
      )}

      {thresholds.length > 0 && (
        <p className="hint">
          Пунктирные линии: {thresholds.join(' и ')}.
        </p>
      )}
    </section>
  );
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
    <div className="metric">
      <span>{name}</span>
      <strong>{value}</strong>
      <small>{description}</small>
    </div>
  );
}

export default function App() {
  const [file, setFile] = useState<File | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [message, setMessage] = useState(
    'Загрузите CSV с историческими данными.'
  );
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState('');

  async function analyze() {
    if (!file || busy) return;

    setBusy(true);
    setMessage('Обрабатываем данные...');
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
        throw new Error(data.detail || 'Ошибка обработки файла');
      }

      const result: Row[] = data.indicators || [];

      if (!result.length) {
        throw new Error('Сервер не вернул данные.');
      }

      setRows(result);

      const last = result[result.length - 1];

      const emaText =
        last.ema9 > last.ema21 && last.ema21 > last.ema50
          ? 'EMA9 выше EMA21, а EMA21 выше EMA50.'
          : last.ema9 < last.ema21 && last.ema21 < last.ema50
          ? 'EMA9 ниже EMA21, а EMA21 ниже EMA50.'
          : 'Скользящие средние расположены неоднородно.';

      const rsiText =
        last.rsi14 >= 70
          ? 'RSI находится выше уровня 70.'
          : last.rsi14 <= 30
          ? 'RSI находится ниже уровня 30.'
          : 'RSI находится между уровнями 30 и 70.';

      const macdText =
        last.macd > last.macd_signal
          ? 'MACD выше сигнальной линии.'
          : last.macd < last.macd_signal
          ? 'MACD ниже сигнальной линии.'
          : 'MACD совпадает с сигнальной линией.';

      setReport(
        `EMA: ${emaText}\n\n` +
        `RSI: ${rsiText}\n\n` +
        `MACD: ${macdText}\n\n` +
        `Обработано ${data.rows_analyzed} строк. ` +
        'Это описание исторических показателей, а не прогноз.'
      );

      setMessage(`Успешно обработано строк: ${data.rows_analyzed}`);
    } catch (error) {
      setRows([]);
      setReport('');
      setMessage(
        error instanceof Error
          ? error.message
          : 'Ошибка соединения с сервером'
      );
    } finally {
      setBusy(false);
    }
  }

  const last = rows[rows.length - 1];

  const chartRows = rows.slice(-60);
  const prices = chartRows.map(r => r.close);
  const rsiValues = chartRows.map(r => r.rsi14);
  const macdValues = chartRows.map(r => r.macd);
  const signalValues = chartRows.map(r => r.macd_signal);

  return (
    <main className="app">
      <style>{`
        * { box-sizing: border-box; }

        body {
          margin: 0;
          background: #080D16;
          color: #EDF3FC;
          font-family: Arial, sans-serif;
        }

        .app {
          max-width: 900px;
          min-height: 100vh;
          margin: auto;
          padding: 20px 15px 35px;
        }

        .topbar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          border-bottom: 1px solid #233247;
          padding-bottom: 20px;
        }

        .brand {
          font-size: 22px;
          font-weight: 800;
          letter-spacing: 2px;
        }

        .online {
          font-size: 10px;
          color: #55D5A0;
          border: 1px solid #245642;
          border-radius: 20px;
          padding: 7px 10px;
        }

        .hero { padding: 28px 0 20px; }

        .eyebrow {
          color: #59ADFF;
          font-size: 10px;
          letter-spacing: 2px;
        }

        h1 { font-size: 34px; margin: 12px 0 8px; }

        h2 { font-size: 16px; margin: 0 0 18px; }

        .muted, .hint {
          color: #899BB2;
          font-size: 12px;
          line-height: 1.6;
        }

        .panel {
          background: #101927;
          border: 1px solid #24344A;
          border-radius: 15px;
          padding: 17px;
          margin-bottom: 15px;
        }

        .upload {
          padding: 20px 12px;
          border: 1px dashed #45617F;
          border-radius: 12px;
          text-align: center;
          background: #0B1421;
        }

        input {
          width: 100%;
          margin-top: 15px;
          color: #AFC0D5;
          font-size: 12px;
        }

        button {
          width: 100%;
          padding: 14px;
          margin-top: 15px;
          border: none;
          border-radius: 10px;
          color: white;
          background: #2879CE;
          font-weight: bold;
        }

        button:disabled { opacity: .5; }

        .status {
          color: #9AADC4;
          font-size: 12px;
          margin-top: 13px;
        }

        .grid {
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 10px;
        }

        .metric {
          display: flex;
          flex-direction: column;
          gap: 8px;
          padding: 13px;
          border-radius: 11px;
          background: #162338;
          border: 1px solid #2A3D56;
          min-width: 0;
        }

        .metric span, .metric small {
          color: #8EA2BC;
          font-size: 10px;
        }

        .metric strong {
          font-size: 19px;
          overflow-wrap: anywhere;
        }

        .chart {
          height: 180px;
          margin-left: 48px;
        }

        .chart svg {
          width: 100%;
          height: 100%;
          overflow: visible;
        }

        .chart-labels {
          float: left;
          height: 180px;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          color: #8FA2BA;
          font-size: 10px;
        }

        .legend {
          display: flex;
          gap: 18px;
          margin-top: 15px;
          color: #9EADC1;
          font-size: 11px;
        }

        .legend span {
          display: flex;
          align-items: center;
          gap: 6px;
        }

        .legend i {
          display: inline-block;
          width: 9px;
          height: 9px;
          border-radius: 50%;
        }

        .blue { background: #55ADFF; }
        .gold { background: #E7AD59; }

        .hint { margin-bottom: 0; }

        .empty {
          height: 150px;
          display: grid;
          place-items: center;
          color: #899BB2;
        }

        .report {
          white-space: pre-line;
          line-height: 1.8;
          color: #C6D4E5;
          font-size: 13px;
        }

        footer {
          text-align: center;
          color: #64768E;
          font-size: 10px;
          padding: 20px 0;
        }

        @media(min-width: 600px) {
          .grid { grid-template-columns: repeat(3, 1fr); }
        }
      `}</style>

      <header className="topbar">
        <div className="brand">◈ ORVANTA</div>
        <div className="online">● SYSTEM ONLINE</div>
      </header>

      <section className="hero">
        <div className="eyebrow">ANALYTICAL PLATFORM</div>
        <h1>Market Analytics</h1>
        <p className="muted">
          Анализ и визуализация исторических данных.
        </p>
      </section>

      <section className="panel">
        <h2>Загрузка CSV</h2>
        <div className="upload">
          <strong>⇧ Импорт исторических данных</strong>
          <p className="muted">
            open, high, low, close · минимум 50 строк
          </p>
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={e => setFile(e.target.files?.[0] || null)}
          />
        </div>

        <button onClick={analyze} disabled={!file || busy}>
          {busy ? 'ОБРАБОТКА...' : 'РАССЧИТАТЬ И ПОСТРОИТЬ ГРАФИКИ'}
        </button>

        <p className="status">{message}</p>
      </section>

      {last && (
        <>
          <section className="panel">
            <h2>Основные показатели</h2>
            <div className="grid">
              <Metric name="CLOSE" value={format(last.close)} description="Последнее значение" />
              <Metric name="EMA 9" value={format(last.ema9)} description="Краткосрочная средняя" />
              <Metric name="EMA 21" value={format(last.ema21)} description="Среднесрочная средняя" />
              <Metric name="EMA 50" value={format(last.ema50)} description="Долгосрочная средняя" />
              <Metric name="RSI 14" value={format(last.rsi14)} description="Индекс относительной силы" />
              <Metric name="MACD" value={format(last.macd)} description="Линия MACD" />
            </div>
          </section>

          <Chart
            title="График цены CLOSE"
            values={prices}
          />

          <Chart
            title="Индекс RSI 14"
            values={rsiValues}
            min={0}
            max={100}
            thresholds={[30, 70]}
          />

          <Chart
            title="MACD и сигнальная линия"
            values={macdValues}
            secondValues={signalValues}
            labels={['MACD', 'Signal']}
          />

          <section className="panel">
            <h2>Аналитический отчёт</h2>
            <div className="report">{report}</div>
          </section>
        </>
      )}

      <footer>
        ORVANTA · HISTORICAL DATA ANALYTICS
        <p>Образовательный инструмент. Не прогноз и не торговая рекомендация.</p>
      </footer>
    </main>
  );
}


 



