const API_HOST = window.location.port === "8080" ? "" : "http://localhost:8080";
const API_BASE_URL = `${API_HOST}/api/benchmarks`;
const TRACE_API_URL = `${API_HOST}/api/traces`;
const CAPACITY_API_URL = `${API_HOST}/api/capacity-analysis`;

const SVG_NS = "http://www.w3.org/2000/svg";

const PATTERN_DESCRIPTIONS = {
    FLASH_SALE: "Flash Sale: A small number of popular products receive repeated requests.",
    NORMAL_SHOPPING: "Normal Shopping: Product requests are distributed across the catalog with moderate popularity differences.",
    SEASONAL_DEMAND: "Seasonal Demand: Certain categories or products become popular during a simulated period.",
    NEW_PRODUCT_LAUNCH: "New Product Launch: Newly introduced products receive a sudden increase in requests.",
    SEQUENTIAL_BROWSING: "Sequential Browsing: Users browse products in a sequential or category-based manner.",
    ZIPFIAN_DISTRIBUTION: "Zipfian Distribution: A small group of products receives a disproportionately large number of requests.",
    RANDOM_ACCESS: "Random Access: Products are selected randomly from the catalog."
};

const form = document.getElementById("benchmark-form");
const patternSelect = document.getElementById("pattern");
const patternDescription = document.getElementById("pattern-description");
const capacityInput = document.getElementById("capacity");
const catalogSizeInput = document.getElementById("catalogSize");
const requestCountInput = document.getElementById("requestCount");
const runButton = document.getElementById("run-btn");
const refreshHistoryButton = document.getElementById("refresh-history-btn");
const statusMessage = document.getElementById("status-message");
const historyStatusMessage = document.getElementById("history-status");
const resultsBody = document.getElementById("results-body");
const historyBody = document.getElementById("history-body");
const historyRunsBody = document.getElementById("history-runs-body");
const historyRunsWrapper = document.getElementById("history-runs-wrapper");
const historyPoliciesWrapper = document.getElementById("history-policies-wrapper");
const recommendedBadge = document.getElementById("recommended-badge");
const previewMeta = document.getElementById("preview-meta");
const sequencePreview = document.getElementById("sequence-preview");
const chartContainer = document.getElementById("chart-container");
const chartLegend = document.getElementById("chart-legend");
const metricTabs = document.querySelectorAll(".metric-tab[data-metric]");
const historyViewButtons = document.querySelectorAll("[data-history-view]");

const modeButtons = document.querySelectorAll("[data-mode]");
const generatedOnlyElements = document.querySelectorAll("[data-generated-only]");
const csvOnlyElements = document.querySelectorAll("[data-csv-only]");
const csvFileInput = document.getElementById("csv-file-input");
const downloadSampleLink = document.getElementById("download-sample-link");
const csvMeta = document.getElementById("csv-meta");
const csvValidationMessage = document.getElementById("csv-validation-message");
const csvSequencePreview = document.getElementById("csv-sequence-preview");

// Minimal Workload Analysis DOM elements
const classificationBadge = document.getElementById("classification-badge");
const classificationReason = document.getElementById("classification-reason");
const statTotalRequests = document.getElementById("stat-total-requests");
const statUniqueProducts = document.getElementById("stat-unique-products");
const statRepeatRate = document.getElementById("stat-repeat-rate");
const statConcentration = document.getElementById("stat-concentration");
const popularityChartContainer = document.getElementById("popularity-chart-container");
const productFilterInput = document.getElementById("product-filter-input");
const topProductsBody = document.getElementById("top-products-body");

// Minimal Recommendation DOM elements
const recHeadline = document.getElementById("rec-headline");
const recComparisonsList = document.getElementById("rec-comparisons-list");
const recAdvantagesList = document.getElementById("rec-advantages-list");
const recDisadvantagesList = document.getElementById("rec-disadvantages-list");
const recLatencyNote = document.getElementById("rec-latency-note");

// Capacity Analysis DOM elements
const capacitySourceBadge = document.getElementById("capacity-source-badge");
const capacitiesInput = document.getElementById("capacities-input");
const runCapacityButton = document.getElementById("run-capacity-btn");
const capacityStatus = document.getElementById("capacity-status");
const capacityHitRateChart = document.getElementById("capacity-hitrate-chart");
const capacityHitRateLegend = document.getElementById("capacity-hitrate-legend");
const capacityEvictionsChart = document.getElementById("capacity-evictions-chart");
const capacityEvictionsLegend = document.getElementById("capacity-evictions-legend");
const capacityInsightsList = document.getElementById("capacity-insights-list");
const capacityResultsBody = document.getElementById("capacity-results-body");
const refreshCapacityHistoryBtn = document.getElementById("refresh-capacity-history-btn");
const capacityHistoryBody = document.getElementById("capacity-history-body");

let inputMode = "generated";
let uploadedTrace = null;
let latestResults = [];
let latestRecommendedPolicy = "--";
let latestTiedPolicies = [];
let latestAnalysis = null;
let activeMetric = "hitRate";
let activeHistoryView = "runs";

if (downloadSampleLink) {
    downloadSampleLink.href = `${TRACE_API_URL}/sample`;
}

modeButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
        setInputMode(btn.dataset.mode);
    });
});

patternSelect.addEventListener("change", updatePatternDescription);

