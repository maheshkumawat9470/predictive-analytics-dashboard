// Core Application logic for Predictive Analytics Dashboard

// State Object
const state = {
  activeTab: 'dashboard',
  theme: 'dark',
  activePreset: 'saas_revenue',
  rawData: [],            // Original loaded data [{x, y}]
  preprocessedData: [],   // Cleaned, scaled, imputed data [{x, y}]
  trainData: [],          // Training set
  testData: [],           // Test set for validation
  forecastData: [],       // Future projected points
  restoreFn: (y) => y,    // Function to restore scaled values back to raw units
  modelResult: null,      // Active fitted model details
  metrics: null,          // Model evaluation metrics
  residuals: [],          // Residuals on test or training sets
  uploadedCsvData: null,  // Holds parsed CSV rows before column mapping
  uploadedHeaders: [],    // Parsed CSV columns
  mappedColumns: { x: '', y: '' }
};

// Global chart references
let forecastChartInstance = null;
let residualsChartInstance = null;
let simChartInstance = null;

// Initialize App on DOM Load
document.addEventListener('DOMContentLoaded', () => {
  // Initialize Lucide Icons
  lucide.createIcons();

  // Load Theme
  const savedTheme = localStorage.getItem('theme') || 'dark';
  setTheme(savedTheme);

  // Bind navigation tabs
  document.querySelectorAll('.sidebar .nav-item').forEach(item => {
    item.addEventListener('click', (e) => {
      e.preventDefault();
      const target = item.getAttribute('data-target');
      switchTab(target);
    });
  });

  // Render Preset datasets in Prep View
  renderPresetGrid();

  // Initialize Drag & Drop Events
  initDragAndDrop();

  // Load Default Preset Dataset
  loadPreset(state.activePreset);

  // Initialize Academy Math Simulation
  drawMathSimulation();
});

// ==========================================
// THEME MANAGEMENT
// ==========================================
function setTheme(theme) {
  state.theme = theme;
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('theme', theme);

  const darkBtn = document.getElementById('dark-theme-btn');
  const lightBtn = document.getElementById('light-theme-btn');

  if (theme === 'dark') {
    darkBtn?.classList.add('active');
    lightBtn?.classList.remove('active');
  } else {
    lightBtn?.classList.add('active');
    darkBtn?.classList.remove('active');
  }

  // Update chart designs if instances exist
  updateChartColors();
}

function updateChartColors() {
  const isDark = state.theme === 'dark';
  const textColor = isDark ? '#9ca3af' : '#475569';
  const gridColor = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.08)';

  // Chart defaults configuration
  Chart.defaults.color = textColor;
  Chart.defaults.borderColor = gridColor;

  if (forecastChartInstance) {
    forecastChartInstance.options.scales.x.grid.color = gridColor;
    forecastChartInstance.options.scales.y.grid.color = gridColor;
    forecastChartInstance.options.plugins.legend.labels.color = textColor;
    forecastChartInstance.update();
  }

  if (residualsChartInstance) {
    residualsChartInstance.options.scales.x.grid.color = gridColor;
    residualsChartInstance.options.scales.y.grid.color = gridColor;
    residualsChartInstance.options.plugins.legend.labels.color = textColor;
    residualsChartInstance.update();
  }
}

// ==========================================
// NAVIGATION MANAGEMENT
// ==========================================
function switchTab(tabId) {
  state.activeTab = tabId;

  // Update Nav visual indicators
  document.querySelectorAll('.sidebar .nav-item').forEach(item => {
    if (item.getAttribute('data-target') === tabId) {
      item.classList.add('active');
    } else {
      item.classList.remove('active');
    }
  });

  // Update View visibility
  document.querySelectorAll('.dashboard-view').forEach(view => {
    if (view.getAttribute('id') === tabId) {
      view.classList.add('active');
    } else {
      view.classList.remove('active');
    }
  });

  // Update Page Title
  const titles = {
    'dashboard': { t: 'Predictive Analytics Dashboard', s: 'Monitor historical trends, train forecasting models, and view model evaluation metrics.' },
    'data-cleansing': { t: 'Data Preprocessing & Cleaning', s: 'Load historical datasets, handle missing values, filter outliers, and apply features scaling.' },
    'model-builder': { t: 'Forecasting Model Builder', s: 'Tune model parameters, define training splits, and explore historical coefficients.' },
    'academy': { t: 'Forecasting Academy', s: 'Learn the mathematical formulations behind regressions, moving averages, and forecasting evaluations.' }
  };

  document.getElementById('view-title').textContent = titles[tabId].t;
  document.getElementById('view-subtitle').textContent = titles[tabId].s;

  // Redraw charts because hidden canvas layouts can glitch sizes
  setTimeout(() => {
    if (tabId === 'dashboard') {
      if (forecastChartInstance) forecastChartInstance.resize();
      if (residualsChartInstance) residualsChartInstance.resize();
    } else if (tabId === 'academy') {
      drawMathSimulation();
    }
  }, 100);
}

