// Advanced Mathematical Models and Data Preprocessing Library for Predictive Analytics

window.AnalyticsEngine = {
  // ==========================================
  // DATA PREPROCESSING UTILITIES
  // ==========================================
  
  /**
   * Imputes missing values in y-coordinates of time-series data.
   * @param {Array<{x: any, y: number|null}>} data - Chronological data
   * @param {string} method - 'mean' | 'median' | 'forward_fill' | 'drop'
   * @returns {Array<{x: any, y: number}>} - Cleaned data
   */
  imputeMissingValues(data, method) {
    // Separate valid numerical values to compute stats
    const validValues = data
      .map(d => d.y)
      .filter(y => y !== null && y !== undefined && !isNaN(y));
      
    if (validValues.length === 0) return data.map(d => ({ ...d, y: 0 }));

    let mean = 0;
    let median = 0;

    if (method === 'mean') {
      mean = validValues.reduce((sum, v) => sum + v, 0) / validValues.length;
    } else if (method === 'median') {
      const sorted = [...validValues].sort((a, b) => a - b);
      const mid = Math.floor(sorted.length / 2);
      median = sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
    }

    const cleaned = [];
    let lastValid = validValues[0] || 0; // Fallback for forward fill if first element is null

    for (let i = 0; i < data.length; i++) {
      const item = data[i];
      const val = item.y;
      
      if (val === null || val === undefined || isNaN(val)) {
        if (method === 'drop') {
          continue; // Skip this data point
        }
        let imputedVal = 0;
        if (method === 'mean') {
          imputedVal = mean;
        } else if (method === 'median') {
          imputedVal = median;
        } else if (method === 'forward_fill') {
          imputedVal = lastValid;
        }
        cleaned.push({ x: item.x, y: parseFloat(imputedVal.toFixed(4)) });
      } else {
        lastValid = val;
        cleaned.push({ x: item.x, y: val });
      }
    }
    
    return cleaned;
  },

  /**
   * Detects and filters outliers based on standard deviation (Z-score).
   * @param {Array<{x: any, y: number}>} data
   * @param {number} threshold - Z-Score threshold (e.g. 2.5, 3.0)
   * @param {string} action - 'remove' | 'clip'
   * @returns {Array<{x: any, y: number}>}
   */
  handleOutliers(data, threshold, action) {
    const yValues = data.map(d => d.y);
    const n = yValues.length;
    if (n === 0) return data;
    
    const mean = yValues.reduce((sum, v) => sum + v, 0) / n;
    const variance = yValues.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / n;
    const stdDev = Math.sqrt(variance);

    if (stdDev === 0) return data;

    const cleaned = [];
    for (let i = 0; i < data.length; i++) {
      const item = data[i];
      const zScore = Math.abs(item.y - mean) / stdDev;
      
      if (zScore > threshold) {
        if (action === 'remove') {
          continue; // skip
        } else if (action === 'clip') {
          // Clip value to threshold limit
          const sign = item.y > mean ? 1 : -1;
          const clippedVal = mean + sign * threshold * stdDev;
          cleaned.push({ x: item.x, y: parseFloat(clippedVal.toFixed(4)) });
        }
      } else {
        cleaned.push({ ...item });
      }
    }
    
    return cleaned;
  },

  /**
   * Scales datasets to normal distributions or 0-1 bounds.
   * @param {Array<{x: any, y: number}>} data
   * @param {string} method - 'minmax' | 'standardize' | 'none'
   * @returns {{scaledData: Array<{x: any, y: number}>, restoreFn: Function}}
   */
  scaleData(data, method) {
    const yValues = data.map(d => d.y);
    if (yValues.length === 0) {
      return { scaledData: data, restoreFn: (val) => val };
    }

    const min = Math.min(...yValues);
    const max = Math.max(...yValues);
    const range = max - min;
    
    const mean = yValues.reduce((s, v) => s + v, 0) / yValues.length;
    const variance = yValues.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / yValues.length;
    const stdDev = Math.sqrt(variance) || 1;

    let scaledData = [];
    let restoreFn = (val) => val;

    if (method === 'minmax') {
      if (range === 0) {
        scaledData = data.map(d => ({ x: d.x, y: 0.5 }));
        restoreFn = (val) => min;
      } else {
        scaledData = data.map(d => ({ x: d.x, y: (d.y - min) / range }));
        restoreFn = (val) => val * range + min;
      }
    } else if (method === 'standardize') {
      scaledData = data.map(d => ({ x: d.x, y: (d.y - mean) / stdDev }));
      restoreFn = (val) => val * stdDev + mean;
    } else {
      scaledData = data.map(d => ({ ...d }));
    }

    return { scaledData, restoreFn };
  },

  // ==========================================
  // REGRESSION MODELS
  // ==========================================

  /**
   * Fits a Linear Regression model: y = m*t + c
   */
  fitLinearRegression(trainData) {
    const n = trainData.length;
    let sumT = 0, sumY = 0, sumTY = 0, sumT2 = 0;
    
    for (let t = 0; t < n; t++) {
      const y = trainData[t].y;
      sumT += t;
      sumY += y;
      sumTY += t * y;
      sumT2 += t * t;
    }
    
    const denominator = n * sumT2 - sumT * sumT;
    let slope = 0;
    let intercept = 0;
    
    if (denominator !== 0) {
      slope = (n * sumTY - sumT * sumY) / denominator;
      intercept = (sumY - slope * sumT) / n;
    } else {
      intercept = sumY / n;
    }
    
    return {
      predict: (t) => slope * t + intercept,
      summary: `y = ${slope.toFixed(4)} * t + ${intercept.toFixed(4)}`,
      name: "Linear Regression"
    };
  },

  /**
   * Fits a Polynomial Regression model of degree d: y = a_d * t^d + ... + a_1 * t + a_0
   */
  fitPolynomialRegression(trainData, degree) {
    const n = trainData.length;
    const d = Math.min(degree, n - 1); // Degree cannot exceed data size - 1
    
    // Construct design matrices M and V for Normal Equations: (T^T * T) * A = T^T * Y
    const M = Array.from({ length: d + 1 }, () => new Array(d + 1).fill(0));
    const V = new Array(d + 1).fill(0);
    
    for (let row = 0; row <= d; row++) {
      for (let col = 0; col <= d; col++) {
        let sumXPower = 0;
        for (let i = 0; i < n; i++) {
          sumXPower += Math.pow(i, row + col);
        }
        M[row][col] = sumXPower;
      }
      
      let sumYTimesXPower = 0;
      for (let i = 0; i < n; i++) {
        sumYTimesXPower += trainData[i].y * Math.pow(i, row);
      }
      V[row] = sumYTimesXPower;
    }
    
    // Solve linear equations system using Gaussian Elimination
    const coeffs = this.solveLinearSystem(M, V);
    
    return {
      predict: (t) => {
        let result = 0;
        for (let power = 0; power <= d; power++) {
          result += coeffs[power] * Math.pow(t, power);
        }
        return result;
      },
      summary: coeffs.map((c, i) => `${c.toFixed(4)} * t^${i}`).reverse().join(" + "),
      name: `Polynomial Regression (Degree ${d})`
    };
  },

  /**
   * Fits Exponential Regression: y = A * e^(B * t)  ->  ln(y) = ln(A) + B * t
   */
  fitExponentialRegression(trainData) {
    const n = trainData.length;
    
    // We can only fit if values are positive. If not, shift them up temporarily
    const yValues = trainData.map(d => d.y);
    const minVal = Math.min(...yValues);
    const shift = minVal <= 0 ? Math.abs(minVal) + 1 : 0;
    
    let sumT = 0, sumLnY = 0, sumTLnY = 0, sumT2 = 0;
    
    for (let t = 0; t < n; t++) {
      const yShifted = trainData[t].y + shift;
      const lnY = Math.log(yShifted > 0 ? yShifted : 1e-5);
      sumT += t;
      sumLnY += lnY;
      sumTLnY += t * lnY;
      sumT2 += t * t;
    }
    
    const denominator = n * sumT2 - sumT * sumT;
    let b = 0;
    let lnA = 0;
    
    if (denominator !== 0) {
      b = (n * sumTLnY - sumT * sumLnY) / denominator;
      lnA = (sumLnY - b * sumT) / n;
    } else {
      lnA = sumLnY / n;
    }
    
    const A = Math.exp(lnA);
    
    return {
      predict: (t) => {
        const val = A * Math.exp(b * t) - shift;
        return val;
      },
      summary: `y = ${A.toFixed(4)} * e^(${b.toFixed(4)} * t)${shift !== 0 ? ` - ${shift}` : ""}`,
      name: "Exponential Regression"
    };
  },

  // Helper method for solving linear systems
  solveLinearSystem(M, V) {
    const n = V.length;
    const A = [];
    for (let i = 0; i < n; i++) {
      A.push([...M[i], V[i]]);
    }
    
    for (let i = 0; i < n; i++) {
      let maxEl = Math.abs(A[i][i]);
      let maxRow = i;
      for (let k = i + 1; k < n; k++) {
        if (Math.abs(A[k][i]) > maxEl) {
          maxEl = Math.abs(A[k][i]);
          maxRow = k;
        }
      }
      
      // Swap rows
      const tmp = A[maxRow];
      A[maxRow] = A[i];
      A[i] = tmp;
      
      if (Math.abs(A[i][i]) < 1e-10) {
        // Singular matrix, pad with micro-values to avoid division by zero
        A[i][i] = 1e-10;
      }
      
      for (let k = i + 1; k < n; k++) {
        const c = -A[k][i] / A[i][i];
        for (let j = i; j <= n; j++) {
          if (i === j) {
            A[k][j] = 0;
          } else {
            A[k][j] += c * A[i][j];
          }
        }
      }
    }
    
    const x = new Array(n).fill(0);
    for (let i = n - 1; i >= 0; i--) {
      x[i] = A[i][n] / A[i][i];
      for (let k = i - 1; k >= 0; k--) {
        A[k][n] -= A[k][i] * x[i];
      }
    }
    return x;
  },

  // ==========================================
  // TIME SERIES SMOOTHING & FORECASTING
  // ==========================================

  /**
   * Simple Moving Average (SMA)
   */
  fitSMA(trainData, windowSize) {
    const n = trainData.length;
    const k = Math.max(1, Math.min(windowSize, n));
    const fitted = [];
    
    // Fit training points
    for (let t = 0; t < n; t++) {
      let sum = 0;
      let count = 0;
      for (let j = Math.max(0, t - k + 1); j <= t; j++) {
        sum += trainData[j].y;
        count++;
      }
      fitted.push(sum / count);
    }
    
    const lastSMA = fitted[n - 1] || 0;
    
    return {
      predict: (t) => {
        if (t < n) return fitted[t];
        return lastSMA; // Future forecast is flat at the last SMA value
      },
      summary: `SMA (window = ${k}). Last value: ${lastSMA.toFixed(2)}`,
      name: "Simple Moving Average"
    };
  },

  /**
   * Exponential Moving Average (EMA)
   */
  fitEMA(trainData, alpha) {
    const n = trainData.length;
    const a = Math.max(0.001, Math.min(alpha, 1.0));
    const fitted = [];
    
    if (n > 0) {
      fitted.push(trainData[0].y); // Initial value is Y_0
      for (let t = 1; t < n; t++) {
        const emaVal = a * trainData[t].y + (1 - a) * fitted[t - 1];
        fitted.push(emaVal);
      }
    }
    
    const lastEMA = fitted[n - 1] || 0;
    
    return {
      predict: (t) => {
        if (t < n) return fitted[t];
        return lastEMA; // Future forecast is flat at the last EMA value
      },
      summary: `EMA (alpha = ${a.toFixed(2)}). Last value: ${lastEMA.toFixed(2)}`,
      name: "Exponential Moving Average"
    };
  },

  /**
   * Holt-Winters Triple Exponential Smoothing (Additive model)
   * Handles level, trend, and seasonal components.
   */
  fitHoltWinters(trainData, period, alpha, beta, gamma) {
    const Y = trainData.map(d => d.y);
    const N = Y.length;
    const L = Math.max(2, Math.min(period, Math.floor(N / 2)));
    
    const a = Math.max(0.001, Math.min(alpha, 0.999));
    const b = Math.max(0.001, Math.min(beta, 0.999));
    const g = Math.max(0.001, Math.min(gamma, 0.999));
    
    // Initial Level (Average of first seasonal period)
    let sumL = 0;
    for (let i = 0; i < L; i++) {
      sumL += Y[i];
    }
    const L_init = sumL / L;
    
    // Initial Trend (Average difference of seasonal periods)
    let sumT = 0;
    const numCycles = Math.min(3, Math.floor(N / L));
    if (numCycles >= 2) {
      for (let i = 0; i < L; i++) {
        sumT += (Y[i + L] - Y[i]) / L;
      }
      sumT /= L;
    } else {
      // Fallback if not enough cycles
      sumT = (Y[L - 1] - Y[0]) / (L - 1 || 1);
    }
    const T_init = sumT;
    
    // Initial Seasonals (Y_i - Level)
    const S = new Array(N + 120).fill(0);
    for (let i = 0; i < L; i++) {
      S[i] = Y[i] - L_init;
    }
    
    const level = new Array(N).fill(0);
    const trend = new Array(N).fill(0);
    
    level[0] = L_init;
    trend[0] = T_init;
    
    const fitted = new Array(N).fill(0);
    fitted[0] = Y[0]; // first fitted is actual
    
    // Recurrence relations
    for (let t = 1; t < N; t++) {
      const y = Y[t];
      const s_prev = t >= L ? S[t - L] : S[t % L];
      
      // Level
      level[t] = a * (y - s_prev) + (1 - a) * (level[t - 1] + trend[t - 1]);
      
      // Trend
      trend[t] = b * (level[t] - level[t - 1]) + (1 - b) * trend[t - 1];
      
      // Seasonal
      S[t] = g * (y - level[t]) + (1 - g) * s_prev;
      
      // Fitted value for step t is based on previous step calculations
      fitted[t] = level[t - 1] + trend[t - 1] + (t >= L ? S[t - L] : S[t % L]);
    }
    
    // Store states for forecasting
    const lastLevel = level[N - 1];
    const lastTrend = trend[N - 1];
    
    // Copy seasonal factors for forecast
    for (let i = 0; i < 120; i++) {
      const t = N + i;
      S[t] = S[t - L];
    }
    
    return {
      predict: (t) => {
        if (t < N) {
          return fitted[t];
        } else {
          const h = t - N + 1;
          const seasonalIdx = N - L + ((h - 1) % L);
          return lastLevel + h * lastTrend + S[seasonalIdx];
        }
      },
      summary: `Holt-Winters (p=${L}, α=${a.toFixed(2)}, β=${b.toFixed(2)}, γ=${g.toFixed(2)}). Final trend: ${lastTrend.toFixed(2)}/step`,
      name: "Holt-Winters Triple Exponential Smoothing"
    };
  },

  // ==========================================
  // METRICS & EVALUATION ENGINE
  // ==========================================

  /**
   * Computes evaluation metrics
   */
  calculateMetrics(actual, predicted) {
    const n = actual.length;
    if (n === 0 || n !== predicted.length) {
      return { r2: 0, mae: 0, rmse: 0, mape: 0, count: 0 };
    }
    
    let sumAbsoluteError = 0;
    let sumSquaredError = 0;
    let sumAbsolutePercentageError = 0;
    let actualSum = 0;
    
    for (let i = 0; i < n; i++) {
      const act = actual[i];
      const pred = predicted[i];
      const error = act - pred;
      
      sumAbsoluteError += Math.abs(error);
      sumSquaredError += error * error;
      
      if (act !== 0) {
        sumAbsolutePercentageError += Math.abs(error / act);
      }
      actualSum += act;
    }
    
    const actualMean = actualSum / n;
    
    let sumVariance = 0;
    for (let i = 0; i < n; i++) {
      sumVariance += Math.pow(actual[i] - actualMean, 2);
    }
    
    const mae = sumAbsoluteError / n;
    const rmse = Math.sqrt(sumSquaredError / n);
    const mape = (sumAbsolutePercentageError / n) * 100;
    const r2 = sumVariance === 0 ? 0 : 1 - (sumSquaredError / sumVariance);
    
    return {
      r2: parseFloat(r2.toFixed(4)),
      mae: parseFloat(mae.toFixed(4)),
      rmse: parseFloat(rmse.toFixed(4)),
      mape: parseFloat(mape.toFixed(2)),
      count: n
    };
  },

  /**
   * Generates confidence interval limits based on training residuals
   */
  estimateConfidenceBands(residuals, forecastLength, criticalValue = 1.96) {
    // criticalValue = 1.96 for ~95% confidence interval
    const n = residuals.length;
    if (n === 0) return Array.from({ length: forecastLength }, () => 0);
    
    const sumSqResiduals = residuals.reduce((s, r) => s + r * r, 0);
    const standardError = Math.sqrt(sumSqResiduals / (n - 2 || 1));
    
    const bands = [];
    for (let h = 1; h <= forecastLength; h++) {
      // Uncertainty increases over time: standardError * sqrt(1 + h * driftFactor)
      const factor = Math.sqrt(1 + (h - 1) * 0.1);
      bands.push(criticalValue * standardError * factor);
    }
    return bands;
  }
};