csvFileInput.addEventListener("change", async () => {
    const file = csvFileInput.files && csvFileInput.files[0];
    uploadedTrace = null;
    updateRunButtonState();

    if (!file) {
        csvMeta.textContent = "Select a .csv file (max 2 MB, 100,000 rows).";
        setStatus(csvValidationMessage, "No CSV trace uploaded yet.", false);
        csvSequencePreview.innerHTML = "";
        return;
    }

    await uploadAndValidateCsv(file);
});

form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (inputMode === "csv") {
        await runCsvTraceBenchmark();
    } else {
        await runGeneratedBenchmark();
    }
});

metricTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
        activeMetric = tab.dataset.metric;
        metricTabs.forEach((btn) => btn.classList.toggle("active", btn === tab));
        renderChart(latestResults, latestRecommendedPolicy, activeMetric, latestTiedPolicies);
    });
});

historyViewButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
        activeHistoryView = btn.dataset.historyView;
        historyViewButtons.forEach((b) => b.classList.toggle("active", b === btn));
        historyRunsWrapper.classList.toggle("hidden", activeHistoryView !== "runs");
        historyPoliciesWrapper.classList.toggle("hidden", activeHistoryView !== "policies");
    });
});

productFilterInput.addEventListener("input", () => {
    if (latestAnalysis) {
        renderProductFrequencyTable(latestAnalysis, productFilterInput.value);
    }
});

refreshHistoryButton.addEventListener("click", loadHistory);
runCapacityButton.addEventListener("click", runCapacityAnalysis);
refreshCapacityHistoryBtn.addEventListener("click", loadCapacityHistory);

document.addEventListener("DOMContentLoaded", () => {
    setInputMode("generated");
    updatePatternDescription();
    loadPatterns();
    loadHistory();
    loadCapacityHistory();
});

function setInputMode(mode) {
    inputMode = mode === "csv" ? "csv" : "generated";
    modeButtons.forEach((btn) => btn.classList.toggle("active", btn.dataset.mode === inputMode));

    const isCsv = inputMode === "csv";
    generatedOnlyElements.forEach((el) => el.classList.toggle("hidden", isCsv));
    csvOnlyElements.forEach((el) => el.classList.toggle("hidden", !isCsv));

    catalogSizeInput.required = !isCsv;
    requestCountInput.required = !isCsv;

    updateRunButtonState();
}

function updateRunButtonState() {
    const csvMissing = inputMode === "csv" && uploadedTrace === null;
    runButton.disabled = csvMissing;
    runCapacityButton.disabled = csvMissing;
    if (inputMode === "csv") {
        capacitySourceBadge.textContent = uploadedTrace
            ? `Source: CSV (${uploadedTrace.filename})`
            : "Source: Upload CSV Required";
    } else {
        capacitySourceBadge.textContent = `Source: ${patternSelect.value}`;
    }
}

async function uploadAndValidateCsv(file) {
    setStatus(csvValidationMessage, `Uploading and validating "${file.name}"...`, false);
    csvMeta.textContent = `File: ${file.name} (${formatBytes(file.size)})`;
    csvSequencePreview.innerHTML = "";

    const formData = new FormData();
    formData.append("file", file);

    try {
        const response = await fetch(`${TRACE_API_URL}/upload`, {
            method: "POST",
            body: formData
        });
        const data = await response.json();
        if (!response.ok) {
            throw new Error(data.error || `Upload failed with HTTP ${response.status}`);
        }

        uploadedTrace = data;
        csvMeta.textContent =
            `File: ${data.filename} | Valid Requests: ${Number(data.totalRequests).toLocaleString()} | Distinct Products: ${data.distinctProductCount}`;
        setStatus(
            csvValidationMessage,
            `Validated "${data.filename}" (${Number(data.totalRequests).toLocaleString()} requests). Ready to run.`,
            false
        );
        renderPreviewChips(csvSequencePreview, data.preview || [], data.totalRequests, "uploaded trace");

        if (data.workloadAnalysis) {
            latestAnalysis = data.workloadAnalysis;
            renderWorkloadAnalysis(latestAnalysis);
        }
    } catch (error) {
        uploadedTrace = null;
        setStatus(csvValidationMessage, `Validation error: ${error.message}`, true);
    } finally {
        updateRunButtonState();
    }
}

async function runGeneratedBenchmark() {
    const payload = {
        pattern: patternSelect.value,
        capacity: Number(capacityInput.value),
        catalogSize: Number(catalogSizeInput.value),
        requestCount: Number(requestCountInput.value)
    };

    runButton.disabled = true;
    setStatus(statusMessage, "Running benchmark...", false);

    try {
        const response = await fetch(`${API_BASE_URL}/run`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });
        const data = await response.json();
        if (!response.ok) {
            throw new Error(data.error || `Server returned HTTP ${response.status}`);
        }

        await handleBenchmarkSuccess(data);
        setStatus(statusMessage, `Benchmark saved (Run ID: ${data.runId}).`, false);
    } catch (error) {
        setStatus(statusMessage, `Benchmark failed (${error.message}).`, true);
    } finally {
        updateRunButtonState();
    }
}