// ==========================================
// PRESET SELECTIONS
// ==========================================
function renderPresetGrid() {
  const container = document.getElementById('presets-container');
  if (!container) return;

  container.innerHTML = '';
  
  Object.keys(window.PRESET_DATASETS).forEach(key => {
    const dataset = window.PRESET_DATASETS[key];
    const activeClass = state.activePreset === key ? 'active' : '';
    
    const card = document.createElement('button');
    card.className = `preset-card ${activeClass}`;
    card.setAttribute('data-key', key);
    card.onclick = () => loadPreset(key);

    card.innerHTML = `
      <div class="preset-name">${dataset.name}</div>
      <div class="preset-desc">${dataset.description}</div>
    `;

    container.appendChild(card);
  });
}

function loadPreset(key) {
  state.activePreset = key;
  
  // Highlight active preset in UI
  document.querySelectorAll('.preset-card').forEach(card => {
    if (card.getAttribute('data-key') === key) {
      card.classList.add('active');
    } else {
      card.classList.remove('active');
    }
  });

  const dataset = window.PRESET_DATASETS[key];
  if (!dataset) return;

  // Clone preset data
  state.rawData = dataset.data.map(d => ({ ...d }));

  // Set default model suggestion based on dataset properties
  const modelSelector = document.getElementById('model-type');
  if (key === 'saas_revenue') {
    modelSelector.value = 'exponential';
  } else if (key === 'stock_price') {
    modelSelector.value = 'ema';
  } else if (key === 'daily_temp') {
    modelSelector.value = 'holtwinters';
    document.getElementById('hw-period').value = '12'; // Annual seasonality monthly
  } else if (key === 'ecommerce_orders') {
    modelSelector.value = 'holtwinters';
    document.getElementById('hw-period').value = '7'; // Weekly seasonality
  }

  handleModelChange();
  
  // Run pipeline
  applyPreprocessing();
}

// ==========================================
// DATA PREPROCESSING PIPELINE
// ==========================================
function applyPreprocessing() {
  if (state.rawData.length === 0) return;

  // 1. Missing Value Imputation
  const imputeMethod = document.getElementById('impute-method').value;
  let prepped = window.AnalyticsEngine.imputeMissingValues(state.rawData, imputeMethod);

  // 2. Outlier Removal
  const outlierEnabled = document.getElementById('outlier-toggle').checked;
  if (outlierEnabled) {
    const threshold = parseFloat(document.getElementById('outlier-threshold').value);
    const action = document.getElementById('outlier-action').value;
    prepped = window.AnalyticsEngine.handleOutliers(prepped, threshold, action);
  }

  // 3. Feature Scaling
  const scalingMethod = document.getElementById('scaling-method').value;
  const { scaledData, restoreFn } = window.AnalyticsEngine.scaleData(prepped, scalingMethod);
  
  state.preprocessedData = scaledData;
  state.restoreFn = restoreFn;

  // 4. Update UI Previews
  renderPrepPreviewTable();
  updateSummaryStats(prepped);

  // 5. Execute Forecasting Pipeline
  executeModelPipeline();
}

function toggleOutlierInputs() {
  const isChecked = document.getElementById('outlier-toggle').checked;
  const container = document.getElementById('outlier-settings');
  if (container) {
    container.style.display = isChecked ? 'block' : 'none';
  }
  applyPreprocessing();
}

function updateSliderVal(slider, labelId, suffix = '') {
  const label = document.getElementById(labelId);
  if (label) {
    label.textContent = slider.value + suffix;
  }
}

