
import { useEffect, useMemo, useRef, useState } from "react";

const API_URL = "https://telegram-market-backend-qlvk.onrender.com";
const HISTORY_KEY = "orvanta_max_history";

type Row = {
  open: number;
  high: number;
  low: number;
  close: number;
  ema9: number | null;
  ema21: number | null;
  ema50: number | null;
  rsi14: number | null;
  macd: number | null;
  macd_signal: number | null;
  macd_histogram?: number | null;
  atr14?: number | null;
  bb_upper?: number | null;
  bb_middle?: number | null;
  bb_lower?: number | null;
  change_percent?: number | null;
  volatility20?: number | null;
  volume?: number | null;
};

type Statistics = {
  original_rows: number;
  valid_rows: number;
  invalid_rows: number;
  data_quality_percent: number;
  first_close: number;
  last_close: number;
  minimum_close: number;
  maximum_close: number;
  average_close: number;
  total_change_percent: number;
  average_change_percent: number;
  volatility_percent: number;
  positive_periods: number;
  negative_periods: number;
  average_volume: number | null;
  latest_indicators: Record<string, number | null>;
};

type Analysis = {
  id: string;
  filename: string;
  date: string;
  rowsAnalyzed: number;
  rows: Row[];
  statistics: Statistics;
  report: string;
};

type Tab = "dashboard" | "analytics" | "history" | "settings";

function readHistory(): Analysis[] {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
  } catch {
    return [];
  }
}

function format(value: number | null | undefined, digits = 4) {
  return value === null || value === undefined || !Number.isFinite(value)
    ? "—"
    : value.toFixed(digits);
}

function createReport(
  filename: string,
  rowsAnalyzed: number,
  rows: Row[],
  stats: Statistics
) {
  const last = rows[rows.length - 1];

  return [
    "ORVANTA MAX — ADVANCED ANALYTICS REPORT",
    "========================================",
    `File: ${filename}`,
    `Date: ${new Date().toLocaleString("ru-RU")}`,
    "",
    "DATA QUALITY",
    `Original rows: ${stats.original_rows}`,
    `Valid rows: ${stats.valid_rows}`,
    `Invalid rows: ${stats.invalid_rows}`,
    `Quality: ${stats.data_quality_percent}%`,
    "",
    "PRICE STATISTICS",
    `First close: ${format(stats.first_close)}`,
    `Last close: ${format(stats.last_close)}`,
    `Minimum close: ${format(stats.minimum_close)}`,
    `Maximum close: ${format(stats.maximum_close)}`,
    `Average close: ${format(stats.average_close)}`,
    `Total historical change: ${format(stats.total_change_percent)}%`,
    `Average change: ${format(stats.average_change_percent)}%`,
    `Volatility: ${format(stats.volatility_percent)}%`,
    `Positive periods: ${stats.positive_periods}`,
    `Negative periods: ${stats.negative_periods}`,
    "",
    "LATEST INDICATORS",
    `EMA 9: ${format(last.ema9)}`,
    `EMA 21: ${format(last.ema21)}`,
    `EMA 50: ${format(last.ema50)}`,
    `RSI 14: ${format(last.rsi14)}`,
    `MACD: ${format(last.macd, 6)}`,
    `MACD Signal: ${format(last.macd_signal, 6)}`,
    `MACD Histogram: ${format(last.macd_histogram, 6)}`,
    `ATR 14: ${format(last.atr14, 6)}`,
    `Bollinger Upper: ${format(last.bb_upper)}`,
    `Bollinger Middle: ${format(last.bb_middle)}`,
    `Bollinger Lower: ${format(last.bb_lower)}`,
    `Average Volume: ${format(stats.average_volume)}`,
    "",
    "EDUCATIONAL NOTICE",
    "This report describes historical data only.",
    "Indicators do not guarantee future market behavior.",
    "This report is not a trading recommendation."
  ].join("\n");
}

function Metric({
  title,
  value,
  subtitle
}: {
  title: string;
  value: string;
  subtitle?: string;
}) {
  return (
    <div className="metric">
      <span>{title}</span>
      <strong>{value}</strong>
      {subtitle && <small>{subtitle}</small>}
    </div>
  );
}