async function runCsvTraceBenchmark() {
    if (!uploadedTrace || !uploadedTrace.traceId) {
        setStatus(statusMessage, "Please upload and validate a CSV file first.", true);
        return;
    }

    const payload = {
        traceId: uploadedTrace.traceId,
        capacity: Number(capacityInput.value)
    };

    runButton.disabled = true;
    setStatus(statusMessage, `Running benchmark on "${uploadedTrace.filename}"...`, false);

    try {
        const response = await fetch(`${API_BASE_URL}/run-trace`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });
        const data = await response.json();
        if (!response.ok) {
            throw new Error(data.error || `Server returned HTTP ${response.status}`);
        }

        await handleBenchmarkSuccess(data);
        setStatus(statusMessage, `CSV benchmark saved (Run ID: ${data.runId}).`, false);
    } catch (error) {
        setStatus(statusMessage, `Trace benchmark failed (${error.message}).`, true);
    } finally {
        updateRunButtonState();
    }
}

async function handleBenchmarkSuccess(data) {
    latestResults = data.results || [];
    latestRecommendedPolicy = data.recommendedPolicy || "--";
    latestTiedPolicies = (data.recommendation && Array.isArray(data.recommendation.tiedPolicies))
        ? data.recommendation.tiedPolicies
        : [latestRecommendedPolicy];
    if (data.workloadAnalysis) {
        latestAnalysis = data.workloadAnalysis;
        renderWorkloadAnalysis(latestAnalysis);
    }
    if (data.recommendation) {
        renderRecommendation(data.recommendation);
    }
    renderSequencePreview(data);
    renderResults(latestResults, latestRecommendedPolicy, latestTiedPolicies);
    renderChart(latestResults, latestRecommendedPolicy, activeMetric, latestTiedPolicies);
    await loadHistory();
}

function renderWorkloadAnalysis(analysis) {
    if (!analysis) {
        return;
    }

    classificationBadge.textContent = `Classification: ${analysis.classificationDisplayName || "--"}`;
    classificationReason.textContent = analysis.classificationReason || "";

    statTotalRequests.textContent = Number(analysis.totalRequests).toLocaleString();
    statUniqueProducts.textContent = Number(analysis.uniqueProducts).toLocaleString();
    statRepeatRate.textContent = `${Number(analysis.repeatedRequestPercent).toFixed(1)}%`;
    statConcentration.textContent = `${Number(analysis.top10PercentConcentration).toFixed(1)}%`;

    renderPopularityChart(analysis.topProducts || []);
    renderProductFrequencyTable(analysis, productFilterInput.value);
}

function renderPopularityChart(topProducts) {
    popularityChartContainer.innerHTML = "";
    if (!Array.isArray(topProducts) || topProducts.length === 0) {
        popularityChartContainer.innerHTML = '<p class="empty-state">No product popularity data.</p>';
        return;
    }

    const width = 720;
    const height = 225;
    const margin = { top: 24, right: 24, bottom: 40, left: 56 };
    const plotWidth = width - margin.left - margin.right;
    const plotHeight = height - margin.top - margin.bottom;

    const svg = createSvgElement("svg", {
        viewBox: `0 0 ${width} ${height}`,
        class: "comparison-svg",
        role: "img",
        "aria-label": "Top requested products bar chart"
    });

    const maxCount = Math.max(1, ...topProducts.map((p) => Number(p.requestCount)));
    const yMax = niceMax(maxCount);

    for (let i = 0; i <= 4; i++) {
        const ratio = i / 4;
        const y = margin.top + plotHeight - ratio * plotHeight;
        svg.appendChild(createSvgElement("line", {
            x1: margin.left, y1: y, x2: width - margin.right, y2: y,
            stroke: i === 0 ? "#cbd5e1" : "#e2e8f0", "stroke-width": 1
        }));
        const tick = createSvgElement("text", {
            x: margin.left - 8, y: y + 4, "text-anchor": "end", "font-size": "11", fill: "#5c6b7f"
        });
        tick.textContent = formatCompactNumber(yMax * ratio);
        svg.appendChild(tick);
    }

    const slotWidth = plotWidth / topProducts.length;
    const barWidth = Math.min(42, Math.max(18, slotWidth * 0.6));

    topProducts.forEach((item, idx) => {
        const cx = margin.left + slotWidth * idx + slotWidth / 2;
        const barHeight = Math.max(2, (Number(item.requestCount) / yMax) * plotHeight);
        const y = margin.top + plotHeight - barHeight;

        const rect = createSvgElement("rect", {
            x: cx - barWidth / 2, y, width: barWidth, height: barHeight,
            rx: 5, fill: idx === 0 ? "#1d4ed8" : "#3b82f6"
        });
        const title = createSvgElement("title", {});
        title.textContent = `${item.productId}: ${item.requestCount} requests (${Number(item.sharePercent).toFixed(2)}%)`;
        rect.appendChild(title);
        svg.appendChild(rect);

        const countText = createSvgElement("text", {
            x: cx, y: y - 6, "text-anchor": "middle", "font-size": "11", "font-weight": "600", fill: "#1c2430"
        });
        countText.textContent = formatCompactNumber(item.requestCount);
        svg.appendChild(countText);

        const xText = createSvgElement("text", {
            x: cx, y: height - 14, "text-anchor": "middle", "font-size": "11", fill: "#475569"
        });
        xText.textContent = item.productId.length > 10 ? `${item.productId.slice(0, 9)}…` : item.productId;
        svg.appendChild(xText);
    });

    popularityChartContainer.appendChild(svg);
}