function renderPrepPreviewTable() {
  const tbody = document.getElementById('preview-table-body');
  if (!tbody) return;

  tbody.innerHTML = '';
  
  // Only display top 50 records to prevent browser slow-downs
  const limit = Math.min(50, state.rawData.length);
  
  for (let i = 0; i < limit; i++) {
    const rawItem = state.rawData[i] || { x: 'N/A', y: null };
    const prepItem = state.preprocessedData[i];
    
    let statusClass = 'insight-neutral';
    let statusText = 'Normal';
    
    if (rawItem.y === null || rawItem.y === undefined || isNaN(rawItem.y)) {
      statusClass = 'insight-warning';
      statusText = 'Imputed';
    } else if (prepItem && prepItem.y !== rawItem.y && document.getElementById('scaling-method').value === 'none') {
      statusClass = 'insight-danger';
      statusText = 'Clipped';
    }

    const row = document.createElement('tr');
    row.innerHTML = `
      <td>${i + 1}</td>
      <td>${rawItem.x}</td>
      <td>${rawItem.y !== null ? rawItem.y.toFixed(2) : '<span style="color:var(--danger-color)">NaN/Null</span>'}</td>
      <td>${prepItem ? prepItem.y.toFixed(4) : 'Dropped'}</td>
      <td>
        <span class="insight-badge ${statusClass}" style="padding: 0.15rem 0.5rem; display: inline-flex; font-size: 0.75rem; border-radius: 4px; gap: 0.25rem;">
          ${statusText}
        </span>
      </td>
    `;
    tbody.appendChild(row);
  }

  if (state.rawData.length > 50) {
    const infoRow = document.createElement('tr');
    infoRow.innerHTML = `
      <td colspan="5" style="text-align: center; color: var(--text-muted); font-style: italic;">
        Showing top 50 of ${state.rawData.length} total rows.
      </td>
    `;
    tbody.appendChild(infoRow);
  }
}

function updateSummaryStats(cleanData) {
  const yVals = cleanData.map(d => d.y);
  const n = yVals.length;

  if (n === 0) return;

  const totalPoints = document.getElementById('summary-total-points');
  const meanVal = document.getElementById('summary-mean');
  const minmaxVal = document.getElementById('summary-minmax');
  const stddevVal = document.getElementById('summary-stddev');
  const rangeVal = document.getElementById('summary-range');

  const mean = yVals.reduce((a, b) => a + b, 0) / n;
  const min = Math.min(...yVals);
  const max = Math.max(...yVals);
  
  const variance = yVals.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / n;
  const stddev = Math.sqrt(variance);

  if (totalPoints) totalPoints.textContent = n;
  if (meanVal) meanVal.textContent = mean.toFixed(2);
  if (minmaxVal) minmaxVal.textContent = `${min.toFixed(2)} / ${max.toFixed(2)}`;
  if (stddevVal) stddevVal.textContent = stddev.toFixed(2);
  if (rangeVal) rangeVal.textContent = `${cleanData[0].x} to ${cleanData[n - 1].x}`;
}

// ==========================================
// MODELS FORECAST PIPELINE
// ==========================================
function handleModelChange() {
  const modelType = document.getElementById('model-type').value;

  // Toggle visible parameter controls
  document.querySelectorAll('.param-group').forEach(group => {
    group.style.display = 'none';
  });

  if (modelType === 'polynomial') {
    document.getElementById('params-poly').style.display = 'block';
  } else if (modelType === 'sma') {
    document.getElementById('params-sma').style.display = 'block';
  } else if (modelType === 'ema') {
    document.getElementById('params-ema').style.display = 'block';
  } else if (modelType === 'holtwinters') {
    document.getElementById('params-holtwinters').style.display = 'block';
  }

  // Generate model descriptions
  const explanations = {
    'linear': 'Linear Regression models find a line of best fit through ordinary least squares. It identifies the overall steady upward or downward drift of the historical data over time.',
    'polynomial': 'Polynomial Regression models curvilinear relationships by raising the timeline step variable to a specified degree. Useful for modeling peaks, valleys, and changing growth accelerations.',
    'exponential': 'Exponential Regression fits compound growth trends, common in user acquisition curves or viral SaaS monthly growth. It transforms the values logarithmically before regression.',
    'sma': 'Simple Moving Average (SMA) projects a flat trend equal to the average of the last trailing window parameters. It is highly reactive but is restricted to short-term, stationary data forecasting.',
    'ema': 'Exponential Moving Average (EMA) applies exponentially decaying weights to older observations. The alpha slider controls the importance of the latest reading vs historic averages.',
    'holtwinters': 'Holt-Winters Triple Smoothing calculates level, trend, and seasonal index components. This additive model handles complex cycles (e.g. weekly orders, summer tourism dips) exceptionally well.'
  };

  document.getElementById('model-details-explain').textContent = explanations[modelType];
  
  executeModelPipeline();
}

