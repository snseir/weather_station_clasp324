/*
  Complete History page: plots the station's flash-memory log, a static CSV saved in
  assets/data/flash_log.csv (exactly as printed by the "r" command in the Serial Monitor:
  record,epoch_utc,temp_F,pressure_hPa,humidity_pct,wind_avg_mph,gust_max_mph).
  One record per hour; epoch_utc is the end of the hour the record covers.

  Four stacked panels share one time axis:
    1. Wind (hourly mean of 2-min avg) and peak gust (5-s), mph
    2. Temperature and dew point, F
    3. Relative humidity, %
    4. Station pressure, inHg
*/

const FLASH_CSV = "assets/data/flash_log.csv";

const COLOR_1 = "#257de0";   // blue   - first series in every panel
const COLOR_2 = "#f47230";   // orange - second series (gust, dew point)

const GAP_MS = 2 * 60 * 60 * 1000;           // break the line if records stop for > 2 h
const MIN_EPOCH = Date.UTC(2020, 0, 1) / 1000; // epoch 0/1 = clock not set or blank flash slot

let readings = [];   // cleaned hourly records, oldest first

// Parse the flash CSV by column name; ignores blank lines and "-- end of log" lines
function parseFlashCsv(text) {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("--"));
  const headerIdx = lines.findIndex((l) => l.startsWith("record,"));
  if (headerIdx < 0) throw new Error("Flash log has no header row");
  const cols = lines[headerIdx].split(",");
  return lines.slice(headerIdx + 1)
    .filter((l) => !l.startsWith("record,"))          // repeated headers from several dumps
    .map((l) => {
      const cells = l.split(",");
      const row = {};
      cols.forEach((c, i) => { row[c] = num(cells[i]); });
      return row;
    });
}

// Keep only records with a real timestamp and physically possible values
function isValid(r) {
  return r.epoch_utc !== null && r.epoch_utc > MIN_EPOCH &&
    r.temp_F       > -60 && r.temp_F       < 130  &&
    r.pressure_hPa > 850 && r.pressure_hPa < 1100 &&
    r.humidity_pct >= 0  && r.humidity_pct <= 100 &&
    r.wind_avg_mph >= 0  && r.wind_avg_mph < 150  &&
    r.gust_max_mph >= 0  && r.gust_max_mph < 200;
}

// One flash record in display units, plotted at the middle of the hour it covers
function toReading(r) {
  const tF = r.temp_F, rh = r.humidity_pct;
  return {
    t: new Date((r.epoch_utc - 30 * 60) * 1000),
    tempF: tF,
    rh: rh,
    dewF: rh > 0 ? toF(dewPointC(toC(tF), rh)) : null,
    inHg: hPaToInHg(r.pressure_hPa),
    wind: r.wind_avg_mph,
    gust: r.gust_max_mph,
  };
}

// Insert an empty point wherever there is a gap, so Plotly breaks the line there
function withGaps(rows, gapMs) {
  const out = [];
  for (let i = 0; i < rows.length; i++) {
    if (i > 0 && rows[i].t - rows[i - 1].t > gapMs) {
      out.push({ t: new Date(rows[i - 1].t.getTime() + 1000) });   // all values undefined -> gap
    }
    out.push(rows[i]);
  }
  return out;
}

function series(rows, key) {
  return rows.map((r) => (r[key] === null || r[key] === undefined ? null : r[key]));
}

function draw() {
  const rows = withGaps(readings, GAP_MS);
  const x = rows.map((r) => r.t);

  const line = (name, key, color, yaxis, unit, digits, dash) => ({
    type: "scatter",
    mode: "lines+markers",
    name,
    x,
    y: series(rows, key),
    yaxis,
    connectgaps: false,
    line: { color, width: 2, dash: dash || "solid" },
    marker: { color, size: 4 },
    hovertemplate: `%{y:.${digits}f} ${unit}<extra>${name}</extra>`,
  });

  const traces = [
    line("Wind (2-min avg)",  "wind",  COLOR_1, "y",  "mph",  1),
    line("Peak gust (5-s)",   "gust",  COLOR_2, "y",  "mph",  1, "dot"),
    line("Temperature",       "tempF", COLOR_1, "y2", "°F",   1),
    line("Dew point",         "dewF",  COLOR_2, "y2", "°F",   1, "dot"),
    line("Relative humidity", "rh",    COLOR_1, "y3", "%",    0),
    line("Pressure",          "inHg",  COLOR_1, "y4", "inHg", 2),
  ];

  const axisStyle = {
    gridcolor: "#e6e9ef",
    zeroline: false,
    linecolor: "#c9ced8",
    tickfont: { size: 11, color: "#4a4f59" },
    titlefont: { size: 12, color: "#1f2430" },
  };

  const layout = {
    grid: { rows: 4, columns: 1, pattern: "coupled", roworder: "top to bottom", ygap: 0.12 },
    height: 960,
    margin: { l: 70, r: 20, t: 70, b: 40 },
    paper_bgcolor: "rgba(0,0,0,0)",
    plot_bgcolor: "#ffffff",
    font: { family: "inherit", color: "#1f2430" },
    hovermode: "x unified",
    hoverlabel: { bgcolor: "#ffffff", bordercolor: "#c9ced8", font: { color: "#1f2430" } },
    legend: { orientation: "h", x: 0, y: 1.06, xanchor: "left", font: { size: 12 } },
    xaxis: {
      ...axisStyle,
      type: "date",
      rangeselector: {
        x: 0, y: 1.1, xanchor: "left",
        bgcolor: "#f3f5f9", activecolor: "#ffcb05",
        buttons: [
          { count: 1, label: "Last day",    step: "day", stepmode: "backward" },
          { count: 3, label: "Last 3 days", step: "day", stepmode: "backward" },
          { count: 7, label: "Last week",   step: "day", stepmode: "backward" },
          { step: "all", label: "All" },
        ],
      },
    },
    yaxis:  { ...axisStyle, title: { text: "Wind (mph)" }, rangemode: "tozero" },
    yaxis2: { ...axisStyle, title: { text: "Temp (°F)" } },
    yaxis3: { ...axisStyle, title: { text: "RH (%)" }, range: [0, 100] },
    yaxis4: { ...axisStyle, title: { text: "Pressure (inHg)" }, tickformat: ".2f" },
  };

  Plotly.react("history-plot", traces, layout, {
    responsive: true,
    displaylogo: false,
    modeBarButtonsToRemove: ["lasso2d", "select2d"],
    toImageButtonOptions: { filename: "weather_station_flash_history", scale: 2 },
  });
}

async function loadHistory() {
  const status = $("history-status");
  try {
    const res = await fetch(FLASH_CSV, { cache: "no-cache" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const records = parseFlashCsv(await res.text());

    // Drop bad records, sort by time, and drop duplicate timestamps (overlapping dumps)
    const seen = new Set();
    readings = records
      .filter(isValid)
      .sort((a, b) => a.epoch_utc - b.epoch_utc)
      .filter((r) => !seen.has(r.epoch_utc) && seen.add(r.epoch_utc))
      .map(toReading);

    if (readings.length === 0) {
      status.textContent = "The flash log has no valid records.";
      return;
    }
    const opts = { dateStyle: "medium", timeStyle: "short" };
    const first = readings[0].t.toLocaleString(undefined, opts);
    const last = readings[readings.length - 1].t.toLocaleString(undefined, opts);
    status.textContent =
      `${readings.length.toLocaleString()} hourly records from ${first} to ${last}.`;
    draw();
  } catch (err) {
    console.error(err);
    status.textContent = "Could not load the flash log. Try refreshing the page.";
  }
}

loadHistory();