function renderProductFrequencyTable(analysis, filterQuery) {
    topProductsBody.innerHTML = "";
    const freqMap = analysis.productFrequencies || {};
    const total = Number(analysis.totalRequests || 1);
    const query = (filterQuery || "").trim().toLowerCase();

    const entries = query.length > 0
        ? Object.entries(freqMap)
            .filter(([id]) => id.toLowerCase().includes(query))
            .slice(0, 15)
            .map(([productId, requestCount]) => ({
                productId,
                requestCount,
                sharePercent: (requestCount * 100.0) / total
            }))
        : (analysis.topProducts || []);

    if (entries.length === 0) {
        topProductsBody.innerHTML = '<tr><td colspan="4" class="empty-state">No matching products found.</td></tr>';
        return;
    }

    entries.forEach((item, index) => {
        const row = document.createElement("tr");
        appendCell(row, `#${index + 1}`);
        appendCell(row, item.productId);
        appendCell(row, Number(item.requestCount).toLocaleString());
        appendCell(row, `${Number(item.sharePercent).toFixed(2)}%`);
        topProductsBody.appendChild(row);
    });
}

async function loadPatterns() {
    try {
        const response = await fetch(`${API_BASE_URL}/patterns`, { cache: "no-store" });
        if (!response.ok) {
            return;
        }
        const patterns = await response.json();
        if (!Array.isArray(patterns) || patterns.length === 0) {
            return;
        }

        const currentValue = patternSelect.value;
        patternSelect.innerHTML = "";
        for (const item of patterns) {
            const option = document.createElement("option");
            option.value = item.name;
            option.textContent = item.displayName;
            patternSelect.appendChild(option);
            PATTERN_DESCRIPTIONS[item.name] = `${item.displayName}: ${item.description}.`;
        }
        if (PATTERN_DESCRIPTIONS[currentValue]) {
            patternSelect.value = currentValue;
        }
        updatePatternDescription();
    } catch (error) {
        // Fallback silently to built-in options
    }
}

function updatePatternDescription() {
    const selected = patternSelect.value;
    patternDescription.textContent = PATTERN_DESCRIPTIONS[selected] || "";
    updateRunButtonState();
}

async function loadHistory() {
    refreshHistoryButton.disabled = true;
    refreshHistoryButton.textContent = "Refreshing...";
    setStatus(historyStatusMessage, "Fetching latest history from MySQL...", false);

    try {
        const response = await fetch(`${API_BASE_URL}/history?_=${Date.now()}`, {
            cache: "no-store"
        });
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }
        const records = await response.json();
        renderHistoryRuns(records);
        renderHistory(records);

        const count = Array.isArray(records) ? records.length : 0;
        const timeText = new Date().toLocaleTimeString();
        setStatus(historyStatusMessage, `Loaded ${count} saved row(s) at ${timeText}.`, false);
    } catch (error) {
        historyBody.innerHTML =
            '<tr><td colspan="7" class="empty-state">Start the Spring Boot server to view saved history.</td></tr>';
        historyRunsBody.innerHTML =
            '<tr><td colspan="6" class="empty-state">Start the Spring Boot server to view saved runs.</td></tr>';
        setStatus(historyStatusMessage, `Failed to load history (${error.message}).`, true);
    } finally {
        refreshHistoryButton.disabled = false;
        refreshHistoryButton.textContent = "Refresh";
    }
}

function renderHistoryRuns(records) {
    historyRunsBody.innerHTML = "";
    if (!Array.isArray(records) || records.length === 0) {
        historyRunsBody.innerHTML = '<tr><td colspan="6" class="empty-state">No benchmark runs recorded yet.</td></tr>';
        return;
    }

    const runsById = new Map();
    for (const record of records) {
        if (!runsById.has(record.runId)) {
            runsById.set(record.runId, record);
        }
    }

    for (const run of runsById.values()) {
        const row = document.createElement("tr");
        const sourceText = run.traceFilename ? `CSV: ${run.traceFilename}` : run.patternType;
        appendCell(row, sourceText);
        appendCell(row, run.workloadClassification || "--");
        appendCell(row, Number(run.requestCount).toLocaleString());
        appendCell(row, formatOptPercent(run.repeatRatePercent));
        appendCell(row, formatOptPercent(run.top10ConcentrationPercent));
        appendCell(row, run.recommendedPolicy);
        historyRunsBody.appendChild(row);
    }
}

function renderHistory(records) {
    historyBody.innerHTML = "";

    if (!Array.isArray(records) || records.length === 0) {
        historyBody.innerHTML = '<tr><td colspan="7" class="empty-state">No benchmark history recorded yet.</td></tr>';
        return;
    }

    for (const record of records) {
        const row = document.createElement("tr");
        const winners = String(record.recommendedPolicy || "").split("&").map((s) => s.trim());
        if (winners.includes(record.policyName)) {
            row.classList.add("winner-row");
        }

        const sourceText = record.traceFilename ? `CSV: ${record.traceFilename}` : record.patternType;
        appendCell(row, sourceText);
        appendCell(row, record.cacheCapacity);
        appendCell(row, record.requestCount);
        appendCell(row, record.policyName);
        appendCell(row, `${Number(record.hitRatePercent).toFixed(2)}%`);
        appendCell(row, record.evictions);
        appendCell(row, record.recommendedPolicy);

        historyBody.appendChild(row);
    }
}

function renderSequencePreview(data) {
    const preview = Array.isArray(data.sequencePreview) ? data.sequencePreview : [];
    const total = Number(data.requestCount || 0);
    const catalogSize = Number(data.catalogSize || 0);

    previewMeta.textContent = data.sourceType === "CSV_TRACE"
        ? `CSV: ${data.traceFilename} | Distinct Products: ${catalogSize} | Requests: ${total.toLocaleString()}`
        : `Pattern: ${data.pattern} | Catalog: ${catalogSize} SKUs | Requests: ${total.toLocaleString()}`;

    renderPreviewChips(sequencePreview, preview, total, "benchmark");
}