function executeModelPipeline() {
  if (state.preprocessedData.length === 0) return;

  const N = state.preprocessedData.length;
  
  // 1. Train/Test Split
  const splitPct = parseInt(document.getElementById('train-split').value) / 100;
  const trainSize = Math.floor(N * splitPct);
  
  state.trainData = state.preprocessedData.slice(0, trainSize);
  state.testData = state.preprocessedData.slice(trainSize);

  // 2. Select and Train Model
  const modelType = document.getElementById('model-type').value;
  let model = null;

  if (modelType === 'linear') {
    model = window.AnalyticsEngine.fitLinearRegression(state.trainData);
  } else if (modelType === 'polynomial') {
    const degree = parseInt(document.getElementById('poly-degree').value);
    model = window.AnalyticsEngine.fitPolynomialRegression(state.trainData, degree);
  } else if (modelType === 'exponential') {
    model = window.AnalyticsEngine.fitExponentialRegression(state.trainData);
  } else if (modelType === 'sma') {
    const windowSize = parseInt(document.getElementById('sma-window').value);
    model = window.AnalyticsEngine.fitSMA(state.trainData, windowSize);
  } else if (modelType === 'ema') {
    const alpha = parseFloat(document.getElementById('ema-alpha').value);
    model = window.AnalyticsEngine.fitEMA(state.trainData, alpha);
  } else if (modelType === 'holtwinters') {
    const period = parseInt(document.getElementById('hw-period').value);
    const alpha = parseFloat(document.getElementById('hw-alpha').value);
    const beta = parseFloat(document.getElementById('hw-beta').value);
    const gamma = parseFloat(document.getElementById('hw-gamma').value);
    model = window.AnalyticsEngine.fitHoltWinters(state.trainData, period, alpha, beta, gamma);
  }

  state.modelResult = model;

  // Update Equation UI block
  document.getElementById('model-equation').textContent = model.summary;

  // 3. Compute residuals on Training Data
  const trainResiduals = [];
  for (let t = 0; t < trainSize; t++) {
    const actual = state.trainData[t].y;
    const predicted = model.predict(t);
    trainResiduals.push(actual - predicted);
  }

  // 4. Generate Future Forecasts & Confidence Bands
  const horizon = parseInt(document.getElementById('forecast-horizon').value);
  const confidenceBands = window.AnalyticsEngine.estimateConfidenceBands(trainResiduals, horizon);
  
  state.forecastData = [];
  
  // Predict test set timeline (within N steps)
  const testPredictions = [];
  for (let t = trainSize; t < N; t++) {
    testPredictions.push(model.predict(t));
  }

  // Calculate Metrics on Test Set
  const actualTestY = state.testData.map(d => d.y);
  state.metrics = window.AnalyticsEngine.calculateMetrics(actualTestY, testPredictions);
  state.residuals = actualTestY.map((act, idx) => act - testPredictions[idx]);

  // Update Dashboard Metrics Card
  updateMetricsCards();

  // Generate Future Forecast Timeline Dates
  const lastDateStr = state.preprocessedData[N - 1].x;
  const dateList = generateFutureDates(lastDateStr, horizon);

  for (let i = 0; i < horizon; i++) {
    const step = N + i;
    const rawPredict = model.predict(step);
    
    // Restore scaled units
    const restoredPredict = state.restoreFn(rawPredict);
    const rawBand = confidenceBands[i];
    
    // Scale bands appropriately
    const upperLimit = state.restoreFn(rawPredict + rawBand);
    const lowerLimit = state.restoreFn(rawPredict - rawBand);
    const uncertainty = upperLimit - restoredPredict;

    state.forecastData.push({
      x: dateList[i],
      y: parseFloat(restoredPredict.toFixed(2)),
      lower: parseFloat(lowerLimit.toFixed(2)),
      upper: parseFloat(upperLimit.toFixed(2)),
      uncertainty: parseFloat(uncertainty.toFixed(2))
    });
  }

  // 5. Draw Charts
  renderForecastChart();
  renderResidualsChart();
  
  // 6. Update Forecast List Table
  renderForecastTable();

  // 7. Write Insights
  generateAutomatedInsights();
}

function updateMetricsCards() {
  if (!state.metrics) return;

  const r2 = document.getElementById('metric-r2');
  const mae = document.getElementById('metric-mae');
  const rmse = document.getElementById('metric-rmse');
  const mape = document.getElementById('metric-mape');

  // Scale metrics back to raw values for presentation (except R2 and MAPE)
  // Standard Deviation/Mean offsets
  const actualTestRaw = state.testData.map(d => state.restoreFn(d.y));
  const testPredRaw = state.testData.map((d, idx) => {
    // Generate prediction step
    const step = state.trainData.length + idx;
    return state.restoreFn(state.modelResult.predict(step));
  });

  const rawMetrics = window.AnalyticsEngine.calculateMetrics(actualTestRaw, testPredRaw);

  if (r2) r2.textContent = state.metrics.r2.toFixed(3);
  if (mae) mae.textContent = rawMetrics.mae.toLocaleString(undefined, { maximumFractionDigits: 2 });
  if (rmse) rmse.textContent = rawMetrics.rmse.toLocaleString(undefined, { maximumFractionDigits: 2 });
  if (mape) mape.textContent = rawMetrics.mape.toFixed(1) + '%';
  
  // Provide quick analysis explanations
  const descR2 = document.getElementById('desc-r2');
  if (state.metrics.r2 > 0.8) {
    descR2.textContent = "Strong model fit. Variance explained nicely.";
  } else if (state.metrics.r2 > 0.5) {
    descR2.textContent = "Moderate model fit. Review seasonal attributes.";
  } else {
    descR2.textContent = "Weak model fit. Choose another algorithm.";
  }
}