function Chart({
  title,
  values,
  color,
  secondValues,
  secondColor,
  thresholds
}: {
  title: string;
  values: (number | null | undefined)[];
  color: string;
  secondValues?: (number | null | undefined)[];
  secondColor?: string;
  thresholds?: number[];
}) {
  const clean = [
    ...values.filter((v): v is number => v != null && Number.isFinite(v)),
    ...(secondValues || []).filter(
      (v): v is number => v != null && Number.isFinite(v)
    )
  ];

  if (clean.length < 2) {
    return (
      <div className="chart-card">
        <h3>{title}</h3>
        <div className="empty-chart">Недостаточно данных</div>
      </div>
    );
  }

  const min = Math.min(...clean, ...(thresholds || []));
  const max = Math.max(...clean, ...(thresholds || []));
  const range = max - min || 1;

  const makePoints = (data: (number | null | undefined)[]) => {
    const valid = data.filter(
      (v): v is number => v != null && Number.isFinite(v)
    );

    return valid.map((value, index) => {
      const x = (index / Math.max(valid.length - 1, 1)) * 100;
      const y = 90 - ((value - min) / range) * 80;
      return `${x},${y}`;
    }).join(" ");
  };

  return (
    <div className="chart-card">
      <div className="chart-heading">
        <h3>{title}</h3>
        <span>{format(clean[clean.length - 1], 4)}</span>
      </div>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none">
        {[20, 40, 60, 80].map((y) => (
          <line
            key={y}
            x1="0"
            x2="100"
            y1={y}
            y2={y}
            stroke="rgba(255,255,255,.08)"
            strokeWidth=".4"
          />
        ))}
        {thresholds?.map((value) => (
          <line
            key={value}
            x1="0"
            x2="100"
            y1={90 - ((value - min) / range) * 80}
            y2={90 - ((value - min) / range) * 80}
            stroke="rgba(255,255,255,.35)"
            strokeDasharray="2 2"
            strokeWidth=".6"
          />
        ))}
        <polyline
          points={makePoints(values)}
          fill="none"
          stroke={color}
          strokeWidth="1.5"
          vectorEffect="non-scaling-stroke"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {secondValues && (
          <polyline
            points={makePoints(secondValues)}
            fill="none"
            stroke={secondColor || "#f1bd78"}
            strokeWidth="1.3"
            vectorEffect="non-scaling-stroke"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        )}
      </svg>
      {secondValues && (
        <div className="legend">
          <span style={{ color }}>● Первая линия</span>
          <span style={{ color: secondColor }}>● Вторая линия</span>
        </div>
      )}
    </div>
  );
}