function renderPreviewChips(container, preview, totalRequests, contextLabel) {
    container.innerHTML = "";
    if (!Array.isArray(preview) || preview.length === 0) {
        const empty = document.createElement("span");
        empty.className = "empty-inline";
        empty.textContent = "No preview available.";
        container.appendChild(empty);
        return;
    }

    for (const sku of preview) {
        const chip = document.createElement("span");
        chip.className = "sku-chip";
        chip.textContent = sku;
        container.appendChild(chip);
    }

    if (totalRequests > preview.length) {
        const more = document.createElement("span");
        more.className = "sku-more";
        more.textContent = `+ ${(totalRequests - preview.length).toLocaleString()} more (${contextLabel})`;
        container.appendChild(more);
    }
}

function renderResults(results, recommendedPolicy, tiedPolicies) {
    const winners = Array.isArray(tiedPolicies) && tiedPolicies.length > 0
        ? tiedPolicies
        : [recommendedPolicy];
    const isTie = winners.length > 1;
    recommendedBadge.textContent = isTie ? `Tie: ${recommendedPolicy}` : `Winner: ${recommendedPolicy}`;
    recommendedBadge.classList.toggle("tie-badge", isTie);
    resultsBody.innerHTML = "";

    if (results.length === 0) {
        resultsBody.innerHTML = '<tr><td colspan="6" class="empty-state">No results returned.</td></tr>';
        return;
    }

    for (const item of results) {
        const row = document.createElement("tr");
        if (winners.includes(item.policyName)) {
            row.classList.add("winner-row");
        }

        appendCell(row, item.policyName);
        appendCell(row, item.hits);
        appendCell(row, item.misses);
        appendRateCell(row, Number(item.hitRatePercent));
        appendCell(row, item.evictions);
        appendCell(row, Number(item.executionTimeMillis).toFixed(3));

        resultsBody.appendChild(row);
    }
}

function renderRecommendation(rec) {
    if (!rec) {
        return;
    }
    recHeadline.textContent = rec.headline || "";
    renderStringList(recComparisonsList, rec.comparisonSummaries);
    renderStringList(recAdvantagesList, rec.advantages);

    const limitations = [
        ...(Array.isArray(rec.disadvantages) ? rec.disadvantages : []),
        ...(Array.isArray(rec.tradeOffs) ? rec.tradeOffs : [])
    ];
    renderStringList(recDisadvantagesList, limitations);
    recLatencyNote.textContent = rec.latencyAndMemoryNote || "";
}

function renderStringList(listEl, items) {
    listEl.innerHTML = "";
    if (!Array.isArray(items) || items.length === 0) {
        return;
    }
    for (const text of items) {
        const li = document.createElement("li");
        li.textContent = text;
        listEl.appendChild(li);
    }
}

function renderChart(results, recommendedPolicy, metric, tiedPolicies) {
    const winners = Array.isArray(tiedPolicies) && tiedPolicies.length > 0
        ? tiedPolicies
        : [recommendedPolicy];
    chartContainer.innerHTML = "";
    chartLegend.innerHTML = "";

    if (!Array.isArray(results) || results.length === 0) {
        chartContainer.innerHTML = '<p class="empty-state">Run a benchmark to view comparison chart.</p>';
        return;
    }

    const width = 720;
    const height = 240;
    const margin = { top: 26, right: 24, bottom: 40, left: 60 };
    const plotWidth = width - margin.left - margin.right;
    const plotHeight = height - margin.top - margin.bottom;

    const svg = createSvgElement("svg", {
        viewBox: `0 0 ${width} ${height}`,
        class: "comparison-svg",
        role: "img",
        "aria-label": "FIFO, LRU, and LFU comparison chart"
    });

    const config = getMetricConfig(results, metric);

    for (let i = 0; i <= 4; i++) {
        const ratio = i / 4;
        const y = margin.top + plotHeight - ratio * plotHeight;
        svg.appendChild(createSvgElement("line", {
            x1: margin.left, y1: y, x2: width - margin.right, y2: y,
            stroke: i === 0 ? "#cbd5e1" : "#e2e8f0", "stroke-width": 1
        }));
        const label = createSvgElement("text", {
            x: margin.left - 10, y: y + 4, "text-anchor": "end", "font-size": "11", fill: "#5c6b7f"
        });
        label.textContent = config.formatTick(config.maxVal * ratio);
        svg.appendChild(label);
    }

    const groupWidth = plotWidth / results.length;

    results.forEach((item, index) => {
        const groupCenterX = margin.left + groupWidth * index + groupWidth / 2;
        const isWinner = winners.includes(item.policyName);

        if (metric === "hitsMisses") {
            drawGroupedBars(svg, item, groupCenterX, margin.top, plotHeight, config.maxVal);
        } else {
            drawSingleBar(svg, item, groupCenterX, margin.top, plotHeight, config, isWinner);
        }

        const xLabel = createSvgElement("text", {
            x: groupCenterX, y: height - 15, "text-anchor": "middle", "font-size": "13",
            "font-weight": isWinner ? "700" : "600", fill: isWinner ? "#1e40af" : "#1c2430"
        });
        xLabel.textContent = isWinner ? `${item.policyName} ★` : item.policyName;
        svg.appendChild(xLabel);
    });

    chartContainer.appendChild(svg);
    renderLegend(config.legendItems);
}