function generateFutureDates(lastDateStr, count) {
  const dates = [];
  let current = new Date(lastDateStr);
  
  // Detect date format (monthly vs daily vs yearly)
  const isMonthly = lastDateStr.length === 7 && lastDateStr.includes('-'); // YYYY-MM
  const isDaily = lastDateStr.length === 10 && lastDateStr.includes('-'); // YYYY-MM-DD
  
  for (let i = 0; i < count; i++) {
    if (isMonthly) {
      current.setMonth(current.getMonth() + 1);
      dates.push(current.toISOString().slice(0, 7));
    } else if (isDaily) {
      current.setDate(current.getDate() + 1);
      
      // If stock price is active, skip weekends
      if (state.activePreset === 'stock_price') {
        while (current.getDay() === 0 || current.getDay() === 6) {
          current.setDate(current.getDate() + 1);
        }
      }
      dates.push(current.toISOString().slice(0, 10));
    } else {
      // General increment
      dates.push(`t+${i + 1}`);
    }
  }
  return dates;
}

function renderForecastTable() {
  const tbody = document.getElementById('forecast-table-body');
  if (!tbody) return;

  tbody.innerHTML = '';
  
  state.forecastData.forEach((item, index) => {
    const row = document.createElement('tr');
    row.innerHTML = `
      <td>Step +${index + 1}</td>
      <td>${item.x}</td>
      <td><strong>${item.y.toLocaleString()}</strong></td>
      <td style="color: var(--text-muted)">± ${item.uncertainty.toLocaleString()}</td>
    `;
    tbody.appendChild(row);
  });
}

// ==========================================
// AUTOMATED INSIGHTS ENGINE
// ==========================================
function generateAutomatedInsights() {
  const container = document.getElementById('insights-container');
  if (!container) return;

  container.innerHTML = '';

  const r2 = state.metrics.r2;
  const mape = state.metrics.mape;
  const modelName = state.modelResult.name;
  
  // Insight 1: Goodness of Fit Status
  let fitBadge = 'insight-neutral';
  let fitIcon = 'info';
  let fitTitle = 'Model Fit Assessment';
  let fitText = '';

  if (r2 >= 0.85) {
    fitBadge = 'insight-success';
    fitIcon = 'badge-check';
    fitText = `Excellent predictions! The ${modelName} model explains ${(r2 * 100).toFixed(1)}% of the target variance. Forecast confidence is high.`;
  } else if (r2 >= 0.5) {
    fitBadge = 'insight-warning';
    fitIcon = 'alert-triangle';
    fitText = `Satisfactory fit. R² is ${r2.toFixed(2)}. Consider tweaking seasonality settings or removing outliers to reduce residuals.`;
  } else {
    fitBadge = 'insight-danger';
    fitIcon = 'alert-octagon';
    fitText = `Poor validation (R² = ${r2.toFixed(2)}). The model fails to match historical patterns. Try switching to a Polynomial or Holt-Winters model.`;
  }

  // Insight 2: Future Trend Projection direction
  const fData = state.forecastData;
  let trendBadge = 'insight-neutral';
  let trendIcon = 'trending-up';
  let trendText = '';
  
  if (fData.length >= 2) {
    const firstF = fData[0].y;
    const lastF = fData[fData.length - 1].y;
    const change = ((lastF - firstF) / (firstF || 1)) * 100;
    
    if (change > 5) {
      trendBadge = 'insight-success';
      trendText = `Projected growth of ${change.toFixed(1)}% expected over the forecasting horizon. Positive momentum detected.`;
    } else if (change < -5) {
      trendBadge = 'insight-danger';
      trendIcon = 'trending-down';
      trendText = `Decline of ${Math.abs(change).toFixed(1)}% predicted in future trends. Prepare for downward corrections.`;
    } else {
      trendText = `Stable forward trajectory. No major growth or declines are expected over the next ${fData.length} steps.`;
    }
  }

  // Insight 3: Seasonality / Noise analysis
  const yVals = state.preprocessedData.map(d => d.y);
  let noiseText = '';
  let noiseBadge = 'insight-neutral';
  let noiseIcon = 'activity';
  
  // Calculate standard deviation of absolute residuals relative to mean
  const testPreds = state.testData.map((d, idx) => state.modelResult.predict(state.trainData.length + idx));
  const testResiduals = state.testData.map((d, idx) => Math.abs(d.y - testPreds[idx]));
  const meanRes = testResiduals.reduce((a, b) => a + b, 0) / (testResiduals.length || 1);
  
  if (meanRes > 0.15) {
    noiseBadge = 'insight-warning';
    noiseText = `High variance/noise detected in dataset values. Consider smoothing your inputs using SMA/EMA coefficients first.`;
  } else {
    noiseText = `Low random noise variance. The historical datasets exhibit stable, predictable cycles.`;
  }

  // Build blocks HTML
  const addInsight = (badge, icon, title, text) => {
    const badgeDiv = document.createElement('div');
    badgeDiv.className = `insight-badge ${badge}`;
    badgeDiv.innerHTML = `
      <i data-lucide="${icon}" style="flex-shrink: 0;"></i>
      <div>
        <strong>${title}</strong>
        <p style="margin-top: 0.15rem;">${text}</p>
      </div>
    `;
    container.appendChild(badgeDiv);
  };

  addInsight(fitBadge, fitIcon, fitTitle, fitText);
  addInsight(trendBadge, trendIcon, 'Forward Trend Estimate', trendText);
  addInsight(noiseBadge, noiseIcon, 'Data Volatility Analysis', noiseText);

  // Refresh Lucide SVGs in inserted elements
  lucide.createIcons();
}

