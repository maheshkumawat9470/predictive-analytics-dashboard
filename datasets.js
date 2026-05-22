// Curated time-series datasets for predictive analytics
window.PRESET_DATASETS = {
  saas_revenue: {
    name: "SaaS Monthly Recurring Revenue (3 Years)",
    description: "Steady exponential growth in MRR with minor seasonal dips in December and summer months. Perfect for showing exponential regression and Holt-Winters forecasting.",
    xAxisLabel: "Month",
    yAxisLabel: "MRR ($)",
    data: (function() {
      const data = [];
      const start = new Date(2023, 0, 1);
      const baseMRR = 10000;
      const monthlyGrowthRate = 0.045; // ~4.5% monthly growth
      
      for (let i = 0; i < 36; i++) {
        const date = new Date(start);
        date.setMonth(start.getMonth() + i);
        const monthStr = date.toISOString().slice(0, 7); // YYYY-MM
        
        // Exponential growth with seasonality (dips in July/August and December)
        const monthIndex = date.getMonth();
        let seasonality = 1.0;
        if (monthIndex === 6 || monthIndex === 7) seasonality = 0.96; // Summer slow down
        if (monthIndex === 11) seasonality = 0.94; // December holidays dip
        if (monthIndex === 0 || monthIndex === 1) seasonality = 1.03; // New Year surge
        
        // Random noise +/- 2%
        const noise = 1 + (Math.random() * 0.04 - 0.02);
        
        const value = Math.round(baseMRR * Math.pow(1 + monthlyGrowthRate, i) * seasonality * noise);
        data.push({ x: monthStr, y: value });
      }
      return data;
    })()
  },
  
  stock_price: {
    name: "Tech Stock Price (1 Year Daily)",
    description: "Highly volatile daily stock prices showing a general upward trend with random walks. Great for testing moving averages and polynomial trends.",
    xAxisLabel: "Date",
    yAxisLabel: "Stock Price ($)",
    data: (function() {
      const data = [];
      let price = 150.0;
      const start = new Date(2025, 0, 1);
      
      for (let i = 0; i < 260; i++) {
        const date = new Date(start);
        // Add only business days (skip Saturday/Sunday)
        let addedDays = 0;
        let daysToShift = 0;
        while (addedDays < i) {
          daysToShift++;
          const checkDate = new Date(start);
          checkDate.setDate(start.getDate() + daysToShift);
          if (checkDate.getDay() !== 0 && checkDate.getDay() !== 6) {
            addedDays++;
          }
        }
        date.setDate(start.getDate() + daysToShift);
        const dateStr = date.toISOString().slice(0, 10); // YYYY-MM-DD
        
        // Random walk with drift
        const dailyReturn = 0.0008; // Small positive drift
        const volatility = 0.015; // 1.5% daily volatility
        const rand = (Math.random() + Math.random() + Math.random() - 1.5) / 1.5; // Approx normal distribution
        
        price = price * (1 + dailyReturn + rand * volatility);
        
        // Occasional market shocks (e.g. earnings reports)
        if (i === 65) price *= 1.08; // Q1 earnings surge
        if (i === 130) price *= 0.94; // Sector rotation drop
        if (i === 195) price *= 1.05; // Q3 earnings surge
        
        data.push({ x: dateStr, y: parseFloat(price.toFixed(2)) });
      }
      return data;
    })()
  },
  
  daily_temp: {
    name: "Metropolitan Daily Temperature (2 Years)",
    description: "Highly seasonal daily temperature logs illustrating classic annual cycles. Ideal for verifying seasonal components and Holt-Winters forecasting.",
    xAxisLabel: "Date",
    yAxisLabel: "Avg Temp (°C)",
    data: (function() {
      const data = [];
      const start = new Date(2024, 0, 1);
      
      for (let i = 0; i < 730; i++) {
        const date = new Date(start);
        date.setDate(start.getDate() + i);
        const dateStr = date.toISOString().slice(0, 10);
        
        // Sinusoidal seasonal wave peaking in July (around day 190)
        // Shift cosine wave so it peaks around day 190 (July)
        // Day 0 is Jan 1, which is cold (around 5 deg). Jul 15 is around day 196 (around 28 deg)
        const angle = (2 * Math.PI * (i - 196)) / 365.25;
        const baseTemp = 16.5; // Mean annual temp
        const amplitude = 11.5; // Seasonal variation range: 5°C to 28°C
        
        // Random temperature fluctuation +/- 3°C
        const noise = (Math.random() - 0.5) * 6;
        
        // Climate drift (small global warming trend +0.5°C over 2 years)
        const drift = (i / 730) * 0.5;
        
        const temp = parseFloat((baseTemp + amplitude * Math.cos(angle) + noise + drift).toFixed(1));
        data.push({ x: dateStr, y: temp });
      }
      return data;
    })()
  },
  
  ecommerce_orders: {
    name: "E-Commerce Daily Orders (6 Months)",
    description: "Daily retail order volumes showing strong weekly seasonality (low on weekends, peak mid-week) and a steady upward trend. Great for testing multi-variable seasonality.",
    xAxisLabel: "Date",
    yAxisLabel: "Number of Orders",
    data: (function() {
      const data = [];
      const start = new Date(2025, 6, 1); // July 1, 2025
      const baseOrders = 250;
      
      for (let i = 0; i < 184; i++) {
        const date = new Date(start);
        date.setDate(start.getDate() + i);
        const dateStr = date.toISOString().slice(0, 10);
        
        // Growth trend (+0.8 orders per day)
        const trend = i * 0.9;
        
        // Weekly seasonality: 0 = Sun, 1 = Mon, ..., 6 = Sat
        // Peaks on Tuesday/Wednesday, lowest on Saturday
        const dayOfWeek = date.getDay();
        let weeklyFactor = 1.0;
        switch(dayOfWeek) {
          case 0: weeklyFactor = 0.85; break; // Sunday
          case 1: weeklyFactor = 1.15; break; // Monday surge
          case 2: weeklyFactor = 1.25; break; // Tuesday peak
          case 3: weeklyFactor = 1.20; break; // Wednesday
          case 4: weeklyFactor = 1.05; break; // Thursday
          case 5: weeklyFactor = 0.90; break; // Friday
          case 6: weeklyFactor = 0.65; break; // Saturday bottom
        }
        
        // Random daily variance +/- 8%
        const noise = 1 + (Math.random() * 0.16 - 0.08);
        
        // Black Friday surge (around late November, say day 145)
        let holidayPromo = 1.0;
        if (i >= 143 && i <= 147) {
          // Black Friday weekend spike
          holidayPromo = 2.2 - (Math.abs(i - 145) * 0.3); // High peak on day 145
        }
        
        const value = Math.max(10, Math.round((baseOrders + trend) * weeklyFactor * noise * holidayPromo));
        data.push({ x: dateStr, y: value });
      }
      return data;
    })()
  }
};