const POLICY_COLORS = {
    FIFO: "#2563eb",
    LRU: "#f97316",
    LFU: "#16a34a"
};

const POLICY_LEGEND_ITEMS = [
    { color: POLICY_COLORS.FIFO, label: "FIFO" },
    { color: POLICY_COLORS.LRU, label: "LRU" },
    { color: POLICY_COLORS.LFU, label: "LFU" }
];

function getPolicyColor(policyName) {
    return POLICY_COLORS[policyName] || "#64748b";
}

function getMetricConfig(results, metric) {
    if (metric === "hitRate") {
        return {
            maxVal: 100,
            getValue: (r) => Number(r.hitRatePercent),
            formatValue: (v) => `${v.toFixed(2)}%`,
            formatTick: (v) => `${Math.round(v)}%`,
            barColor: (policyName) => getPolicyColor(policyName),
            legendItems: POLICY_LEGEND_ITEMS
        };
    }

    if (metric === "hitsMisses") {
        const maxCount = Math.max(1, ...results.flatMap((r) => [Number(r.hits), Number(r.misses)]));
        return {
            maxVal: niceMax(maxCount),
            legendItems: [
                { color: "#2563eb", label: "Cache Hits" },
                { color: "#f97316", label: "Cache Misses" }
            ],
            formatTick: (v) => formatCompactNumber(v)
        };
    }

    if (metric === "evictions") {
        const maxEvictions = Math.max(1, ...results.map((r) => Number(r.evictions)));
        return {
            maxVal: niceMax(maxEvictions),
            getValue: (r) => Number(r.evictions),
            formatValue: (v) => Math.round(v).toLocaleString(),
            formatTick: (v) => formatCompactNumber(v),
            barColor: (policyName) => getPolicyColor(policyName),
            legendItems: POLICY_LEGEND_ITEMS
        };
    }

    const maxTime = Math.max(0.01, ...results.map((r) => Number(r.executionTimeMillis)));
    return {
        maxVal: niceFloatMax(maxTime),
        getValue: (r) => Number(r.executionTimeMillis),
        formatValue: (v) => `${v.toFixed(3)} ms`,
        formatTick: (v) => `${v.toFixed(1)} ms`,
        barColor: (policyName) => getPolicyColor(policyName),
        legendItems: POLICY_LEGEND_ITEMS
    };
}

function drawSingleBar(svg, item, centerX, plotTop, plotHeight, config, isWinner) {
    const value = config.getValue(item);
    const barWidth = 68;
    const barHeight = value === 0 ? 0 : Math.max(2, (value / config.maxVal) * plotHeight);
    const x = centerX - barWidth / 2;
    const y = plotTop + plotHeight - barHeight;

    if (barHeight > 0) {
        const rect = createSvgElement("rect", {
            x,
            y,
            width: barWidth,
            height: barHeight,
            rx: 6,
            fill: config.barColor(item.policyName),
            stroke: isWinner ? "#0f172a" : "none",
            "stroke-width": isWinner ? "2" : "0"
        });
        const title = createSvgElement("title", {});
        title.textContent = `${item.policyName}: ${config.formatValue(value)}`;
        rect.appendChild(title);
        svg.appendChild(rect);
    }

    const valueLabel = createSvgElement("text", {
        x: centerX, y: y - 7, "text-anchor": "middle", "font-size": "12", "font-weight": "600", fill: "#1c2430"
    });
    valueLabel.textContent = config.formatValue(value);
    svg.appendChild(valueLabel);
}

function drawGroupedBars(svg, item, centerX, plotTop, plotHeight, maxVal) {
    const pairs = [
        { label: "Hits", value: Number(item.hits), color: "#2563eb", offsetX: -24 },
        { label: "Misses", value: Number(item.misses), color: "#f97316", offsetX: 24 }
    ];
    const barWidth = 38;

    for (const bar of pairs) {
        const barHeight = bar.value === 0 ? 0 : Math.max(2, (bar.value / maxVal) * plotHeight);
        const x = centerX + bar.offsetX - barWidth / 2;
        const y = plotTop + plotHeight - barHeight;

        if (barHeight > 0) {
            const rect = createSvgElement("rect", {
                x, y, width: barWidth, height: barHeight, rx: 5, fill: bar.color
            });
            const title = createSvgElement("title", {});
            title.textContent = `${item.policyName} ${bar.label}: ${bar.value.toLocaleString()}`;
            rect.appendChild(title);
            svg.appendChild(rect);
        }

        const valueLabel = createSvgElement("text", {
            x: centerX + bar.offsetX, y: y - 6, "text-anchor": "middle", "font-size": "11", "font-weight": "600", fill: "#1c2430"
        });
        valueLabel.textContent = bar.value.toLocaleString();
        svg.appendChild(valueLabel);
    }
}

function renderLegend(items) {
    for (const item of items) {
        const entry = document.createElement("span");
        entry.className = "legend-item";

        const swatch = document.createElement("span");
        swatch.className = "legend-swatch";
        swatch.style.backgroundColor = item.color;

        const text = document.createElement("span");
        text.textContent = item.label;

        entry.appendChild(swatch);
        entry.appendChild(text);
        chartLegend.appendChild(entry);
    }
}

function createSvgElement(tag, attrs) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [key, value] of Object.entries(attrs)) {
        el.setAttribute(key, String(value));
    }
    return el;
}

