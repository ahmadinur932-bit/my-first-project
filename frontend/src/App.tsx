
import { useEffect, useMemo, useRef, useState } from "react";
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
};

type Analysis = {
  id: string;
  filename: string;
  date: string;
  rowsAnalyzed: number;
  rows: Row[];
  report: string;
  volatility: number;
  quality: number;
};

type Tab = "dashboard" | "analytics" | "history" | "settings";

function readHistory(): Analysis[] {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
  } catch {
    return [];
  }
}

function average(values: number[]) {
  return values.length
    ? values.reduce((a, b) => a + b, 0) / values.length
    : 0;
}

function calculateVolatility(rows: Row[]) {
  const changes: number[] = [];

  for (let i = 1; i < rows.length; i++) {
    if (rows[i - 1].close !== 0) {
      changes.push(
        ((rows[i].close - rows[i - 1].close) /
          rows[i - 1].close) *
          100
      );
    }
  }

  if (!changes.length) return 0;

  const mean = average(changes);
  const variance = average(
    changes.map((value) => (value - mean) ** 2)
  );

  return Math.sqrt(variance);
}

function createReport(rows: Row[], count: number, filename: string) {
  const last = rows[rows.length - 1];
  const first = rows[0];

  const rsi = last.rsi14;
  const emaValues = [last.ema9, last.ema21, last.ema50]
    .filter((v): v is number => v !== null);

  const emaOrder =
    emaValues.length === 3
      ? emaValues[0] > emaValues[1] &&
        emaValues[1] > emaValues[2]
        ? "EMA расположены в порядке убывания периода сверху вниз."
        : emaValues[0] < emaValues[1] &&
          emaValues[1] < emaValues[2]
          ? "EMA расположены в обратном порядке."
          : "EMA пересекаются или расположены смешанно."
      : "Недостаточно значений EMA.";

  const rsiText =
    rsi === null
      ? "RSI не рассчитан."
      : rsi >= 70
        ? "RSI находится выше уровня 70."
        : rsi <= 30
          ? "RSI находится ниже уровня 30."
          : "RSI находится между уровнями 30 и 70.";

  const macdText =
    last.macd === null || last.macd_signal === null
      ? "MACD не рассчитан."
      : last.macd > last.macd_signal
        ? "MACD выше своей сигнальной линии."
        : last.macd < last.macd_signal
          ? "MACD ниже своей сигнальной линии."
          : "MACD совпадает с сигнальной линией.";

  const change =
    first.close !== 0
      ? ((last.close - first.close) / first.close) * 100
      : 0;

  return [
    "ORVANTA MAX — HISTORICAL DATA REPORT",
    "====================================",
    `Файл: ${filename}`,
    `Дата анализа: ${new Date().toLocaleString("ru-RU")}`,
    `Обработано строк: ${count}`,
    "",
    "ОБЩИЕ ДАННЫЕ",
    `Начальное закрытие: ${first.close}`,
    `Последнее закрытие: ${last.close}`,
    `Изменение за период: ${change.toFixed(4)}%`,
    "",
    "ТЕХНИЧЕСКИЕ ПОКАЗАТЕЛИ",
    `EMA 9: ${last.ema9?.toFixed(5) ?? "—"}`,
    `EMA 21: ${last.ema21?.toFixed(5) ?? "—"}`,
    `EMA 50: ${last.ema50?.toFixed(5) ?? "—"}`,
    `RSI 14: ${last.rsi14?.toFixed(3) ?? "—"}`,
    `MACD: ${last.macd?.toFixed(6) ?? "—"}`,
    `MACD Signal: ${last.macd_signal?.toFixed(6) ?? "—"}`,
    "",
    "НАБЛЮДЕНИЯ",
    emaOrder,
    rsiText,
    macdText,
    "",
    "ВАЖНО",
    "Отчёт описывает только загруженные исторические данные.",
    "Индикаторы не гарантируют будущего поведения рынка.",
    "Материал предназначен для обучения и исследования."
  ].join("\n");
}