// ==========================================
// CHART RENDERING (CHART.JS)
// ==========================================
function renderForecastChart() {
  const ctx = document.getElementById('forecast-chart');
  const canvas = document.getElementById('forecastChart');
  if (!canvas) return;

  // Restore scaled coordinates to display raw values in chart
  const trainPoints = state.trainData.map(d => ({ x: d.x, y: state.restoreFn(d.y) }));
  const testPoints = state.testData.map(d => ({ x: d.x, y: state.restoreFn(d.y) }));
  
  // Fitted curves (eval step predictions)
  const fitPoints = [];
  const model = state.modelResult;
  
  for (let t = 0; t < state.trainData.length; t++) {
    fitPoints.push({
      x: state.trainData[t].x,
      y: state.restoreFn(model.predict(t))
    });
  }
  
  for (let t = state.trainData.length; t < state.preprocessedData.length; t++) {
    fitPoints.push({
      x: state.preprocessedData[t].x,
      y: state.restoreFn(model.predict(t))
    });
  }

  // Confidence Bands Arrays
  const lowerBandPoints = state.forecastData.map(d => ({ x: d.x, y: d.lower }));
  const upperBandPoints = state.forecastData.map(d => ({ x: d.x, y: d.upper }));
  
  // Set Chart Labels
  const labels = [
    ...state.preprocessedData.map(d => d.x),
    ...state.forecastData.map(d => d.x)
  ];

  // Colors
  const isDark = state.theme === 'dark';
  const gridColor = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.08)';
  const textColor = isDark ? '#9ca3af' : '#475569';

  const datasetValues = [
    {
      label: 'Training Actuals',
      data: trainPoints,
      borderColor: '#6366f1',
      backgroundColor: 'rgba(99, 102, 241, 0.15)',
      pointRadius: 3,
      showLine: true,
      borderWidth: 2
    },
    {
      label: 'Testing Actuals (Withheld)',
      data: testPoints,
      borderColor: '#a855f7',
      backgroundColor: 'rgba(168, 85, 247, 0.2)',
      pointRadius: 3,
      showLine: true,
      borderWidth: 2
    },
    {
      label: 'Model Fit / Regression',
      data: fitPoints,
      borderColor: '#10b981',
      borderWidth: 2,
      borderDash: [5, 5],
      pointRadius: 0,
      fill: false,
      tension: 0.1
    },
    {
      label: 'Future Forecast',
      data: state.forecastData.map(d => ({ x: d.x, y: d.y })),
      borderColor: '#f59e0b',
      borderWidth: 3,
      pointRadius: 4,
      pointBackgroundColor: '#f59e0b',
      fill: false
    },
    {
      label: 'Confidence Band Upper',
      data: upperBandPoints,
      borderColor: 'rgba(245, 158, 11, 0.15)',
      borderWidth: 0,
      pointRadius: 0,
      fill: '+1', // Fill down to lower band
      backgroundColor: 'rgba(245, 158, 11, 0.05)'
    },
    {
      label: 'Confidence Band Lower',
      data: lowerBandPoints,
      borderColor: 'rgba(245, 158, 11, 0.15)',
      borderWidth: 0,
      pointRadius: 0,
      fill: false
    }
  ];

  if (forecastChartInstance) {
    forecastChartInstance.destroy();
  }

  forecastChartInstance = new Chart(canvas, {
    type: 'line',
    data: {
      labels: labels,
      datasets: datasetValues
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: {
          grid: { color: gridColor },
          ticks: {
            color: textColor,
            font: { family: 'Outfit' },
            maxTicksLimit: 15
          }
        },
        y: {
          grid: { color: gridColor },
          ticks: {
            color: textColor,
            font: { family: 'Outfit' }
          }
        }
      },
      plugins: {
        legend: {
          labels: {
            color: textColor,
            font: { family: 'Outfit', weight: 500 },
            filter: function(item) {
              // Hide confidence bands limits from legend
              return !item.text.includes('Confidence Band');
            }
          }
        },
        tooltip: {
          callbacks: {
            label: function(context) {
              let label = context.dataset.label || '';
              if (label) label += ': ';
              if (context.parsed.y !== null) {
                label += parseFloat(context.parsed.y.toFixed(2)).toLocaleString();
              }
              return label;
            }
          }
        }
      }
    }
  });
}