function niceMax(value) {
    const step = Math.pow(10, Math.floor(Math.log10(value)));
    return Math.ceil(value / step) * step;
}

function niceFloatMax(value) {
    if (value <= 1) {
        return Math.ceil(value * 10) / 10;
    }
    return Math.ceil(value * 1.15);
}

function formatCompactNumber(value) {
    if (value >= 1000) {
        return `${(value / 1000).toFixed(value % 1000 === 0 ? 0 : 1)}k`;
    }
    return String(Math.round(value));
}

function formatBytes(bytes) {
    if (bytes < 1024) {
        return `${bytes} B`;
    }
    if (bytes < 1024 * 1024) {
        return `${(bytes / 1024).toFixed(1)} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatOptPercent(value) {
    return value != null ? `${Number(value).toFixed(1)}%` : "--";
}

function appendCell(row, text) {
    const cell = document.createElement("td");
    cell.textContent = String(text);
    row.appendChild(cell);
}

function appendRateCell(row, ratePercent) {
    const cell = document.createElement("td");
    const wrapper = document.createElement("div");
    wrapper.className = "hit-rate-cell";

    const track = document.createElement("div");
    track.className = "rate-bar-track";

    const fill = document.createElement("div");
    fill.className = "rate-bar-fill";
    fill.style.width = `${Math.max(0, Math.min(100, ratePercent))}%`;
    track.appendChild(fill);

    const label = document.createElement("span");
    label.textContent = `${ratePercent.toFixed(2)}%`;

    wrapper.appendChild(track);
    wrapper.appendChild(label);
    cell.appendChild(wrapper);
    row.appendChild(cell);
}

function setStatus(targetElement, message, isError) {
    targetElement.textContent = message;
    targetElement.classList.toggle("error", isError);
}

function parseCapacitiesInput(rawText) {
    const tokens = String(rawText || "").split(",");
    const parsed = [];
    for (const token of tokens) {
        const trimmed = token.trim();
        if (!trimmed) {
            continue;
        }
        const num = Number(trimmed);
        if (!Number.isInteger(num) || num <= 0) {
            throw new Error(`Invalid capacity "${trimmed}". Enter positive whole numbers separated by commas.`);
        }
        parsed.push(num);
    }
    if (parsed.length === 0) {
        throw new Error("Enter at least one positive cache capacity (for example: 10, 20, 50, 100, 200).");
    }
    return parsed;
}

async function runCapacityAnalysis() {
    let capacities;
    try {
        capacities = parseCapacitiesInput(capacitiesInput.value);
    } catch (err) {
        setStatus(capacityStatus, err.message, true);
        return;
    }

    const isCsv = inputMode === "csv";
    if (isCsv && (!uploadedTrace || !uploadedTrace.traceId)) {
        setStatus(capacityStatus, "Please upload and validate a CSV trace first.", true);
        return;
    }

    const payload = isCsv
        ? {
            sourceType: "CSV_TRACE",
            traceId: uploadedTrace.traceId,
            capacities
        }
        : {
            sourceType: "GENERATED",
            pattern: patternSelect.value,
            catalogSize: Number(catalogSizeInput.value),
            requestCount: Number(requestCountInput.value),
            capacities
        };

    runCapacityButton.disabled = true;
    runCapacityButton.textContent = "Analyzing...";
    setStatus(capacityStatus, `Testing capacities (${capacities.join(", ")})...`, false);

    try {
        const response = await fetch(`${CAPACITY_API_URL}/run`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });
        const data = await response.json();
        if (!response.ok) {
            throw new Error(data.error || `Server returned HTTP ${response.status}`);
        }

        if (data.workloadAnalysis) {
            latestAnalysis = data.workloadAnalysis;
            renderWorkloadAnalysis(latestAnalysis);
        }
        renderCapacityAnalysis(data);
        setStatus(
            capacityStatus,
            `Capacity analysis complete (tested: ${(data.capacities || []).join(", ")}).`,
            false
        );
        await loadCapacityHistory();
    } catch (error) {
        setStatus(capacityStatus, `Capacity analysis failed (${error.message}).`, true);
    } finally {
        runCapacityButton.textContent = "Run Capacity Analysis";
        updateRunButtonState();
    }
}

function renderCapacityAnalysis(data) {
    const points = Array.isArray(data.capacityPoints) ? data.capacityPoints : [];
    renderCapacityLineChart(capacityHitRateChart, capacityHitRateLegend, points, "hitRatePercent", true);
    renderCapacityLineChart(capacityEvictionsChart, capacityEvictionsLegend, points, "evictions", false);
    renderStringList(capacityInsightsList, data.insights || []);
    renderCapacityTable(points);
}

function renderCapacityLineChart(container, legendEl, points, metricKey, isPercent) {
    container.innerHTML = "";
    legendEl.innerHTML = "";

    if (!Array.isArray(points) || points.length === 0) {
        container.innerHTML = '<p class="empty-state">No data yet.</p>';
        return;
    }

    const policies = [
        { name: "FIFO", color: "#2563eb" },
        { name: "LRU", color: "#f97316" },
        { name: "LFU", color: "#16a34a" }
    ];

    const width = 460;
    const height = 220;
    const margin = { top: 22, right: 20, bottom: 36, left: 50 };
    const plotWidth = width - margin.left - margin.right;
    const plotHeight = height - margin.top - margin.bottom;

    const allValues = [];
    for (const pt of points) {
        for (const r of (pt.results || [])) {
            allValues.push(Number(r[metricKey]));
        }
    }
    const yMax = isPercent ? 100 : niceMax(Math.max(1, ...allValues));

    const svg = createSvgElement("svg", {
        viewBox: `0 0 ${width} ${height}`,
        class: "comparison-svg",
        role: "img",
        "aria-label": isPercent ? "Hit rate curve" : "Eviction curve"
    });

    for (let i = 0; i <= 4; i++) {
        const ratio = i / 4;
        const y = margin.top + plotHeight - ratio * plotHeight;
        svg.appendChild(createSvgElement("line", {
            x1: margin.left, y1: y, x2: width - margin.right, y2: y,
            stroke: i === 0 ? "#cbd5e1" : "#e2e8f0", "stroke-width": 1
        }));
        const tick = createSvgElement("text", {
            x: margin.left - 8, y: y + 4, "text-anchor": "end", "font-size": "10", fill: "#5c6b7f"
        });
        tick.textContent = isPercent ? `${Math.round(yMax * ratio)}%` : formatCompactNumber(yMax * ratio);
        svg.appendChild(tick);
    }

    const xForIndex = (idx) => (points.length === 1
        ? margin.left + plotWidth / 2
        : margin.left + (idx / (points.length - 1)) * plotWidth);

    points.forEach((pt, idx) => {
        const x = xForIndex(idx);
        const xLabel = createSvgElement("text", {
            x, y: height - 12, "text-anchor": "middle", "font-size": "10", fill: "#475569"
        });
        xLabel.textContent = String(pt.capacity);
        svg.appendChild(xLabel);
    });

    for (const policy of policies) {
        const coords = [];
        points.forEach((pt, idx) => {
            const match = (pt.results || []).find((r) => r.policyName === policy.name);
            if (!match) {
                return;
            }
            const val = Number(match[metricKey]);
            coords.push({
                x: xForIndex(idx),
                y: margin.top + plotHeight - (val / yMax) * plotHeight,
                val,
                capacity: pt.capacity
            });
        });

        if (coords.length > 1) {
            const pathD = coords.map((c, idx) => `${idx === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
            svg.appendChild(createSvgElement("path", {
                d: pathD, fill: "none", stroke: policy.color, "stroke-width": 2.5
            }));
        }

        for (const pt of coords) {
            const dot = createSvgElement("circle", {
                cx: pt.x, cy: pt.y, r: 4, fill: policy.color, stroke: "#fff", "stroke-width": 1.5
            });
            const title = createSvgElement("title", {});
            title.textContent = isPercent
                ? `${pt.capacity} — ${policy.name}: ${pt.val.toFixed(2)}% hit rate`
                : `${pt.capacity} — ${policy.name}: ${pt.val.toLocaleString()} evictions`;
            dot.appendChild(title);
            svg.appendChild(dot);
        }
    }

    container.appendChild(svg);

    for (const policy of policies) {
        const entry = document.createElement("span");
        entry.className = "legend-item";
        const swatch = document.createElement("span");
        swatch.className = "legend-swatch";
        swatch.style.backgroundColor = policy.color;
        const text = document.createElement("span");
        text.textContent = policy.name;
        entry.appendChild(swatch);
        entry.appendChild(text);
        legendEl.appendChild(entry);
    }
}