function Chart({
  title,
  values,
  color,
  thresholds
}: {
  title: string;
  values: (number | null)[];
  color: string;
  thresholds?: number[];
}) {
  const clean = values.filter(
    (v): v is number => v !== null && Number.isFinite(v)
  );

  if (clean.length < 2) {
    return (
      <div className="chart-card">
        <h3>{title}</h3>
        <div className="empty-chart">Недостаточно данных для графика</div>
      </div>
    );
  }

  const min = Math.min(...clean, ...(thresholds || []));
  const max = Math.max(...clean, ...(thresholds || []));
  const range = max - min || 1;

  const points = clean.map((value, index) => {
    const x = (index / (clean.length - 1)) * 100;
    const y = 90 - ((value - min) / range) * 80;
    return `${x},${y}`;
  }).join(" ");

  return (
    <div className="chart-card">
      <div className="chart-heading">
        <h3>{title}</h3>
        <span>{clean[clean.length - 1].toFixed(4)}</span>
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
            stroke="rgba(255,255,255,.3)"
            strokeDasharray="2 2"
            strokeWidth=".6"
          />
        ))}

        <polyline
          points={points}
          fill="none"
          stroke={color}
          strokeWidth="1.4"
          vectorEffect="non-scaling-stroke"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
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

export default function App() {
  const [tab, setTab] = useState<Tab>("dashboard");
  const [history, setHistory] = useState<Analysis[]>(readHistory);
  const [current, setCurrent] = useState<Analysis | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
    } catch {
      setMessage("Не удалось сохранить историю в памяти браузера.");
    }
  }, [history]);

  const rows = current?.rows ?? [];

  const last = rows.length ? rows[rows.length - 1] : null;

  const volatility = useMemo(
    () => calculateVolatility(rows),
    [rows]
  );

  const filteredHistory = history.filter((item) =>
    item.filename.toLowerCase().includes(search.toLowerCase())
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

      const resultRows: Row[] = data.indicators;

      if (!resultRows?.length) {
        throw new Error("Сервер не вернул данные.");
      }

      const quality = Math.min(
        100,
        Math.round((resultRows.length / 100) * 100)
      );

      const report = createReport(
        resultRows,
        data.rows_analyzed,
        file.name
      );

      const item: Analysis = {
        id: `${Date.now()}-${Math.random()}`,
        filename: file.name,
        date: new Date().toLocaleString("ru-RU"),
        rowsAnalyzed: data.rows_analyzed,
        rows: resultRows,
        report,
        volatility: calculateVolatility(resultRows),
        quality
      };

      setCurrent(item);
      setHistory((previous) => [item, ...previous].slice(0, 30));
      setTab("dashboard");
      setMessage("Анализ завершён.");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Неизвестная ошибка."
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

    if (current?.id === id) {
      setCurrent(null);
    }
  }

  function clearHistory() {
    if (!window.confirm("Удалить всю историю анализов?")) return;

    setHistory([]);
    setCurrent(null);
  }

  const telegram = window.Telegram?.WebApp;

  return (
    <div className="app">
      <style>{`
        * { box-sizing: border-box; }
        body {
          margin: 0;
          background: #080b12;
          color: #f3f5fa;
          font-family: Inter, Arial, sans-serif;
        }
        button, input { font: inherit; }
        button { cursor: pointer; }
        .app { min-height: 100vh; padding-bottom: 40px; }
        .topbar {
          height: 76px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 0 5%;
          border-bottom: 1px solid #202635;
          background: #0c1019;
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
          max-width: 1250px; margin: auto; padding: 30px 22px;
          display: grid; grid-template-columns: 205px minmax(0,1fr);
          gap: 25px;
        }
        .sidebar { display: flex; flex-direction: column; gap: 8px; }
        .nav {
          border: 0; background: transparent; color: #8d98ad;
          text-align: left; padding: 13px 15px; border-radius: 10px;
        }
        .nav.active, .nav:hover {
          color: white; background: #171e2d;
        }
        .main { min-width: 0; }
        .page-title {
          display: flex; justify-content: space-between;
          align-items: center; margin-bottom: 24px; gap: 15px;
        }
        h1 { font-size: 25px; margin: 0; }
        .muted { color: #8490a6; font-size: 13px; margin-top: 7px; }
        .upload {
          padding: 20px; background: #101622;
          border: 1px solid #242e40; border-radius: 15px;
          margin-bottom: 20px;
        }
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
          gap: 12px; margin-bottom: 20px;
        }
        .metric, .panel, .chart-card {
          background: #101622; border: 1px solid #222d3e;
          border-radius: 13px; padding: 17px;
        }
        .metric span { display: block; color: #8d99ae; font-size: 12px; }
        .metric strong { display: block; font-size: 22px; margin-top: 12px; }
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
        .empty-chart { color: #7f8ba1; padding: 40px 0; font-size: 13px; }
        .panel { margin-bottom: 15px; }
        .panel p { color: #a0abc0; font-size: 13px; line-height: 1.7; }
        .report {
          white-space: pre-wrap; color: #b6c0d2;
          font-size: 12px; line-height: 1.7;
          background: #0b1019; border-radius: 10px; padding: 15px;
          overflow-wrap: anywhere;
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
        .empty {
          text-align: center; padding: 50px 15px;
          color: #8490a6; font-size: 13px;
        }
        .footer {
          text-align: center; color: #58657a;
          font-size: 11px; padding: 15px;
        }
        @media(max-width:750px) {
          .layout { display: block; padding: 20px 13px; }
          .sidebar {
            flex-direction: row; overflow-x: auto;
            margin-bottom: 22px; padding-bottom: 7px;
          }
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
            <small>MAX · ANALYTICS PLATFORM</small>
          </div>
        </div>
        <div className="status">● ANALYTICS ONLINE</div>
      </header>

      <div className="layout">
        <aside className="sidebar">
          {([
            ["dashboard", "▦  Обзор"],
            ["analytics", "◈  Аналитика"],
            ["history", "◷  История"],
            ["settings", "⚙  Настройки"]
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
                    Исторические данные и технические показатели
                  </div>
                </div>
                <span className="tag">ORVANTA MAX</span>
              </div>

              <section className="upload">
                <strong>Загрузка исторических данных</strong>
                <p className="muted">
                  Выбери CSV-файл со столбцами open, high, low, close.
                  Минимум 50 корректных строк.
                </p>

                <div className="upload-row">
                  <input
                    ref={inputRef}
                    type="file"
                    accept=".csv,text/csv"
                    hidden
                    onChange={(event) =>
                      setFile(event.target.files?.[0] || null)
                    }
                  />

                  <button
                    className="file-button"
                    onClick={() => inputRef.current?.click()}
                  >
                    Выбрать CSV
                  </button>

                  <span className="filename">
                    {file ? file.name : "Файл не выбран"}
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

              {current && last ? (
                <>
                  <div className="metrics">
                    <Metric
                      title="Последнее закрытие"
                      value={last.close.toFixed(5)}
                      subtitle="Close"
                    />
                    <Metric
                      title="RSI 14"
                      value={last.rsi14?.toFixed(2) ?? "—"}
                      subtitle="Индекс относительной силы"
                    />
                    <Metric
                      title="MACD"
                      value={last.macd?.toFixed(5) ?? "—"}
                      subtitle="Индикатор MACD"
                    />
                    <Metric
                      title="Волатильность"
                      value={`${volatility.toFixed(4)}%`}
                      subtitle="Стандартное отклонение изменений"
                    />
                  </div>

                  <div className="charts">
                    <Chart
                      title="Цена закрытия"
                      values={rows.map((r) => r.close)}
                      color="#8295ff"
                    />
                    <Chart
                      title="RSI 14"
                      values={rows.map((r) => r.rsi14)}
                      color="#c18aff"
                      thresholds={[30, 70]}
                    />
                    <Chart
                      title="EMA 9 / EMA 21"
                      values={rows.map((r) => r.ema9)}
                      color="#65d6bd"
                    />
                    <Chart
                      title="MACD"
                      values={rows.map((r) => r.macd)}
                      color="#f2bd75"
                    />
                  </div>

                  <section className="panel" style={{ marginTop: 15 }}>
                    <h3>Последний анализ</h3>
                    <p>
                      Файл: {current.filename}<br />
                      Обработано строк: {current.rowsAnalyzed}<br />
                      Дата: {current.date}
                    </p>
                    <button
                      className="secondary"
                      onClick={() => downloadReport(current)}
                    >
                      Скачать отчёт
                    </button>
                  </section>
                </>
              ) : (
                <section className="panel empty">
                  <div style={{ fontSize: 30, marginBottom: 12 }}>◈</div>
                  <strong>Анализ пока не загружен</strong>
                  <p>Выбери исторический CSV-файл, чтобы начать.</p>
                </section>
              )}
            </>
          )}

          {tab === "analytics" && (
            <>
              <div className="page-title">
                <div>
                  <h1>Аналитика</h1>
                  <div className="muted">
                    Подробное описание последнего набора данных
                  </div>
                </div>
              </div>

              {current && last ? (
                <>
                  <div className="metrics">
                    <Metric title="EMA 9" value={last.ema9?.toFixed(5) ?? "—"} />
                    <Metric title="EMA 21" value={last.ema21?.toFixed(5) ?? "—"} />
                    <Metric title="EMA 50" value={last.ema50?.toFixed(5) ?? "—"} />
                    <Metric title="RSI 14" value={last.rsi14?.toFixed(3) ?? "—"} />
                  </div>

                  <section className="panel">
                    <h3>Описание индикаторов</h3>
                    <p>
                      <b>EMA:</b> экспоненциальные скользящие средние.
                      Они придают больший вес более свежим наблюдениям.
                    </p>
                    <p>
                      <b>RSI:</b> осциллятор, который измеряет динамику
                      недавних изменений цены. Уровни 30 и 70 —
                      распространённые ориентиры, а не гарантии разворота.
                    </p>
                    <p>
                      <b>MACD:</b> разница между двумя экспоненциальными
                      средними. Сигнальная линия помогает изучать
                      изменения взаимного расположения этих значений.
                    </p>
                  </section>

                  <section className="panel">
                    <h3>Статистика набора данных</h3>
                    <p>
                      Количество обработанных строк: {current.rowsAnalyzed}
                    </p>
                    <p>
                      Отображаемых строк: {current.rows.length}
                    </p>
                    <p>
                      Изменение от первой до последней цены:{" "}
                      {(
                        ((last.close - rows[0].close) / rows[0].close) *
                        100
                      ).toFixed(4)}%
                    </p>
                    <p>
                      Историческая волатильность: {volatility.toFixed(5)}%
                    </p>
                    <p>
                      Оценка полноты отображаемой выборки: {current.quality}%
                    </p>
                  </section>

                  <section className="panel">
                    <h3>Отчёт ORVANTA</h3>
                    <pre className="report">{current.report}</pre>
                    <button
                      className="primary"
                      onClick={() => downloadReport(current)}
                    >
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
                  <div className="muted">
                    Сохранённые результаты на этом устройстве
                  </div>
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
                  onChange={(event) => setSearch(event.target.value)}
                />

                {filteredHistory.length ? (
                  filteredHistory.map((item) => (
                    <div className="history-item" key={item.id}>
                      <div>
                        <strong>{item.filename}</strong>
                        <small>
                          {item.date} · {item.rowsAnalyzed} строк
                        </small>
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
                        <button
                          className="secondary"
                          onClick={() => downloadReport(item)}
                        >
                          Отчёт
                        </button>
                        <button
                          className="danger"
                          onClick={() => deleteAnalysis(item.id)}
                        >
                          Удалить
                        </button>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="empty">
                    История пока пуста или ничего не найдено.
                  </div>
                )}
              </section>
            </>
          )}

          {tab === "settings" && (
            <>
              <div className="page-title">
                <div>
                  <h1>Настройки</h1>
                  <div className="muted">
                    Информация о платформе и её модулях
                  </div>
                </div>
              </div>

              <section className="panel">
                <h3>Платформа</h3>
                <p>Название: ORVANTA MAX</p>
                <p>Версия интерфейса: 1.0</p>
                <p>Backend: {API_URL}</p>
                <span className="tag">Backend API</span>
                <span className="tag">CSV Analyzer</span>
                <span className="tag">Local History</span>
              </section>

              <section className="panel">
                <h3>AI-модули</h3>
                <p>
                  GPT: пока не подключён. Для подключения потребуется
                  отдельная серверная интеграция.
                </p>
                <p>
                  Claude: пока не подключён. Для подключения потребуется
                  отдельная серверная интеграция.
                </p>
                <p>
                  Сравнение независимых AI-отчётов будет доступно после
                  реального подключения обеих моделей.
                </p>
                <span className="tag">Ожидает подключения</span>
              </section>

              <section className="panel">
                <h3>Хранение данных</h3>
                <p>
                  История анализов хранится в локальном хранилище браузера
                  или Telegram WebView. Очистка данных приложения может
                  удалить сохранённую историю.
                </p>
                <p>
                  Сервер обрабатывает загруженный CSV и возвращает
                  рассчитанные индикаторы.
                </p>
              </section>

              <section className="panel">
                <h3>О проекте</h3>
                <p>
                  ORVANTA — образовательная платформа для изучения
                  исторических рыночных данных, индикаторов и статистики.
                  Результаты не являются прогнозом или рекомендацией
                  совершать финансовые операции.
                </p>
              </section>
            </>
          )}
        </main>
      </div>

      <footer className="footer">
        ORVANTA MAX · Educational Historical Data Analytics
      </footer>
    </div>
  );
}



 