function renderResidualsChart() {
  const canvas = document.getElementById('residualsChart');
  if (!canvas) return;

  // Residuals: actuals - predictions
  const steps = state.residuals.map((r, i) => `Test Pt ${i + 1}`);

  const isDark = state.theme === 'dark';
  const gridColor = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.08)';
  const textColor = isDark ? '#9ca3af' : '#475569';

  if (residualsChartInstance) {
    residualsChartInstance.destroy();
  }

  residualsChartInstance = new Chart(canvas, {
    type: 'bar',
    data: {
      labels: steps,
      datasets: [{
        label: 'Prediction Error (Residuals)',
        data: state.residuals,
        backgroundColor: state.residuals.map(r => r >= 0 ? 'rgba(16, 185, 129, 0.45)' : 'rgba(239, 68, 68, 0.45)'),
        borderColor: state.residuals.map(r => r >= 0 ? '#10b981' : '#ef4444'),
        borderWidth: 1.5
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: {
          grid: { display: false },
          ticks: {
            color: textColor,
            font: { family: 'Outfit' },
            maxTicksLimit: 20
          }
        },
        y: {
          grid: { color: gridColor },
          ticks: { color: textColor }
        }
      },
      plugins: {
        legend: { display: false }
      }
    }
  });
}

// ==========================================
// DRAG & DROP AND FILE PARSING
// ==========================================
function initDragAndDrop() {
  const dropZone = document.getElementById('drop-zone');
  if (!dropZone) return;

  ['dragenter', 'dragover'].forEach(eventName => {
    dropZone.addEventListener(eventName, (e) => {
      e.preventDefault();
      dropZone.classList.add('dragover');
    }, false);
  });

  ['dragleave', 'drop'].forEach(eventName => {
    dropZone.addEventListener(eventName, (e) => {
      e.preventDefault();
      dropZone.classList.remove('dragover');
    }, false);
  });

  dropZone.addEventListener('drop', (e) => {
    const dt = e.dataTransfer;
    const files = dt.files;
    if (files.length) {
      handleParsedCsv(files[0]);
    }
  });
}

function handleFileSelect(event) {
  const files = event.target.files;
  if (files.length) {
    handleParsedCsv(files[0]);
  }
}

function handleParsedCsv(file) {
  Papa.parse(file, {
    header: true,
    dynamicTyping: true,
    skipEmptyLines: true,
    complete: function(results) {
      if (results.data.length === 0) {
        alert("The uploaded CSV file is empty.");
        return;
      }

      state.uploadedCsvData = results.data;
      state.uploadedHeaders = Object.keys(results.data[0]);

      if (state.uploadedHeaders.length < 2) {
        alert("CSV must have at least 2 columns (Timeline and Values).");
        return;
      }

      // If exactly 2 columns, map automatically
      if (state.uploadedHeaders.length === 2) {
        state.mappedColumns.x = state.uploadedHeaders[0];
        state.mappedColumns.y = state.uploadedHeaders[1];
        loadUploadedData();
      } else {
        // Show Column Mapper Modal
        openMappingModal();
      }
    },
    error: function(err) {
      alert("Error parsing CSV: " + err.message);
    }
  });
}

function openMappingModal() {
  const modal = document.getElementById('mapping-modal');
  const selectX = document.getElementById('map-date-col');
  const selectY = document.getElementById('map-value-col');

  selectX.innerHTML = '';
  selectY.innerHTML = '';

  state.uploadedHeaders.forEach((header, idx) => {
    const optX = document.createElement('option');
    optX.value = header;
    optX.textContent = header;
    selectX.appendChild(optX);

    const optY = document.createElement('option');
    optY.value = header;
    optY.textContent = header;
    // Suggest first numerical or second column by default
    if (idx === 1) optY.selected = true;
    selectY.appendChild(optY);
  });

  modal.classList.add('active');
}

function closeMappingModal() {
  document.getElementById('mapping-modal').classList.remove('active');
}