export default function App() {
  const [tab, setTab] = useState<Tab>("dashboard");
  const [history, setHistory] = useState<Analysis[]>(readHistory);
  const [current, setCurrent] = useState<Analysis | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
    } catch {
      setMessage("Не удалось сохранить историю.");
    }
  }, [history]);

  const rows = current?.rows ?? [];
  const last = rows.length ? rows[rows.length - 1] : null;
  const stats = current?.statistics;

  const filteredHistory = useMemo(
    () => history.filter((item) =>
      item.filename.toLowerCase().includes(search.toLowerCase())
    ),
    [history, search]
  );

  async function analyzeFile() {
    if (!file) {
      setMessage("Сначала выбери CSV-файл.");
      return;
    }

    setLoading(true);
    setMessage("");

    try {
      const form = new FormData();
      form.append("file", file);

      const telegramData =
        window.Telegram?.WebApp?.initData || "";

      const response = await fetch(`${API_URL}/api/analyze-csv`, {
        method: "POST",
        headers: {
          "X-Telegram-Init-Data": telegramData
        },
        body: form
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Ошибка анализа.");
      }

      if (!data.indicators?.length || !data.statistics) {
        throw new Error("Сервер вернул неполный результат.");
      }

      const resultRows: Row[] = data.indicators;
      const statistics: Statistics = data.statistics;

      const report = createReport(
        file.name,
        data.rows_analyzed,
        resultRows,
        statistics
      );

      const item: Analysis = {
        id: `${Date.now()}-${Math.random()}`,
        filename: file.name,
        date: new Date().toLocaleString("ru-RU"),
        rowsAnalyzed: data.rows_analyzed,
        rows: resultRows,
        statistics,
        report
      };

      setCurrent(item);
      setHistory((previous) => [item, ...previous].slice(0, 30));
      setTab("dashboard");
      setMessage("Расширенный анализ завершён.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Ошибка анализа."
      );
    } finally {
      setLoading(false);
    }
  }

  function downloadReport(item: Analysis) {
    const blob = new Blob([item.report], {
      type: "text/plain;charset=utf-8"
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `ORVANTA_${item.id}.txt`;
    link.click();

    URL.revokeObjectURL(url);
  }

  function deleteAnalysis(id: string) {
    setHistory((previous) =>
      previous.filter((item) => item.id !== id)
    );

    if (current?.id === id) setCurrent(null);
  }

  function clearHistory() {
    if (!window.confirm("Удалить всю историю?")) return;
    setHistory([]);
    setCurrent(null);
  }

  return (
    <div className="app">
      <style>{`
        * { box-sizing: border-box; }
        body {
          margin: 0; background: #080b12; color: #f3f5fa;
          font-family: Inter, Arial, sans-serif;
        }
        button, input { font: inherit; }
        button { cursor: pointer; }
        .app { min-height: 100vh; padding-bottom: 35px; }
        .topbar {
          height: 76px; display: flex; align-items: center;
          justify-content: space-between; padding: 0 5%;
          border-bottom: 1px solid #202635; background: #0c1019;
        }
        .brand { display: flex; align-items: center; gap: 12px; }
        .logo {
          width: 38px; height: 38px; border-radius: 12px;
          background: linear-gradient(135deg,#647dff,#8d5cff);
          display: grid; place-items: center; font-weight: 900;
        }
        .brand strong { letter-spacing: 2px; font-size: 17px; }
        .brand small { display: block; color: #78849b; margin-top: 3px; }
        .status {
          color: #6ed8a0; font-size: 12px;
          border: 1px solid #24553e; padding: 7px 11px;
          border-radius: 20px;
        }
        .layout {
          max-width: 1300px; margin: auto; padding: 30px 22px;
          display: grid; grid-template-columns: 205px minmax(0,1fr);
          gap: 25px;
        }
        .sidebar { display: flex; flex-direction: column; gap: 8px; }
        .nav {
          border: 0; background: transparent; color: #8d98ad;
          text-align: left; padding: 13px 15px; border-radius: 10px;
        }
        .nav.active, .nav:hover { color: white; background: #171e2d; }
        .main { min-width: 0; }
        .page-title {
          display: flex; justify-content: space-between;
          align-items: center; margin-bottom: 24px; gap: 15px;
        }
        h1 { font-size: 25px; margin: 0; }
        .muted { color: #8490a6; font-size: 13px; margin-top: 7px; }
        .upload, .panel, .chart-card, .metric {
          background: #101622; border: 1px solid #222d3e;
          border-radius: 13px; padding: 17px;
        }
        .upload { margin-bottom: 20px; }
        .upload-row {
          display: flex; gap: 12px; flex-wrap: wrap;
          align-items: center; margin-top: 15px;
        }
        .file-button, .primary, .secondary, .danger {
          border: 0; border-radius: 9px; padding: 11px 15px;
          font-weight: 600; font-size: 13px;
        }
        .file-button, .secondary { background: #202a3c; color: #e7ecf8; }
        .primary {
          background: linear-gradient(110deg,#647dff,#895bff);
          color: white;
        }
        .primary:disabled { opacity: .5; cursor: not-allowed; }
        .danger { background: #3a2029; color: #ff9aab; }
        .filename { color: #aab5c9; font-size: 13px; }
        .message { color: #a9b9ff; font-size: 13px; margin-top: 12px; }
        .metrics {
          display: grid; grid-template-columns: repeat(4,minmax(0,1fr));
          gap: 12px; margin-bottom: 15px;
        }
        .metric span { display: block; color: #8d99ae; font-size: 12px; }
        .metric strong { display: block; font-size: 21px; margin-top: 12px; }
        .metric small { color: #68758c; display: block; margin-top: 7px; }
        .charts {
          display: grid; grid-template-columns: repeat(2,minmax(0,1fr));
          gap: 13px;
        }
        .chart-card { min-width: 0; }
        .chart-heading {
          display: flex; align-items: center;
          justify-content: space-between; gap: 10px;
        }
        .chart-heading h3, .panel h3, .chart-card h3 {
          font-size: 14px; margin: 0;
        }
        .chart-heading span { color: #aeb9d0; font-size: 12px; }
        .chart-card svg {
          width: 100%; height: 175px; margin-top: 15px;
          overflow: visible;
        }
        .legend { display: flex; gap: 15px; font-size: 11px; margin-top: 5px; }
        .empty-chart { color: #7f8ba1; padding: 40px 0; font-size: 13px; }
        .panel { margin-bottom: 15px; }
        .panel p { color: #a0abc0; font-size: 13px; line-height: 1.7; }
        .report {
          white-space: pre-wrap; color: #b6c0d2; font-size: 12px;
          line-height: 1.7; background: #0b1019;
          border-radius: 10px; padding: 15px; overflow-wrap: anywhere;
        }
        .history-item {
          display: flex; justify-content: space-between; gap: 12px;
          align-items: center; padding: 15px 0;
          border-bottom: 1px solid #222d3e;
        }
        .history-item:last-child { border: 0; }
        .history-item strong { font-size: 13px; }
        .history-item small { display: block; color: #7f8ba1; margin-top: 6px; }
        .history-actions { display: flex; gap: 7px; flex-wrap: wrap; }
        .search {
          width: 100%; padding: 12px; margin: 15px 0;
          background: #0b1019; border: 1px solid #283348;
          color: white; border-radius: 9px; outline: none;
        }
        .tag {
          display: inline-block; font-size: 11px; color: #8ca1ff;
          background: #202744; padding: 6px 9px;
          border-radius: 20px; margin: 5px 5px 0 0;
        }
        .empty { text-align: center; padding: 50px 15px; color: #8490a6; font-size: 13px; }
        .footer { text-align: center; color: #58657a; font-size: 11px; padding: 15px; }
        @media(max-width:750px) {
          .layout { display: block; padding: 20px 13px; }
          .sidebar { flex-direction: row; overflow-x: auto; margin-bottom: 22px; padding-bottom: 7px; }
          .nav { white-space: nowrap; padding: 11px; font-size: 12px; }
          .metrics { grid-template-columns: repeat(2,minmax(0,1fr)); }
          .charts { grid-template-columns: 1fr; }
          .topbar { padding: 0 15px; }
          .status { font-size: 10px; }
          h1 { font-size: 21px; }
          .history-item { align-items: flex-start; flex-direction: column; }
        }
      `}</style>

      <header className="topbar">
        <div className="brand">
          <div className="logo">O</div>
          <div>
            <strong>ORVANTA</strong>
            <small>MAX · ADVANCED ANALYTICS</small>
          </div>
        </div>
        <div className="status">● ANALYTICS ONLINE</div>
      </header>

      <div className="layout">
        <aside className="sidebar">
          {([
            ["dashboard", "▦ Обзор"],
            ["analytics", "◈ Аналитика"],
            ["history", "◷ История"],
            ["settings", "⚙ Настройки"]
          ] as [Tab, string][]).map(([id, label]) => (
            <button
              key={id}
              className={`nav ${tab === id ? "active" : ""}`}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </aside>

        <main className="main">
          {tab === "dashboard" && (
            <>
              <div className="page-title">
                <div>
                  <h1>Панель анализа</h1>
                  <div className="muted">
                    ORVANTA MAX · Историческая аналитика
                  </div>
                </div>
                <span className="tag">VERSION 2.0</span>
              </div>

              <section className="upload">
                <strong>Загрузка исторических данных</strong>
                <p className="muted">
                  CSV: open, high, low, close. Минимум 50 корректных строк.
                </p>
                <div className="upload-row">
                  <input
                    ref={inputRef}
                    type="file"
                    accept=".csv,text/csv"
                    hidden
                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                  />
                  <button
                    className="file-button"
                    onClick={() => inputRef.current?.click()}
                  >
                    Выбрать CSV
                  </button>
                  <span className="filename">
                    {file?.name || "Файл не выбран"}
                  </span>
                  <button
                    className="primary"
                    onClick={analyzeFile}
                    disabled={loading || !file}
                  >
                    {loading ? "Анализируем..." : "Начать анализ"}
                  </button>
                </div>
                {message && <div className="message">{message}</div>}
              </section>

              {current && last && stats ? (
                <>
                  <div className="metrics">
                    <Metric title="Последнее закрытие" value={format(last.close)} />
                    <Metric title="RSI 14" value={format(last.rsi14, 2)} />
                    <Metric title="ATR 14" value={format(last.atr14, 5)} />
                    <Metric title="Волатильность" value={`${format(stats.volatility_percent, 4)}%`} />
                    <Metric title="EMA 9" value={format(last.ema9)} />
                    <Metric title="EMA 21" value={format(last.ema21)} />
                    <Metric title="EMA 50" value={format(last.ema50)} />
                    <Metric title="MACD" value={format(last.macd, 6)} />
                  </div>

                  <div className="charts">
                    <Chart
                      title="Цена закрытия"
                      values={rows.map((r) => r.close)}
                      color="#8295ff"
                    />
                    <Chart
                      title="EMA 9 и EMA 21"
                      values={rows.map((r) => r.ema9)}
                      secondValues={rows.map((r) => r.ema21)}
                      color="#65d6bd"
                      secondColor="#f1bd78"
                    />
                    <Chart
                      title="EMA 50"
                      values={rows.map((r) => r.ema50)}
                      color="#c18aff"
                    />
                    <Chart
                      title="RSI 14"
                      values={rows.map((r) => r.rsi14)}
                      color="#c18aff"
                      thresholds={[30, 70]}
                    />
                    <Chart
                      title="MACD и Signal"
                      values={rows.map((r) => r.macd)}
                      secondValues={rows.map((r) => r.macd_signal)}
                      color="#65d6bd"
                      secondColor="#f1bd78"
                    />
                    <Chart
                      title="MACD Histogram"
                      values={rows.map((r) => r.macd_histogram)}
                      color="#8295ff"
                    />
                    <Chart
                      title="Bollinger Upper / Lower"
                      values={rows.map((r) => r.bb_upper)}
                      secondValues={rows.map((r) => r.bb_lower)}
                      color="#65d6bd"
                      secondColor="#f1bd78"
                    />
                    <Chart
                      title="ATR 14"
                      values={rows.map((r) => r.atr14)}
                      color="#f1bd78"
                    />
                  </div>

                  <section className="panel" style={{ marginTop: 15 }}>
                    <h3>Последний анализ</h3>
                    <p>
                      Файл: {current.filename}<br />
                      Обработано строк: {current.rowsAnalyzed}<br />
                      Дата: {current.date}
                    </p>
                    <button className="secondary" onClick={() => downloadReport(current)}>
                      Скачать отчёт
                    </button>
                  </section>
                </>
              ) : (
                <section className="panel empty">
                  <div style={{ fontSize: 30 }}>◈</div>
                  <strong>Анализ ещё не загружен</strong>
                  <p>Выбери исторический CSV-файл.</p>
                </section>
              )}
            </>
          )}

          {tab === "analytics" && (
            <>
              <div className="page-title">
                <div>
                  <h1>Расширенная аналитика</h1>
                  <div className="muted">Статистика и качество исторических данных</div>
                </div>
              </div>

              {stats && last ? (
                <>
                  <div className="metrics">
                    <Metric title="Качество данных" value={`${format(stats.data_quality_percent, 2)}%`} />
                    <Metric title="Всего строк" value={String(stats.original_rows)} />
                    <Metric title="Корректных строк" value={String(stats.valid_rows)} />
                    <Metric title="Исключено строк" value={String(stats.invalid_rows)} />
                    <Metric title="Минимум Close" value={format(stats.minimum_close)} />
                    <Metric title="Максимум Close" value={format(stats.maximum_close)} />
                    <Metric title="Средний Close" value={format(stats.average_close)} />
                    <Metric title="Изменение за период" value={`${format(stats.total_change_percent, 3)}%`} />
                  </div>

                  <section className="panel">
                    <h3>Историческая статистика</h3>
                    <p>Среднее изменение: {format(stats.average_change_percent, 5)}%</p>
                    <p>Волатильность: {format(stats.volatility_percent, 5)}%</p>
                    <p>Положительные изменения: {stats.positive_periods}</p>
                    <p>Отрицательные изменения: {stats.negative_periods}</p>
                    <p>Средний объём: {format(stats.average_volume)}</p>
                  </section>

                  <section className="panel">
                    <h3>Описание индикаторов</h3>
                    <p><b>EMA:</b> экспоненциальная скользящая средняя.</p>
                    <p><b>RSI:</b> осциллятор относительной силы.</p>
                    <p><b>MACD:</b> разница двух экспоненциальных средних.</p>
                    <p><b>ATR:</b> средний истинный диапазон, описывает исторический масштаб движения цены.</p>
                    <p><b>Bollinger Bands:</b> полосы вокруг скользящей средней, рассчитанные с использованием стандартного отклонения.</p>
                    <p><b>Volatility:</b> стандартное отклонение процентных изменений в исторической выборке.</p>
                  </section>

                  <section className="panel">
                    <h3>Последние значения Bollinger Bands</h3>
                    <p>Upper: {format(last.bb_upper)}</p>
                    <p>Middle: {format(last.bb_middle)}</p>
                    <p>Lower: {format(last.bb_lower)}</p>
                  </section>

                  <section className="panel">
                    <h3>Полный отчёт</h3>
                    <pre className="report">{current?.report}</pre>
                    <button className="primary" onClick={() => current && downloadReport(current)}>
                      Экспортировать отчёт
                    </button>
                  </section>
                </>
              ) : (
                <section className="panel empty">
                  Сначала загрузи CSV на главной странице.
                </section>
              )}
            </>
          )}

          {tab === "history" && (
            <>
              <div className="page-title">
                <div>
                  <h1>История анализов</h1>
                  <div className="muted">Сохранённые результаты на устройстве</div>
                </div>
                {history.length > 0 && (
                  <button className="danger" onClick={clearHistory}>
                    Очистить
                  </button>
                )}
              </div>

              <section className="panel">
                <input
                  className="search"
                  placeholder="Поиск по названию файла..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />

                {filteredHistory.length ? filteredHistory.map((item) => (
                  <div className="history-item" key={item.id}>
                    <div>
                      <strong>{item.filename}</strong>
                      <small>{item.date} · {item.rowsAnalyzed} строк</small>
                      <small>Качество: {format(item.statistics.data_quality_percent, 2)}%</small>
                    </div>
                    <div className="history-actions">
                      <button
                        className="secondary"
                        onClick={() => {
                          setCurrent(item);
                          setTab("dashboard");
                        }}
                      >
                        Открыть
                      </button>
                      <button className="secondary" onClick={() => downloadReport(item)}>
                        Отчёт
                      </button>
                      <button className="danger" onClick={() => deleteAnalysis(item.id)}>
                        Удалить
                      </button>
                    </div>
                  </div>
                )) : (
                  <div className="empty">История пока пуста.</div>
                )}
              </section>
            </>
          )}

          {tab === "settings" && (
            <>
              <div className="page-title">
                <div>
                  <h1>Настройки</h1>
                  <div className="muted">Информация о системе</div>
                </div>
              </div>

              <section className="panel">
                <h3>ORVANTA MAX</h3>
                <p>Версия интерфейса: 2.0</p>
                <p>Backend API: {API_URL}</p>
                <span className="tag">CSV Analyzer</span>
                <span className="tag">Advanced Statistics</span>
                <span className="tag">Technical Indicators</span>
                <span className="tag">Local History</span>
              </section>

              <section className="panel">
                <h3>AI-интеграции</h3>
                <p>GPT: не подключён.</p>
                <p>Claude: не подключён.</p>
                <p>Для реального подключения понадобятся серверные интеграции и соответствующие API-ключи.</p>
                <span className="tag">Ожидает подключения</span>
              </section>

              <section className="panel">
                <h3>Хранение данных</h3>
                <p>История хранится локально в браузере или Telegram WebView.</p>
                <p>История не синхронизируется между устройствами.</p>
              </section>

              <section className="panel">
                <h3>О проекте</h3>
                <p>
                  ORVANTA MAX предназначена для обучения и изучения
                  исторических рыночных данных. Показатели описывают
                  прошлые наблюдения и не гарантируют будущие результаты.
                </p>
              </section>
            </>
          )}
        </main>
      </div>

      <footer className="footer">
        ORVANTA MAX · Advanced Historical Data Analytics
      </footer>
    </div>
  );
}




 