function renderCapacityTable(points) {
    capacityResultsBody.innerHTML = "";
    if (!Array.isArray(points) || points.length === 0) {
        capacityResultsBody.innerHTML = '<tr><td colspan="5" class="empty-state">No capacity sweep results yet.</td></tr>';
        return;
    }

    for (const pt of points) {
        const row = document.createElement("tr");
        const byName = new Map();
        for (const r of (pt.results || [])) {
            byName.set(r.policyName, r);
        }

        appendCell(row, pt.capacity);
        appendCell(row, formatPolicyCell(byName.get("FIFO")));
        appendCell(row, formatPolicyCell(byName.get("LRU")));
        appendCell(row, formatPolicyCell(byName.get("LFU")));
        appendCell(row, pt.tie ? `Tie: ${pt.recommendedPolicy}` : pt.recommendedPolicy);
        capacityResultsBody.appendChild(row);
    }
}

function formatPolicyCell(result) {
    if (!result) {
        return "--";
    }
    return `${Number(result.hitRatePercent).toFixed(2)}% (${Number(result.evictions).toLocaleString()} evict)`;
}

async function loadCapacityHistory() {
    try {
        const response = await fetch(`${CAPACITY_API_URL}/history?_=${Date.now()}`, { cache: "no-store" });
        if (!response.ok) {
            return;
        }
        const records = await response.json();
        capacityHistoryBody.innerHTML = "";
        if (!Array.isArray(records) || records.length === 0) {
            capacityHistoryBody.innerHTML = '<tr><td colspan="7" class="empty-state">No saved capacity experiments yet.</td></tr>';
            return;
        }
        for (const record of records) {
            const row = document.createElement("tr");
            const sourceText = record.traceFilename ? `CSV: ${record.traceFilename}` : record.patternType;
            appendCell(row, sourceText);
            appendCell(row, Number(record.requestCount).toLocaleString());
            appendCell(row, record.cacheCapacity);
            appendCell(row, record.policyName);
            appendCell(row, `${Number(record.hitRatePercent).toFixed(2)}%`);
            appendCell(row, Number(record.evictions).toLocaleString());
            appendCell(row, record.recommendedPolicy);
            capacityHistoryBody.appendChild(row);
        }
    } catch (error) {
        // Ignore if server offline
    }
}