function applyUploadedMapping() {
  state.mappedColumns.x = document.getElementById('map-date-col').value;
  state.mappedColumns.y = document.getElementById('map-value-col').value;

  closeMappingModal();
  loadUploadedData();
}

function loadUploadedData() {
  const mapped = [];
  
  state.uploadedCsvData.forEach(row => {
    let xVal = row[state.mappedColumns.x];
    let yVal = row[state.mappedColumns.y];

    // Clean yVal to ensure it is numerical or null
    if (typeof yVal === 'string') {
      yVal = parseFloat(yVal.replace(/[$,\s]/g, ''));
    }
    
    if (isNaN(yVal)) {
      yVal = null;
    }

    if (xVal !== undefined && xVal !== null) {
      mapped.push({
        x: String(xVal),
        y: yVal
      });
    }
  });

  // Sort chronological based on timestamps or numeric indexes
  mapped.sort((a, b) => {
    const parseA = Date.parse(a.x);
    const parseB = Date.parse(b.x);
    if (!isNaN(parseA) && !isNaN(parseB)) {
      return parseA - parseB;
    }
    // Fallback: alphabetic
    return String(a.x).localeCompare(String(b.x));
  });

  // Reset preset button states
  document.querySelectorAll('.preset-card').forEach(card => card.classList.remove('active'));

  state.rawData = mapped;
  state.activePreset = 'uploaded_custom';

  // Run pipeline
  applyPreprocessing();
  
  // Transition to dashboard to view results
  switchTab('dashboard');
}

// ==========================================
// FORECAST EXPORTER (DOWNLOAD CSV)
// ==========================================
function downloadForecastCSV() {
  if (state.forecastData.length === 0) return;

  let csvContent = "data:text/csv;charset=utf-8,";
  csvContent += "Projected Timeline,Predicted Value,Confidence Lower Limit,Confidence Upper Limit\n";

  state.forecastData.forEach(row => {
    csvContent += `"${row.x}",${row.y},${row.lower},${row.upper}\n`;
  });

  const encodedUri = encodeURI(csvContent);
  const link = document.createElement("a");
  link.setAttribute("href", encodedUri);
  link.setAttribute("download", `forecast_export_${state.activePreset}.csv`);
  document.body.appendChild(link); // Required for FF

  link.click();
  document.body.removeChild(link);
}

// ==========================================
// ACADEMY INTERACTIVE SIMULATION
// ==========================================
function switchAcademyTab(tabId) {
  // Update Tab buttons
  document.querySelectorAll('.academy-tab-btn').forEach(btn => {
    if (btn.getAttribute('onclick').includes(tabId)) {
      btn.classList.add('active');
    } else {
      btn.classList.remove('active');
    }
  });

  // Update Content Panes
  document.querySelectorAll('.academy-content-pane').forEach(pane => {
    if (pane.getAttribute('id') === `academy-${tabId}`) {
      pane.classList.add('active');
    } else {
      pane.classList.remove('active');
    }
  });

  if (tabId === 'regression') {
    setTimeout(drawMathSimulation, 100);
  }
}

function drawMathSimulation() {
  const canvas = document.getElementById('simCanvas');
  if (!canvas) return;

  const m = parseFloat(document.getElementById('sim-m').value);
  const c = parseFloat(document.getElementById('sim-c').value);

  // Generate points
  const points = [];
  const labels = [];
  for (let t = 0; t <= 10; t++) {
    labels.push(`t=${t}`);
    points.push(m * t + c);
  }

  // Update formula label
  const formulaLabel = document.getElementById('sim-formula');
  if (formulaLabel) {
    const sign = c >= 0 ? '+' : '-';
    formulaLabel.textContent = `y = ${m.toFixed(2)} * t ${sign} ${Math.abs(c).toFixed(2)}`;
  }

  const isDark = state.theme === 'dark';
  const gridColor = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.08)';
  const textColor = isDark ? '#9ca3af' : '#475569';

  if (simChartInstance) {
    simChartInstance.destroy();
  }

  simChartInstance = new Chart(canvas, {
    type: 'line',
    data: {
      labels: labels,
      datasets: [{
        label: 'Math Line',
        data: points,
        borderColor: '#6366f1',
        backgroundColor: 'rgba(99, 102, 241, 0.1)',
        borderWidth: 3,
        fill: true,
        tension: 0.05
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: {
          grid: { color: gridColor },
          ticks: { color: textColor, font: { family: 'Outfit', size: 10 } }
        },
        y: {
          min: -20,
          max: 80,
          grid: { color: gridColor },
          ticks: { color: textColor, font: { family: 'Outfit', size: 10 } }
        }
      },
      plugins: {
        legend: { display: false }
      }
    }
  });
}
