(() => {
  "use strict";

  const PRESETS = {
    ny: {
      id: "ny",
      name: "NEW YORK",
      lat: 40.7128,
      lon: -74.0060,
      utcOffsetHours: -5,
      isCelsius: false,
      is24Hour: false,
      windMode: "mph"
    },
    caracas: {
      id: "caracas",
      name: "CARACAS",
      lat: 10.4806,
      lon: -66.9036,
      utcOffsetHours: -4,
      isCelsius: true,
      is24Hour: true,
      windMode: "kph"
    },
    paris: {
      id: "paris",
      name: "PARIS",
      lat: 48.8566,
      lon: 2.3522,
      utcOffsetHours: 1,
      isCelsius: true,
      is24Hour: true,
      windMode: "kph"
    },
    capetown: {
      id: "capetown",
      name: "CAPE TOWN",
      lat: -33.9249,
      lon: 18.4241,
      utcOffsetHours: 2,
      isCelsius: true,
      is24Hour: true,
      windMode: "kph"
    },
    tokyo: {
      id: "tokyo",
      name: "TOKYO",
      lat: 35.6762,
      lon: 139.6503,
      utcOffsetHours: 9,
      isCelsius: true,
      is24Hour: true,
      windMode: "ms"
    },
    sydney: {
      id: "sydney",
      name: "SYDNEY",
      lat: -33.8688,
      lon: 151.2093,
      utcOffsetHours: 11,
      isCelsius: true,
      is24Hour: true,
      windMode: "kph"
    }
  };

  const ICON_FILES = [
    "clear-day",
    "clear-night",
    "partly-cloudy-day",
    "partly-cloudy-night",
    "cloudy",
    "rain",
    "snow",
    "thunderstorms"
  ];

  const dom = {
    body: document.body,
    brandTagline: document.getElementById("brand-tagline"),
    iphoneShell: document.getElementById("iphone-shell"),
    iphoneScreen: document.getElementById("iphone-screen"),
    orbitApp: document.getElementById("orbit-app"),
    noiseCanvas: document.getElementById("orbit-noise-canvas"),
    statusTime: document.getElementById("orbit-status-time"),
    pageDaily: document.getElementById("orbit-page-daily"),
    pageWeekly: document.getElementById("orbit-page-weekly"),
    dailyCityLabel: document.getElementById("daily-city-label"),
    dailyClockStr: document.getElementById("daily-clock-str"),
    dailyOffsetStr: document.getElementById("daily-offset-str"),
    weeklyCityLabel: document.getElementById("weekly-city-label"),
    weeklyDayStr: document.getElementById("weekly-day-str"),
    weeklyOffsetStr: document.getElementById("weekly-offset-str"),
    solarCanvas: document.getElementById("solar-dial-canvas"),
    waveCanvas: document.getElementById("wave-canvas"),
    domeCanvas: document.getElementById("dome-canvas"),
    tempNum: document.getElementById("orbit-temp-num"),
    tempDeg: document.getElementById("orbit-temp-deg"),
    feelsRow: document.getElementById("orbit-feels"),
    knobWind: document.getElementById("knob-wind"),
    knobRain: document.getElementById("knob-rain"),
    knobUv: document.getElementById("knob-uv"),
    knobHum: document.getElementById("knob-hum"),
    valWind: document.getElementById("val-wind"),
    valRain: document.getElementById("val-rain"),
    valUv: document.getElementById("val-uv"),
    valHum: document.getElementById("val-hum"),
    unitWind: document.getElementById("unit-wind"),
    dialCenterTap: document.getElementById("dial-center-tap"),
    domeCenterTap: document.getElementById("dome-center-tap"),
    domeWeatherGlyph: document.getElementById("dome-weather-glyph"),
    tickerWrap: document.getElementById("ticker-wrap"),
    tickerTrack: document.getElementById("ticker-track"),
    pageDotsBtn: document.getElementById("page-dots-btn"),
    dotDaily: document.getElementById("dot-daily"),
    dotWeekly: document.getElementById("dot-weekly"),
    cityPill: document.querySelector(".city-pill"),
    cityBtns: Array.from(document.querySelectorAll(".city-btn[data-city]")),
    beats: Array.from(document.querySelectorAll(".manifesto-beat"))
  };

  const state = {
    activeCityKey: "ny",
    locationName: "NEW YORK",
    isCelsius: false,
    is24Hour: false,
    windMode: "mph",
    activePage: 0, // 0 = Solar Dial, 1 = 5-Day Moon Dome
    lockedWeeklyDark: false,

    // Target and smoothed scrub positions
    targetHoursOffset: 0, // 0..23 on Page 1
    displayHoursOffset: 0,
    targetDayIndex: 0, // 0..4 on Page 2
    displayDayIndex: 0,
    domeSelectedIndex: 0,
    isDraggingDial: false,
    isDraggingDome: false,
    domeDidDrag: false,
    isDraggingTicker: false,
    tickerDidDrag: false,
    tickerDragStartX: 0,
    tickerDragStartDay: 0,
    dragLastAngle: 0,
    noiseDarkState: null,

    // Smooth ASCII slider positions (0..9)
    knobPos: { wind: 1, rain: 0, uv: 2, hum: 4 },

    // Smooth shortest-angle inner markers (sunrise, sunset, H, L)
    smoothAngles: {
      sunrise: null,
      sunset: null,
      high: null,
      low: null
    },

    // Active animated transition when switching between cities
    cityTrans: null,
    cityLabelTimer: null,
    isProgrammaticScroll: false,
    rainRevealProgress: 1,
    lastDialDayIdx: -1,
    dayRainPrevSlice: null,
    dayRainPrevNextHour: null,
    dayRainStartTime: null,
    prefersReducedMotion: false,
    staticRenderPending: false,
    rafId: null,

    // Weather datasets
    weather: null,
    prevWeather: null,
    cache: new Map(),
    inflight: new Map(),
    dialIconImages: { dark: {}, light: {} },
    svgCache: {}
  };

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function easeOutBack(t) {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  // Shortest-path angular interpolation matching ShortestAngleTween
  function lerpAngle(fromAng, toAng, t) {
    if (fromAng === null || fromAng === undefined) return toAng;
    let diff = (toAng - fromAng) % (Math.PI * 2);
    if (diff > Math.PI) diff -= Math.PI * 2;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return fromAng + diff * t;
  }

  function lerpRgb(c1, c2, t) {
    const k = clamp(t, 0, 1);
    return [
      Math.round(c1[0] + (c2[0] - c1[0]) * k),
      Math.round(c1[1] + (c2[1] - c1[1]) * k),
      Math.round(c1[2] + (c2[2] - c1[2]) * k)
    ];
  }

  function rgbStr(rgb) {
    return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
  }

  function relativeLuminance(rgb) {
    const lin = rgb.map((c) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  }

  // Exact match to weather_page.dart getAmbientColorForHour
  function getAmbientRgbForHour(hourToCheck, sunriseHour, sunsetHour, useGradient) {
    const nightColor = [0, 0, 0];
    const dayColor = [245, 245, 247];
    const h = ((hourToCheck % 24) + 24) % 24;

    if (!useGradient) {
      return h >= sunriseHour && h < sunsetHour ? dayColor : nightColor;
    }

    const halfTransition = 0.5;
    const sunriseColor = [180, 145, 200]; // #B491C8
    const sunsetColor = [229, 178, 153]; // #E5B299

    if (h > sunriseHour - 1.0 && h <= sunriseHour - halfTransition) {
      const t = (h - (sunriseHour - 1.0)) / halfTransition;
      return lerpRgb(nightColor, sunriseColor, t);
    }
    if (h > sunriseHour - halfTransition && h < sunriseHour) {
      const t = (h - (sunriseHour - halfTransition)) / halfTransition;
      return lerpRgb(sunriseColor, dayColor, t);
    }
    if (h > sunsetHour - 1.0 && h <= sunsetHour - halfTransition) {
      const t = (h - (sunsetHour - 1.0)) / halfTransition;
      return lerpRgb(dayColor, sunsetColor, t);
    }
    if (h > sunsetHour - halfTransition && h < sunsetHour) {
      const t = (h - (sunsetHour - halfTransition)) / halfTransition;
      return lerpRgb(sunsetColor, nightColor, t);
    }
    if (h >= sunriseHour && h <= sunsetHour - 1.0) {
      return dayColor;
    }
    return nightColor;
  }

  // Exact match to OrbitRainSignal.evaluate (lib/core/utils/orbit_telemetry_math.dart)
  function evaluateOrbitRainSignal(chancePct, amountMm) {
    const clampedChance = clamp(chancePct, 0, 100);
    const clampedAmount = Math.max(0, amountMm);
    const minChancePct = 25.0;
    const measurableMinChancePct = 15.0;
    const measurableMinAmountMm = 0.2;
    const maxReferenceAmountMm = 8.0;

    const visible =
      clampedChance >= minChancePct ||
      (clampedChance >= measurableMinChancePct && clampedAmount >= measurableMinAmountMm);
    if (!visible) {
      return { isVisible: false, heightFactor: 0, densityFactor: 0 };
    }

    const chanceFactor = clamp((clampedChance - minChancePct) / (100.0 - minChancePct), 0, 1);
    const amountNorm = clamp(clampedAmount / maxReferenceAmountMm, 0, 1);
    const intensityFactor = Math.sqrt(amountNorm);

    return {
      isVisible: true,
      heightFactor: clamp(0.20 + chanceFactor * 0.15 + intensityFactor * 0.65, 0, 1),
      densityFactor: clamp(0.15 + chanceFactor * 0.15 + intensityFactor * 0.70, 0, 1)
    };
  }

  // Exact match to WeatherKitRepository._calculateAstronomicalMoonPhase (Jean Meeus @ 20:00 local)
  function computeMoonPhase(dateObj, tzOffsetHours = 0) {
    const localEveningUtcMs = Date.UTC(
      dateObj.getUTCFullYear(),
      dateObj.getUTCMonth(),
      dateObj.getUTCDate(),
      20,
      0,
      0
    );
    const realUtcMs = localEveningUtcMs - Math.round(tzOffsetHours * 3600000);
    const jd = realUtcMs / 86400000.0 + 2440587.5;
    const t = (jd - 2451545.0) / 36525.0;

    const normDeg = (deg) => {
      let r = deg % 360.0;
      if (r < 0) r += 360.0;
      return r;
    };

    const d = normDeg(297.8501921 + 445267.1114034 * t - 0.0018819 * t * t);
    const m = normDeg(357.5291092 + 35999.0502909 * t - 0.0001536 * t * t);
    const mp = normDeg(134.9633964 + 477198.8675055 * t + 0.0087414 * t * t);

    const dRad = (d * Math.PI) / 180.0;
    const mRad = (m * Math.PI) / 180.0;
    const mpRad = (mp * Math.PI) / 180.0;

    const elong = normDeg(
      d +
        6.289 * Math.sin(mpRad) -
        2.100 * Math.sin(mRad) +
        1.274 * Math.sin(2.0 * dRad - mpRad) +
        0.658 * Math.sin(2.0 * dRad) -
        0.186 * Math.sin(mRad)
    );
    return clamp(elong / 360.0, 0.0, 0.999999);
  }

  function mapWmoToCondition(code) {
    if (code === 0 || code === 1) return "clear";
    if (code === 2) return "partly cloudy";
    if (code === 3 || code === 45 || code === 48) return "cloudy";
    if (code >= 95) return "thunderstorm";
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
    if (code >= 51 && code <= 82) return "rain";
    return "clear";
  }

  function mapConditionToIconKey(condition, isDay = true) {
    const c = (condition || "").toLowerCase();
    if (c.includes("thunder")) return "thunderstorms";
    if (c.includes("snow")) return "snow";
    if (c.includes("rain")) return "rain";
    if (c.includes("partly")) return isDay ? "partly-cloudy-day" : "partly-cloudy-night";
    if (c.includes("cloud")) return "cloudy";
    return isDay ? "clear-day" : "clear-night";
  }

  // Exact match to NoiseOverlay (lib/features/weather/presentation/widgets/noise_overlay.dart)
  function renderNoiseOverlay(isDark) {
    const canvas = dom.noiseCanvas;
    if (!canvas || state.noiseDarkState === isDark) return;
    state.noiseDarkState = isDark;

    const w = 390;
    const h = 847;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    const ctx = canvas.getContext("2d");
    const imgData = ctx.createImageData(w, h);
    const data = imgData.data;
    const val = isDark ? 255 : 0;
    const alpha = Math.round((isDark ? 0.045 : 0.035) * 255);
    const pointCount = Math.floor(w * h * 0.06);

    let seed = 42;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let i = 0; i < pointCount; i++) {
      const px = Math.floor(nextRand() * w);
      const py = Math.floor(nextRand() * h);
      const idx = (py * w + px) * 4;
      data[idx] = val;
      data[idx + 1] = val;
      data[idx + 2] = val;
      data[idx + 3] = alpha;
    }
    ctx.putImageData(imgData, 0, 0);
  }

  function buildSeedWeather() {
    const now = new Date();
    const nyNowStr = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).format(now);
    const parts = nyNowStr.split(":");
    const nowHour = parseInt(parts[0], 10) || 10;
    const nowMinute = parseInt(parts[1], 10) || 30;
    const hourly = [];
    for (let i = 0; i < 120; i++) {
      const h = i % 24;
      const dayShift = Math.floor(i / 24);
      const diurnal = Math.sin(((h - 8) / 24) * Math.PI * 2);
      const temp = Math.round(56 + diurnal * 11 - dayShift * 1.5);
      const feels = temp - 3;
      const uv = h >= 8 && h <= 16 ? Math.max(0, Math.round(Math.sin(((h - 7) / 10) * Math.PI) * 3)) : 0;
      const hum = Math.round(52 - diurnal * 14 + (dayShift === 1 ? 22 : 0));
      const windMph = Math.round(4 + Math.abs(Math.cos(i * 0.4)) * 5);
      hourly.push({
        hourOfDay: h,
        tempF: temp,
        feelsF: feels,
        precipChance: 0,
        precipMm: 0,
        uvIndex: uv,
        humidity: clamp(hum, 25, 96),
        windMph,
        condition: dayShift >= 1 ? "cloudy" : "clear"
      });
    }

    const daily = [];
    const baseUtc = new Date();
    for (let d = 0; d < 5; d++) {
      const dateObj = new Date(baseUtc.getTime() + d * 86400000);
      daily.push({
        dateObj,
        weekdayShort: ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"][dateObj.getDay()],
        weekdayLong: ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"][dateObj.getDay()],
        dayNum: dateObj.getDate(),
        sunriseHour: 6.8 + d * 0.02,
        sunsetHour: 16.57 - d * 0.02,
        maxTempF: 68 - d * 2,
        minTempF: 43 - d,
        precipChance: d === 2 ? 20 : 0,
        condition: d >= 1 ? "cloudy" : "clear",
        moonPhase: computeMoonPhase(dateObj, -5)
      });
    }

    return {
      nowHour,
      nowMinute,
      nowHourFloat: nowHour + nowMinute / 60,
      utcOffsetHours: -5,
      timezone: "America/New_York",
      hourly,
      daily
    };
  }

  function parseIsoLocalClock(isoStr) {
    const timePart = (isoStr || "").split("T")[1] || "12:00";
    const [hh, mm] = timePart.split(":");
    return {
      hour: parseInt(hh, 10) || 0,
      minute: parseInt(mm, 10) || 0
    };
  }

  function parseDateParts(isoDateStr) {
    const [y, m, d] = isoDateStr.split("-").map((n) => parseInt(n, 10));
    return new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  }

  async function fetchCityWeather(city) {
    const cacheKey = `${city.lat.toFixed(2)},${city.lon.toFixed(2)}`;
    if (state.cache.has(cacheKey)) {
      return state.cache.get(cacheKey);
    }
    if (state.inflight.has(cacheKey)) {
      return state.inflight.get(cacheKey);
    }

    const promise = (async () => {
      const url =
        `https://api.open-meteo.com/v1/forecast` +
        `?latitude=${city.lat}&longitude=${city.lon}` +
        `&current=temperature_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,relative_humidity_2m` +
        `&hourly=temperature_2m,apparent_temperature,precipitation_probability,precipitation,weather_code,wind_speed_10m,uv_index,relative_humidity_2m` +
        `&daily=sunrise,sunset,temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code` +
        `&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto&forecast_days=5`;

      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      const curClock = parseIsoLocalClock(data.current.time);
      const nowHour = curClock.hour;
      const nowMinute = curClock.minute;
      const h = data.hourly;

      const hourly = [];
      for (let i = 0; i < h.time.length; i++) {
        const clk = parseIsoLocalClock(h.time[i]);
        hourly.push({
          hourOfDay: clk.hour,
          tempF: h.temperature_2m[i],
          feelsF: h.apparent_temperature[i],
          precipChance: h.precipitation_probability[i] ?? 0,
          precipMm: h.precipitation[i] ?? 0,
          uvIndex: Math.round(h.uv_index[i] ?? 0),
          humidity: Math.round(h.relative_humidity_2m[i] ?? 50),
          windMph: Math.round(h.wind_speed_10m[i] ?? 0),
          condition: mapWmoToCondition(h.weather_code[i] ?? 0)
        });
      }

      if (hourly[nowHour]) {
        hourly[nowHour].tempF = data.current.temperature_2m;
        hourly[nowHour].feelsF = data.current.apparent_temperature;
        hourly[nowHour].windMph = Math.round(data.current.wind_speed_10m ?? hourly[nowHour].windMph);
        hourly[nowHour].humidity = Math.round(data.current.relative_humidity_2m ?? hourly[nowHour].humidity);
        hourly[nowHour].condition = mapWmoToCondition(data.current.weather_code ?? 0);
      }

      const utcOffsetHours = (data.utc_offset_seconds ?? (city.utcOffsetHours * 3600)) / 3600;
      const dObj = data.daily;
      const daily = [];
      const weekdaysShort = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
      const weekdaysLong = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];

      for (let i = 0; i < dObj.time.length; i++) {
        const dt = parseDateParts(dObj.time[i]);
        const sr = parseIsoLocalClock(dObj.sunrise[i]);
        const ss = parseIsoLocalClock(dObj.sunset[i]);
        let maxTempF = dObj.temperature_2m_max[i];
        let minTempF = dObj.temperature_2m_min[i];
        if (i === 0) {
          const todaySlice = hourly.slice(0, 24);
          for (const hr of todaySlice) {
            if (hr.tempF > maxTempF) maxTempF = hr.tempF;
            if (hr.tempF < minTempF) minTempF = hr.tempF;
          }
        }
        daily.push({
          dateObj: dt,
          weekdayShort: weekdaysShort[dt.getUTCDay()],
          weekdayLong: weekdaysLong[dt.getUTCDay()],
          dayNum: dt.getUTCDate(),
          sunriseHour: sr.hour + sr.minute / 60,
          sunsetHour: ss.hour + ss.minute / 60,
          maxTempF,
          minTempF,
          precipChance: dObj.precipitation_probability_max[i] ?? 0,
          condition: mapWmoToCondition(dObj.weather_code[i] ?? 0),
          moonPhase: computeMoonPhase(dt, utcOffsetHours)
        });
      }

      const parsed = {
        nowHour,
        nowMinute,
        nowHourFloat: nowHour + nowMinute / 60,
        utcOffsetHours,
        timezone: data.timezone || "UTC",
        hourly,
        daily
      };

      state.cache.set(cacheKey, parsed);
      return parsed;
    })();

    state.inflight.set(cacheKey, promise);
    try {
      return await promise;
    } finally {
      state.inflight.delete(cacheKey);
    }
  }

  async function preloadSvgAssets() {
    const tintable = [
      { key: "sunrise", url: "assets/sunrise-filled.svg" },
      { key: "sunset", url: "assets/clear-night-filled.svg" }
    ];

    await Promise.all(
      tintable.map(async ({ key, url }) => {
        try {
          const rawText = await (await fetch(url)).text();
          const text = /width=/i.test(rawText)
            ? rawText
            : rawText.replace("<svg ", '<svg width="64" height="64" ');
          for (const theme of ["light", "dark"]) {
            const color = theme === "dark" ? "#FFFFFF" : "#000000";
            const colored = text.replace(/currentColor/g, color);
            const blob = new Blob([colored], { type: "image/svg+xml" });
            const objUrl = URL.createObjectURL(blob);
            const img = new Image();
            await new Promise((resolve) => {
              img.onload = resolve;
              img.onerror = resolve;
              img.src = objUrl;
            });
            state.dialIconImages[theme][key] = img;
          }
        } catch (_) {
          // Ignore SVG preload failure gracefully
        }
      })
    );

    await Promise.all(
      ICON_FILES.map(async (name) => {
        try {
          state.svgCache[name] = await (await fetch(`assets/${name}.svg`)).text();
        } catch (_) {
          // Ignore icon failure gracefully
        }
      })
    );
  }

  function runBrandTaglineTypewriter() {
    if (!dom.brandTagline) return;
    const target = "an analog weather instrument";
    if (state.prefersReducedMotion) {
      dom.brandTagline.textContent = target;
      return;
    }
    let idx = 0;
    const step = () => {
      if (state.prefersReducedMotion) {
        dom.brandTagline.textContent = target;
        return;
      }
      idx += 1;
      dom.brandTagline.textContent = target.slice(0, idx);
      if (idx < target.length) {
        setTimeout(step, 34);
      }
    };
    setTimeout(step, 180);
  }

  function formatDisplayTemp(tempF, isCelsius) {
    const val = isCelsius ? ((tempF - 32) * 5) / 9 : tempF;
    return Math.round(val);
  }

  function formatTwoDigitTemp(tempF, isCelsius) {
    const v = formatDisplayTemp(tempF, isCelsius);
    const sign = v < 0 ? "-" : "";
    return `${sign}${String(Math.abs(v)).padStart(2, "0")}`;
  }

  function formatStatusClock(hour, minute, is24Hour) {
    const hNorm = ((Math.floor(hour) % 24) + 24) % 24;
    const mm = String(clamp(Math.floor(minute), 0, 59)).padStart(2, "0");
    if (is24Hour) {
      return `${String(hNorm).padStart(2, "0")}:${mm}`;
    }
    const h12 = hNorm === 0 ? 12 : hNorm > 12 ? hNorm - 12 : hNorm;
    return `${h12}:${mm}`;
  }

  // Exact match to OrbitL10n.formatHourLabel (lib/core/l10n/orbit_l10n.dart)
  function formatHourLabel(hourInt, is24Hour) {
    const h = ((hourInt % 24) + 24) % 24;
    if (is24Hour) {
      return `${String(h).padStart(2, "0")}:00`;
    }
    const suffix = h >= 12 ? "PM" : "AM";
    const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
    return `${h12} ${suffix}`;
  }

  function formatWind(windMph, windMode) {
    if (windMode === "ms") {
      return { value: Math.round(windMph * 0.44704), max: 20, unit: "m/s" };
    }
    if (windMode === "kph") {
      return { value: Math.round(windMph * 1.60934), max: 65, unit: "kph" };
    }
    return { value: Math.round(windMph), max: 40, unit: "mph" };
  }

  function getInterpolatedHourData(weather, continuousHour) {
    const list = weather.hourly;
    const maxIdx = list.length - 1;
    const safeH = clamp(continuousHour, 0, maxIdx);
    const idx0 = clamp(Math.floor(safeH), 0, maxIdx);
    const idx1 = clamp(idx0 + 1, 0, maxIdx);
    const frac = clamp(safeH - idx0, 0, 1);
    const a = list[idx0];
    const b = list[idx1];
    return {
      tempF: lerp(a.tempF, b.tempF, frac),
      feelsF: lerp(a.feelsF, b.feelsF, frac),
      precipChance: Math.round(lerp(a.precipChance, b.precipChance, frac)),
      precipMm: lerp(a.precipMm, b.precipMm, frac),
      uvIndex: Math.round(lerp(a.uvIndex, b.uvIndex, frac)),
      humidity: Math.round(lerp(a.humidity, b.humidity, frac)),
      windMph: lerp(a.windMph, b.windMph, frac),
      condition: frac < 0.5 ? a.condition : b.condition
    };
  }

  function computeDayHighLowHours(dayWeather, sunriseHour, sunsetHour, isCelsius) {
    let highHour = 14;
    let lowHour = 5;
    if (dayWeather && dayWeather.length > 0) {
      let maxTemp = -999;
      let minTemp = 999;
      for (const hr of dayWeather) {
        const disp = formatDisplayTemp(hr.tempF, isCelsius);
        if (disp >= maxTemp) {
          maxTemp = disp;
          highHour = hr.hourOfDay;
        }
        if (disp <= minTemp) {
          minTemp = disp;
          lowHour = hr.hourOfDay;
        }
      }
      if (Math.abs(highHour - lowHour) < 0.5) lowHour = (highHour + 12) % 24;
      if (Math.abs(highHour - sunriseHour) < 1.0) highHour += 1.2;
      if (Math.abs(highHour - sunsetHour) < 1.0) highHour -= 1.2;
      if (Math.abs(lowHour - sunriseHour) < 1.0) lowHour -= 1.2;
      if (Math.abs(lowHour - sunsetHour) < 1.0) lowHour += 1.2;
    }
    return { highHour, lowHour };
  }

  function syncPhoneScale() {
    const rect = dom.iphoneScreen.getBoundingClientRect();
    if (rect.width > 0) {
      const scale = rect.width / 390;
      dom.orbitApp.style.transform = `scale(${scale.toFixed(5)})`;
    }
  }

  // Paint Page 1: CircularDialWidget (matching circular_dial_widget.dart)
  function drawSolarDial(canvas, opts) {
    const ctx = canvas.getContext("2d");
    const dpr = window.devicePixelRatio || 2;
    const w = 390;
    const h = 390;
    if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
      canvas.width = w * dpr;
      canvas.height = h * dpr;
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    const cx = w / 2;
    const cy = h / 2;
    const radius = Math.min(w * 0.68, h * 0.775) / 2;

    const {
      weather,
      prevWeather,
      prevBlend,
      activeContinuousHour,
      nowContinuousHour,
      ghostOpacity,
      textColor,
      isDark,
      is24Hour,
      isCelsius,
      rainRevealProgress,
      smoothAngles
    } = opts;

    const currentDayIdx = clamp(Math.floor(activeContinuousHour / 24), 0, weather.daily.length - 1);
    const dayStartOffset = currentDayIdx * 24;
    const dayWeather = weather.hourly.slice(dayStartOffset, dayStartOffset + 24);
    const currentDayInfo = weather.daily[currentDayIdx] || weather.daily[0];
    const sunriseHour = opts.sunriseHour ?? currentDayInfo.sunriseHour;
    const sunsetHour = opts.sunsetHour ?? currentDayInfo.sunsetHour;

    const activeAngle = -Math.PI / 2 + ((((activeContinuousHour % 24) + 24) % 24) * (Math.PI * 2)) / 24;
    const nowAngle = -Math.PI / 2 + ((((nowContinuousHour % 24) + 24) % 24) * (Math.PI * 2)) / 24;

    const shadowColor = isDark ? "rgba(0,0,0,0.8)" : "rgba(255,255,255,0.9)";
    const shadowDy = isDark ? -1 : 1;

    // 1. Precipitation Ticks (Fine Comb using exact OrbitRainSignal.evaluate + Flutter 650ms radar sweep)
    const drawRainCombLayer = (
      sliceWeather,
      nextDayFirstHour,
      layerAlpha,
      oldSliceWeather = null,
      oldNextDayFirstHour = null
    ) => {
      const hasNew = sliceWeather && sliceWeather.length > 0;
      const hasOld = oldSliceWeather && oldSliceWeather.length > 0;
      if ((!hasNew && !hasOld) || layerAlpha <= 0.01) return;

      const tickRadius = radius + 8.1 + 16.0;
      const totalTicks = 144;
      const tickStep = (Math.PI * 2) / totalTicks;

      const hourlyChances = new Array(24).fill(0);
      const hourlyAmounts = new Array(24).fill(0);
      if (hasNew) {
        for (const hr of sliceWeather) {
          if (hr.hourOfDay >= 0 && hr.hourOfDay < 24) {
            hourlyChances[hr.hourOfDay] = hr.precipChance;
            hourlyAmounts[hr.hourOfDay] = hr.precipMm;
          }
        }
      }

      let oldHourlyChances = null;
      let oldHourlyAmounts = null;
      if (hasOld) {
        oldHourlyChances = new Array(24).fill(0);
        oldHourlyAmounts = new Array(24).fill(0);
        for (const hr of oldSliceWeather) {
          if (hr.hourOfDay >= 0 && hr.hourOfDay < 24) {
            oldHourlyChances[hr.hourOfDay] = hr.precipChance;
            oldHourlyAmounts[hr.hourOfDay] = hr.precipMm;
          }
        }
      }

      for (let i = 0; i < totalTicks; i++) {
        const normalizedPos = i / totalTicks;
        const isBehindRadar = normalizedPos <= rainRevealProgress;
        if (!isBehindRadar && !oldHourlyChances) continue;

        const targetChances = isBehindRadar ? hourlyChances : oldHourlyChances;
        const targetAmounts = isBehindRadar ? hourlyAmounts : oldHourlyAmounts;

        let revealScale = 1;
        if (rainRevealProgress < 1 && isBehindRadar) {
          const t = clamp((rainRevealProgress - normalizedPos) * 30, 0, 1);
          revealScale = easeOutBack(t);
        }

        const timeInHours = (i / totalTicks) * 24;
        const h0 = Math.floor(timeInHours) % 24;
        const frac = timeInHours - Math.floor(timeInHours);
        const smoothFrac = (1 - Math.cos(frac * Math.PI)) / 2;

        const c0 = targetChances[h0];
        const a0 = targetAmounts[h0];
        let c1;
        let a1;
        if (h0 < 23) {
          c1 = targetChances[h0 + 1];
          a1 = targetAmounts[h0 + 1];
        } else if (isBehindRadar && nextDayFirstHour) {
          c1 = nextDayFirstHour.precipChance;
          a1 = nextDayFirstHour.precipMm;
        } else if (!isBehindRadar && oldNextDayFirstHour) {
          c1 = oldNextDayFirstHour.precipChance;
          a1 = oldNextDayFirstHour.precipMm;
        } else {
          c1 = c0;
          a1 = a0;
        }

        const chance = c0 * (1 - smoothFrac) + c1 * smoothFrac;
        const amount = a0 * (1 - smoothFrac) + a1 * smoothFrac;

        const signal = evaluateOrbitRainSignal(chance, amount);
        if (signal.isVisible) {
          const tickLen = signal.heightFactor * 16.2 * revealScale;
          const opacity =
            clamp(0.20 + signal.densityFactor * 0.70, 0, 0.90) *
            clamp(revealScale, 0, 1) *
            layerAlpha;
          const strokeW = 1.10 + signal.densityFactor * 0.70;

          const angle = -Math.PI / 2 + i * tickStep;
          const x1 = cx + Math.cos(angle) * tickRadius;
          const y1 = cy + Math.sin(angle) * tickRadius;
          const x2 = cx + Math.cos(angle) * (tickRadius + tickLen);
          const y2 = cy + Math.sin(angle) * (tickRadius + tickLen);

          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.strokeStyle = isDark ? `rgba(255,255,255,${opacity})` : `rgba(0,0,0,${opacity})`;
          ctx.lineWidth = strokeW;
          ctx.lineCap = "round";
          ctx.stroke();
        }
      }
    };

    const nextDayFirstHour = weather.hourly[dayStartOffset + 24] || null;
    if (prevWeather && prevBlend > 0.01) {
      drawRainCombLayer(prevWeather.hourly.slice(0, 24), prevWeather.hourly[24] || null, prevBlend);
      drawRainCombLayer(dayWeather, nextDayFirstHour, 1 - prevBlend);
    } else {
      drawRainCombLayer(
        dayWeather,
        nextDayFirstHour,
        1,
        opts.dayRainPrevSlice || null,
        opts.dayRainPrevNextHour || null
      );
    }

    // 2. 48 Braun Ticks & 3-Hour Numerals
    const count = 48;
    const step = (Math.PI * 2) / count;
    const lensPx = cx + Math.cos(activeAngle) * radius;
    const lensPy = cy + Math.sin(activeAngle) * radius;

    for (let i = 0; i < count; i++) {
      const angle = -Math.PI / 2 + i * step;
      const isCardinal = i % 12 === 0;
      const isThreeHour = i % 6 === 0;
      const isHour = i % 2 === 0;

      let baseTickLength = 4.8;
      let baseTickWidth = 1.1;
      let tickOpacity = 0.35;

      if (isCardinal) {
        baseTickLength = 16.2;
        baseTickWidth = 4.0;
        tickOpacity = 1.0;
      } else if (isHour) {
        baseTickLength = 8.1;
        baseTickWidth = 1.8;
        tickOpacity = 0.6;
      }

      const tx = cx + Math.cos(angle) * radius;
      const ty = cy + Math.sin(angle) * radius;
      const distToLens = Math.hypot(tx - lensPx, ty - lensPy);
      const maxDist = 47.0;

      let scaleMultiplier = 1.0;
      let easeOutSwell = 0.0;
      if (distToLens < maxDist) {
        const normDist = distToLens / maxDist;
        easeOutSwell = 1.0 - Math.pow(normDist, 3);
        scaleMultiplier = 1.0 + easeOutSwell * 0.55;
      }

      if (isCardinal || isThreeHour) {
        const hr = i / 2;
        let label;
        if (is24Hour) {
          label = String(hr).padStart(2, "0");
        } else {
          const h12 = hr === 0 ? 12 : hr > 12 ? hr - 12 : hr;
          label = `${h12}${hr >= 12 ? "p" : "a"}`;
        }

        const textScale = 1.0 + easeOutSwell * 0.3;
        const numAlpha = clamp((isCardinal ? 1.0 : 0.78) + easeOutSwell * 0.22, 0, 1);

        const fontSize = (isCardinal ? 15.0 : 12.0) * textScale;
        ctx.save();
        ctx.font = `${isCardinal ? "700" : "600"} ${fontSize}px DepartureMono, monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = shadowColor;
        ctx.globalAlpha = isCardinal ? 0.9 : 0.6;
        ctx.fillText(label, tx, ty + shadowDy);
        ctx.fillStyle = textColor;
        ctx.globalAlpha = numAlpha;
        ctx.fillText(label, tx, ty);
        ctx.restore();
        continue;
      }

      const tickLength = baseTickLength * scaleMultiplier;
      const tickWidth = baseTickWidth * scaleMultiplier;
      const rIn = radius - tickLength / 2;
      const rOut = radius + tickLength / 2;

      const x1 = cx + Math.cos(angle) * rIn;
      const y1 = cy + Math.sin(angle) * rIn;
      const x2 = cx + Math.cos(angle) * rOut;
      const y2 = cy + Math.sin(angle) * rOut;

      ctx.beginPath();
      ctx.moveTo(x1, y1 + shadowDy);
      ctx.lineTo(x2, y2 + shadowDy);
      ctx.strokeStyle = shadowColor;
      ctx.globalAlpha = isHour ? 0.7 : 0.4;
      ctx.lineWidth = tickWidth;
      ctx.lineCap = "square";
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.strokeStyle = textColor;
      ctx.globalAlpha = tickOpacity;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // 3. Smoothly Gliding Inner Ring Sunrise / Sunset Icons + H / L Markers
    const iconOffsetRadius = radius - 34.0;
    const themeKey = isDark ? "dark" : "light";

    const sunriseAng = smoothAngles.sunrise ?? (-Math.PI / 2 + (sunriseHour * (Math.PI * 2)) / 24);
    const sunsetAng = smoothAngles.sunset ?? (-Math.PI / 2 + (sunsetHour * (Math.PI * 2)) / 24);

    const srImg = state.dialIconImages[themeKey].sunrise;
    if (srImg) {
      ctx.save();
      ctx.globalAlpha = 0.6;
      ctx.drawImage(
        srImg,
        cx + Math.cos(sunriseAng) * iconOffsetRadius - 12.5,
        cy + Math.sin(sunriseAng) * iconOffsetRadius - 12.5,
        25,
        25
      );
      ctx.restore();
    }

    const ssImg = state.dialIconImages[themeKey].sunset;
    if (ssImg) {
      ctx.save();
      ctx.globalAlpha = 0.6;
      ctx.drawImage(
        ssImg,
        cx + Math.cos(sunsetAng) * iconOffsetRadius - 11,
        cy + Math.sin(sunsetAng) * iconOffsetRadius - 11,
        22,
        22
      );
      ctx.restore();
    }

    if (smoothAngles.high !== null && smoothAngles.low !== null) {
      ctx.save();
      ctx.font = "700 13px DepartureMono, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = textColor;
      ctx.globalAlpha = 0.6;
      ctx.fillText("H", cx + Math.cos(smoothAngles.high) * iconOffsetRadius, cy + Math.sin(smoothAngles.high) * iconOffsetRadius);
      ctx.fillText("L", cx + Math.cos(smoothAngles.low) * iconOffsetRadius, cy + Math.sin(smoothAngles.low) * iconOffsetRadius);
      ctx.restore();
    }

    // 4. Ghost NOW Dashed Ring
    let angleDiff = Math.abs(activeAngle - nowAngle);
    while (angleDiff > Math.PI) angleDiff = Math.abs(Math.PI * 2 - angleDiff);
    const ghostReveal = clamp(angleDiff / 0.12, 0, 1) * ghostOpacity;
    if (ghostReveal > 0.01) {
      drawGhostLens(ctx, cx, cy, radius, nowAngle, textColor, (isDark ? 0.4 : 0.28) * ghostReveal);
    }

    // 5. Liquid Lens Indicator (matches LiquidLensPainter)
    const lx = cx + Math.cos(activeAngle) * radius;
    const ly = cy + Math.sin(activeAngle) * radius;
    const lensR = 20.7;

    const exactH = ((activeContinuousHour % 24) + 24) % 24;
    const distSunset = Math.min(Math.abs(exactH - sunsetHour), 24 - Math.abs(exactH - sunsetHour));
    const distSunrise = Math.min(Math.abs(exactH - sunriseHour), 24 - Math.abs(exactH - sunriseHour));

    if (distSunset <= 1.5) {
      const g = Math.sin((clamp(1 - distSunset / 1.5, 0, 1) * Math.PI) / 2);
      ctx.save();
      ctx.beginPath();
      ctx.arc(lx, ly, lensR, 0, Math.PI * 2);
      ctx.shadowColor = "#FFD700";
      ctx.shadowBlur = 16 * g;
      ctx.strokeStyle = "rgba(255, 215, 0, 0.55)";
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();
    } else if (distSunrise <= 1.0) {
      const g = Math.sin((clamp(1 - distSunrise, 0, 1) * Math.PI) / 2);
      ctx.save();
      ctx.beginPath();
      ctx.arc(lx, ly, lensR, 0, Math.PI * 2);
      ctx.shadowColor = "#FFB347";
      ctx.shadowBlur = 16 * g;
      ctx.strokeStyle = "rgba(255, 179, 71, 0.55)";
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.beginPath();
    ctx.arc(lx, ly, lensR, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    ctx.fill();

    const rimGrad = ctx.createRadialGradient(lx, ly, 0, lx, ly, lensR);
    rimGrad.addColorStop(0, "rgba(0,0,0,0)");
    rimGrad.addColorStop(0.75, "rgba(0,0,0,0)");
    rimGrad.addColorStop(1, "rgba(0,0,0,0.08)");
    ctx.fillStyle = rimGrad;
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(lx, ly - 10.35, 10.35, 3.35, 0, 0, Math.PI * 2);
    const hlGrad = ctx.createRadialGradient(lx, ly - 10.35, 0, lx, ly - 10.35, 10.35);
    hlGrad.addColorStop(0, "rgba(255,255,255,0.18)");
    hlGrad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = hlGrad;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(lx, ly, lensR, 0, Math.PI * 2);
    ctx.strokeStyle = "#F9A826";
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  function drawGhostLens(ctx, cx, cy, ringRadius, angle, color, alpha) {
    const gx = cx + Math.cos(angle) * ringRadius;
    const gy = cy + Math.sin(angle) * ringRadius;
    const r = 20.7;

    ctx.save();
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 1.3;
    const dashCount = 14;
    const dashSweep = Math.PI / dashCount;
    for (let i = 0; i < dashCount * 2; i += 2) {
      ctx.beginPath();
      ctx.arc(gx, gy, r, i * dashSweep, i * dashSweep + dashSweep);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Paint Page 2 Top: TelemetryGraphWidget (1:1 with telemetry_graph_widget.dart)
  function drawWaveGraph(canvas, opts) {
    const ctx = canvas.getContext("2d");
    const dpr = window.devicePixelRatio || 2;
    // Use clientWidth/clientHeight (untransformed logical CSS pixels inside 390x847 .orbit-app)
    const w = canvas.clientWidth || 390;
    const h = canvas.clientHeight || 222;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }

    const { weather, dayIndex, textColor, isDark, isCelsius, is24Hour } = opts;
    const hourly = weather.hourly;
    if (!hourly.length) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    // Matches Container(padding: symmetric(h: 24, v: 16)) + painter paddingY: 20
    const padX = 24;
    const outerPadY = 16;
    const innerPadY = 20;
    const padY = outerPadY + innerPadY;
    const gw = w - padX * 2;
    const gh = Math.max(40, h - padY * 2);
    const dx = gw / 24;
    const startHourIndex = dayIndex * 24;
    const scrubbedHourIndex = clamp(startHourIndex + weather.nowHour, 0, hourly.length - 1);

    let minT = 999;
    let maxT = -999;
    for (const item of hourly) {
      if (item.tempF < minT) minT = item.tempF;
      if (item.tempF > maxT) maxT = item.tempF;
    }
    const rangeT = maxT - minT === 0 ? 1 : maxT - minT;

    const pts = hourly.map((item, idx) => ({
      x: padX + (idx - startHourIndex) * dx,
      y: padY + gh - ((item.tempF - minT) / rangeT) * gh
    }));

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();

    // 1. 20-minute precipitation equalizer bars (exact OrbitRainSignal.evaluate)
    const rainMaxH = gh * 0.38;
    const totalBars = (hourly.length - 1) * 3 + 1;
    const stepX = (pts[pts.length - 1].x - pts[0].x) / (totalBars - 1);
    const barW = Math.max(2.4, stepX * 0.72);
    const graphBottom = padY + gh;

    for (let i = 0; i < totalBars; i++) {
      const timeH = (i / (totalBars - 1)) * (hourly.length - 1);
      const h0 = Math.floor(timeH);
      const h1 = Math.min(hourly.length - 1, h0 + 1);
      const smooth = (1 - Math.cos((timeH - h0) * Math.PI)) / 2;
      const chance = hourly[h0].precipChance * (1 - smooth) + hourly[h1].precipChance * smooth;
      const amount = hourly[h0].precipMm * (1 - smooth) + hourly[h1].precipMm * smooth;
      const signal = evaluateOrbitRainSignal(chance, amount);
      if (signal.isVisible) {
        const barH = Math.max(3.5, rainMaxH * signal.heightFactor);
        const bx = pts[0].x + i * stepX;
        if (bx >= padX - barW && bx <= padX + gw + barW) {
          const op = clamp(0.14 + signal.densityFactor * 0.48, 0, 0.62);
          ctx.fillStyle = isDark ? `rgba(255,255,255,${op})` : `rgba(0,0,0,${op})`;
          ctx.beginPath();
          ctx.roundRect(bx - barW / 2, graphBottom - barH, barW, barH, 1);
          ctx.fill();
        }
      }
    }

    // 2. Temperature Line (1px Vector Line)
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      const p0 = pts[i - 1];
      const p1 = pts[i];
      ctx.bezierCurveTo(p0.x + dx / 2, p0.y, p1.x - dx / 2, p1.y, p1.x, p1.y);
    }
    ctx.strokeStyle = textColor;
    ctx.lineWidth = 1.0;
    ctx.stroke();

    // 3. Dotted Ceiling & Floor Reference Lines (dotSize 2, dotSpace 6, alpha 0.12)
    ctx.fillStyle = isDark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.12)";
    for (let x = padX; x < padX + gw; x += 8) {
      ctx.beginPath();
      ctx.arc(x, padY, 1.0, 0, Math.PI * 2);
      ctx.arc(x, graphBottom, 1.0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Time Labels along the Bottom (Fixed stationary anchors)
    ctx.font = "500 11px JetBrainsMono, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillStyle = isDark ? "rgba(255,255,255,0.6)" : "rgba(0,0,0,0.6)";
    for (let i = 0; i <= 24; i += 6) {
      const lx = padX + i * dx;
      const h24 = i % 24;
      const lbl = is24Hour
        ? String(h24).padStart(2, "0")
        : i === 0 || i === 24
        ? "12a"
        : i < 12
        ? `${i}a`
        : i === 12
        ? "12p"
        : `${i - 12}p`;
      ctx.fillText(lbl, lx, graphBottom + 6);
    }

    // 5. Strategic 6h Temperature Labels above line
    const beaconX = padX + (scrubbedHourIndex - startHourIndex) * dx;
    ctx.font = "500 10px JetBrainsMono, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillStyle = textColor;
    for (let i = 0; i < pts.length; i += 6) {
      const p = pts[i];
      if (p.x < padX - dx || p.x > padX + gw + dx) continue;
      if (Math.abs(i - scrubbedHourIndex) < 1.8 || Math.abs(p.x - beaconX) < 30) continue;
      ctx.globalAlpha = 0.85;
      ctx.fillText(`${formatDisplayTemp(hourly[i].tempF, isCelsius)}°`, p.x, p.y - 4);
    }
    ctx.globalAlpha = 1;

    // 6. Glowing Beacon Dot at Current Scrub Position
    const seg = clamp(Math.floor(scrubbedHourIndex), 0, pts.length - 2);
    const t = clamp(scrubbedHourIndex - seg, 0, 1);
    const invT = 1 - t;
    const p0 = pts[seg];
    const p3 = pts[seg + 1];
    const p1 = { x: p0.x + dx / 2, y: p0.y };
    const p2 = { x: p3.x - dx / 2, y: p3.y };
    const dotX =
      invT ** 3 * p0.x + 3 * invT ** 2 * t * p1.x + 3 * invT * t ** 2 * p2.x + t ** 3 * p3.x;
    const dotY =
      invT ** 3 * p0.y + 3 * invT ** 2 * t * p1.y + 3 * invT * t ** 2 * p2.y + t ** 3 * p3.y;

    ctx.beginPath();
    ctx.arc(dotX, dotY, 8.5, 0, Math.PI * 2);
    ctx.fillStyle = isDark ? "rgba(255,255,255,0.15)" : "rgba(0,0,0,0.15)";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(dotX, dotY, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = isDark ? "rgba(255,255,255,0.85)" : "rgba(0,0,0,0.85)";
    ctx.fill();

    const activeItem = hourly[clamp(Math.round(scrubbedHourIndex), 0, hourly.length - 1)] || hourly[0];
    const badgeTemp = formatDisplayTemp(activeItem.tempF, isCelsius);
    ctx.font = "700 11px JetBrainsMono, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillStyle = textColor;
    ctx.fillText(`${badgeTemp}°`, dotX, dotY - 7);

    ctx.restore();
    ctx.restore();
  }

  // Paint Page 2 Center: DomeDialWidget (1:1 with dome_dial_widget.dart)
  function drawDomeDial(canvas, opts) {
    const ctx = canvas.getContext("2d");
    const dpr = window.devicePixelRatio || 2;
    const w = canvas.clientWidth || 390;
    const h = canvas.clientHeight || 336;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }

    const { weather, dayIndex, selectedDayIndex, textColor, isDark, isCelsius } = opts;
    const dayCount = 5;
    const maxDataIdx = Math.max(0, weather.daily.length - 1);
    const radius = Math.min((w / 2) * 0.85, Math.max(60, h * 0.85));
    const scale = radius >= 150 ? 1 : clamp(radius / 150, 0.55, 1);
    const cx = w / 2;
    const cy = (h + radius) / 2;

    dom.domeCenterTap.style.left = `${cx - 24}px`;
    dom.domeCenterTap.style.top = `${cy - 24}px`;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    // 1. Main Dome Arc (textColor.withAlpha(40))
    ctx.beginPath();
    ctx.arc(cx, cy, radius, -Math.PI, 0, false);
    ctx.strokeStyle = isDark ? "rgba(255,255,255,0.157)" : "rgba(0,0,0,0.157)";
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.stroke();

    const step = Math.PI / (dayCount - 1);
    const indicatorRotation = clamp(dayIndex, 0, maxDataIdx) * step;

    // 2. Intermediate 3-hour ticks (textColor.withAlpha(50))
    const ticksPerDay = 8;
    const tickStep = step / ticksPerDay;
    ctx.fillStyle = isDark ? "rgba(255,255,255,0.196)" : "rgba(0,0,0,0.196)";
    for (let i = 0; i < (dayCount - 1) * ticksPerDay; i++) {
      if (i % ticksPerDay === 0) continue;
      const a = -Math.PI + i * tickStep;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius, 2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Major daily nodes (textColor.withAlpha(120))
    ctx.fillStyle = isDark ? "rgba(255,255,255,0.471)" : "rgba(0,0,0,0.471)";
    for (let i = 0; i < dayCount; i++) {
      const a = -Math.PI + i * step;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Indicator Lens
    const handA = -Math.PI + indicatorRotation;
    const lx = cx + Math.cos(handA) * radius;
    const ly = cy + Math.sin(handA) * radius;

    ctx.beginPath();
    ctx.arc(lx, ly, 14, 0, Math.PI * 2);
    ctx.strokeStyle = isDark ? "rgba(255,255,255,0.157)" : "rgba(0,0,0,0.078)";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(lx, ly, 13.5, 0, Math.PI * 2);
    ctx.fillStyle = isDark ? "#1C1C1C" : "#F3EFE7";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(lx, ly, 7, 0, Math.PI * 2);
    ctx.fillStyle = "#F9A826";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(lx, ly, 16, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(249,168,38,0.196)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // 3. Moon Phase Annular Sector Window (exact Path.combine difference with cutoutR)
    const gap = 12 * scale;
    const rInner = radius * 0.82;
    const r = 16 * scale;
    const cutoutR = rInner * 0.35;
    const topY = cy - Math.sqrt(rInner * rInner - gap * gap);
    const rightX = cx + rInner;
    const cutoutLeftDy = Math.sqrt(Math.max(0, cutoutR * cutoutR - gap * gap));
    const cutoutLeftY = cy - cutoutLeftDy;
    const outerStartDy = Math.sqrt(Math.max(0, rInner * rInner - (gap + r) * (gap + r)));
    const outerEndDx = Math.sqrt(Math.max(0, rInner * rInner - r * r));
    const outerStartAng = Math.atan2(-outerStartDy, gap + r);
    const outerEndAng = Math.atan2(-r, outerEndDx);
    const cutoutEndAng = Math.atan2(-cutoutLeftDy, gap);

    const traceFinalMoonPath = () => {
      ctx.beginPath();
      ctx.moveTo(cx + gap, cutoutLeftY);
      ctx.lineTo(cx + gap, topY + r);
      ctx.quadraticCurveTo(cx + gap, topY, cx + gap + r, cy - outerStartDy);
      ctx.arc(cx, cy, rInner, outerStartAng, outerEndAng, false);
      ctx.quadraticCurveTo(rightX, cy, rightX - r, cy);
      ctx.lineTo(cx + cutoutR, cy);
      ctx.arc(cx, cy, cutoutR, 0, cutoutEndAng, true);
      ctx.closePath();
    };

    // Draw background fill & recessed outline with the circular bite already taken out
    traceFinalMoonPath();
    ctx.fillStyle = isDark ? "#000000" : "#101012";
    ctx.fill();
    ctx.strokeStyle = isDark ? "rgba(255,255,255,0.137)" : "rgba(0,0,0,0.078)";
    ctx.lineWidth = 1;
    ctx.stroke();

    // Clip moon & stars strictly inside finalMoonPath
    ctx.save();
    traceFinalMoonPath();
    ctx.clip();

    const floorIdx = clamp(Math.floor(dayIndex), 0, maxDataIdx);
    const ceilIdx = clamp(Math.ceil(dayIndex), 0, maxDataIdx);
    const tDay = clamp(dayIndex - floorIdx, 0, 1);

    let floorPhase = weather.daily[floorIdx].moonPhase;
    let ceilPhase = weather.daily[ceilIdx].moonPhase;
    if (floorPhase > 0.8 && ceilPhase < 0.2) ceilPhase += 1;
    let mp = floorPhase * (1 - tDay) + ceilPhase * tDay;
    if (mp > 1) mp -= 1;

    const scrubFraction = maxDataIdx > 0 ? clamp(dayIndex / maxDataIdx, 0, 1) : 0;
    const orbitTheta = ((51 - scrubFraction * 14) * Math.PI) / 180;
    const orbitR = 0.675 * rInner;
    const moonX = cx + orbitR * Math.cos(orbitTheta);
    const moonY = cy - orbitR * Math.sin(orbitTheta);
    const moonR = rInner * 0.28;

    // Subtle dark-limb earthshine silhouette
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,0.045)";
    ctx.fill();

    // True orthographic spherical lunar terminator with crisp outer rim & soft feathered inner shadow
    const normPhase = mp - Math.floor(mp);
    const illum = 0.5 * (1 - Math.cos(2 * Math.PI * normPhase));
    if (illum > 0.004) {
      const limbSign = normPhase <= 0.5 ? 1 : -1;
      const kTerm = Math.cos(2 * Math.PI * normPhase);
      const phaseSin = Math.sin(Math.PI * normPhase);
      const blurSigma = clamp(0.7 + 0.35 * phaseSin, 0.6, 1.05);
      const padPole = blurSigma * 3.0 * (1.0 - clamp(kTerm, 0, 1));
      const outerPad = blurSigma * 4.0 + 3.0;
      const tilt = (14 * Math.PI) / 180;

      ctx.save();
      ctx.beginPath();
      ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
      ctx.clip();
      ctx.translate(moonX, moonY);
      ctx.rotate(tilt);

      ctx.beginPath();
      ctx.moveTo(0, -moonR - padPole);
      for (let s = 0; s <= 64; s++) {
        const a = -Math.PI / 2 + (Math.PI * s) / 64;
        ctx.lineTo(limbSign * kTerm * moonR * Math.cos(a), moonR * Math.sin(a));
      }
      ctx.lineTo(0, moonR + padPole);
      ctx.lineTo(limbSign * (moonR + outerPad), moonR + padPole);
      ctx.lineTo(limbSign * (moonR + outerPad), -moonR - padPole);
      ctx.closePath();

      ctx.filter = `blur(${blurSigma.toFixed(2)}px)`;
      ctx.fillStyle = "#E8E8E8";
      ctx.fill();
      ctx.filter = "none";
      ctx.restore();
    }

    // 55 deterministic golden-angle parallax stars
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    const starShiftX = (scrubFraction - 0.5) * rInner * 0.22;
    const starShiftY = (scrubFraction - 0.5) * rInner * 0.08;
    let randState = 42;
    const nextRand = () => {
      randState = (randState * 1664525 + 1013904223) >>> 0;
      return randState / 4294967296;
    };

    for (let i = 0; i < 55; i++) {
      const cxDisc = cx + gap + rInner * 0.46;
      const rStar = rInner * 0.9 * Math.sqrt(i / 54);
      const theta = i * goldenAngle;
      const sx = cxDisc + Math.cos(theta) * rStar + starShiftX;
      const sy = cy - rInner * 0.45 + Math.sin(theta) * rStar + starShiftY;
      const op = nextRand() * 0.7 + 0.3;
      let sz = nextRand() * 1.5 + 0.5;
      if (nextRand() > 0.95) sz *= 2;
      if (Math.hypot(sx - moonX, sy - moonY) > moonR + 2) {
        ctx.fillStyle = `rgba(255,255,255,${op})`;
        ctx.beginPath();
        ctx.arc(sx, sy, sz, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();

    // 5. Concentric Dotted Arcs for the Left Quadrant (textColor.withAlpha(25))
    const rHigh = radius * 0.72;
    const rLow = radius * 0.47;

    ctx.save();
    ctx.strokeStyle = isDark ? "rgba(255,255,255,0.098)" : "rgba(0,0,0,0.098)";
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.setLineDash([4, 8]);
    for (const rArc of [rHigh, rLow, cutoutR]) {
      ctx.beginPath();
      ctx.arc(cx, cy, rArc, -Math.PI, -Math.PI / 2 - 0.1, false);
      ctx.stroke();
    }
    ctx.restore();

    // 6. Curved Typography mapped along the dotted arcs (1:1 with dome_dial_widget.dart)
    const selDay = weather.daily[clamp(selectedDayIndex, 0, maxDataIdx)] || weather.daily[0];
    const unitChar = isCelsius ? "C" : "F";
    const maxStr = `${formatTwoDigitTemp(selDay.maxTempF, isCelsius)}°${unitChar}`;
    const minStr = `${formatTwoDigitTemp(selDay.minTempF, isCelsius)}°${unitChar}`;
    const rainStr = `${String(Math.round(selDay.precipChance)).padStart(2, "0")}%`;

    drawCurvedTelemetryArc(ctx, cx, cy, rHigh, -0.75 * Math.PI, [
      {
        text: "HIGH ",
        font: `700 ${11 * scale}px JetBrainsMono, monospace`,
        color: textColor,
        alpha: 0.5,
        spacing: 1.0 * scale,
        harmonicDigits: false
      },
      {
        text: maxStr,
        font: `400 ${38 * scale}px BebasNeue, sans-serif`,
        color: textColor,
        alpha: 1,
        spacing: 0.5 * scale,
        harmonicDigits: true
      }
    ]);
    drawCurvedTelemetryArc(ctx, cx, cy, rLow, -0.75 * Math.PI, [
      {
        text: "LOW ",
        font: `700 ${9 * scale}px JetBrainsMono, monospace`,
        color: textColor,
        alpha: 0.5,
        spacing: 1.0 * scale,
        harmonicDigits: false
      },
      {
        text: minStr,
        font: `400 ${26 * scale}px BebasNeue, sans-serif`,
        color: textColor,
        alpha: 0.75,
        spacing: 0.5 * scale,
        harmonicDigits: true
      }
    ]);
    drawCurvedTelemetryArc(ctx, cx, cy, cutoutR, -0.75 * Math.PI, [
      {
        text: "RAIN ",
        font: `700 ${7 * scale}px JetBrainsMono, monospace`,
        color: textColor,
        alpha: 0.55,
        spacing: 1.0 * scale,
        harmonicDigits: false
      },
      {
        text: rainStr,
        font: `400 ${18 * scale}px BebasNeue, sans-serif`,
        color: textColor,
        alpha: 0.55,
        spacing: 0.5 * scale,
        harmonicDigits: true
      }
    ]);

    ctx.restore();
  }

  // Exact port of DomeInstrumentPainter._drawCurvedText with harmonicDigits tilt blending
  function drawCurvedTelemetryArc(ctx, cx, cy, r, centerAngle, spans) {
    const chars = [];
    let totalAng = 0;
    for (const span of spans) {
      ctx.font = span.font;
      for (let i = 0; i < span.text.length; i++) {
        const ch = span.text[i];
        const w = ctx.measureText(ch).width;
        chars.push({
          ch,
          w,
          span,
          isDigit: Boolean(span.harmonicDigits) && i < 2 && /[0-9]/.test(ch),
          angle: 0,
          tiltAngle: 0
        });
        totalAng += (w + span.spacing) / r;
      }
    }

    let curAng = centerAngle - totalAng / 2;
    for (const c of chars) {
      const charAng = c.w / r;
      c.angle = curAng + charAng / 2;
      c.tiltAngle = c.angle;
      curAng += charAng + c.span.spacing / r;
    }

    for (let i = 0; i < chars.length - 1; i++) {
      if (chars[i].isDigit && chars[i + 1].isDigit) {
        const midAngle = (chars[i].angle + chars[i + 1].angle) / 2;
        chars[i].tiltAngle = chars[i].angle * 0.75 + midAngle * 0.25;
        chars[i + 1].tiltAngle = chars[i + 1].angle * 0.75 + midAngle * 0.25;
        i += 1;
      }
    }

    for (const c of chars) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(c.angle);
      ctx.translate(r, 0);
      ctx.rotate(Math.PI / 2 + (c.tiltAngle - c.angle));
      ctx.font = c.span.font;
      ctx.fillStyle = c.span.color;
      ctx.globalAlpha = c.span.alpha;
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.fillText(c.ch, 0, -4);
      ctx.restore();
    }
  }

  function renderTickerItems(weather) {
    dom.tickerTrack.innerHTML = "";
    weather.daily.forEach((day, idx) => {
      const el = document.createElement("div");
      el.className = "ticker-item";
      const label = idx === 0 ? "TODAY" : `${day.weekdayShort} ${String(day.dayNum).padStart(2, " ")}`;
      const pill = document.createElement("span");
      pill.className = "ticker-pill";
      pill.textContent = `[ ${label} ]`;
      el.appendChild(pill);
      if (idx < weather.daily.length - 1) {
        const sep = document.createElement("span");
        sep.className = "ticker-dashes";
        sep.textContent = "---";
        el.appendChild(sep);
      }
      el.addEventListener("click", () => {
        if (state.tickerDidDrag) return;
        if (state.activePage === 1) {
          const maxD = Math.max(1, weather.daily.length - 1);
          state.targetDayIndex = idx;
          if (state.prefersReducedMotion) {
            state.displayDayIndex = idx;
            state.domeSelectedIndex = idx;
            requestRender();
            return;
          }
          state.isProgrammaticScroll = true;
          scrollToProgress(idx / maxD);
          state.isProgrammaticScroll = false;
          updateManifestoBeatFocus();
        }
      });
      dom.tickerTrack.appendChild(el);
    });
  }

  function updateTickerTransform(dayProgress) {
    const itemW = 124.8;
    const centerOffset = 390 / 2 - itemW / 2;
    dom.tickerTrack.style.transform = `translate3d(${centerOffset - dayProgress * itemW}px, 0, 0)`;

    const rounded = Math.round(dayProgress);
    Array.from(dom.tickerTrack.children).forEach((el, idx) => {
      const pill = el.querySelector(".ticker-pill");
      if (!pill) return;
      const dist = Math.abs(dayProgress - idx);
      const op = clamp(1 - dist * 0.65, 0.35, 1);
      pill.style.opacity = op.toFixed(3);
      pill.style.fontWeight = idx === rounded ? "700" : "400";
    });
  }

  function switchAppPage(nextPage) {
    if (nextPage === state.activePage) return;
    state.activePage = nextPage;

    if (nextPage === 1 && state.weather) {
      const d = state.weather.daily[0];
      const rgb = getAmbientRgbForHour(state.weather.nowHourFloat, d.sunriseHour, d.sunsetHour, false);
      state.lockedWeeklyDark = relativeLuminance(rgb) <= 0.45;
      state.domeSelectedIndex = clamp(Math.round(state.displayDayIndex), 0, state.weather.daily.length - 1);
      dom.domeWeatherGlyph.dataset.lastIcon = "";
    }

    dom.pageDaily.classList.toggle("is-active", nextPage === 0);
    dom.pageWeekly.classList.toggle("is-active", nextPage === 1);
    dom.dotDaily.classList.toggle("is-active", nextPage === 0);
    dom.dotWeekly.classList.toggle("is-active", nextPage === 1);
    if (state.prefersReducedMotion) requestRender();
  }

  function updatePageColors(rgb) {
    const lum = relativeLuminance(rgb);
    const isDark = lum <= 0.45;
    const bgHex = rgbStr(rgb);
    const appHex = isDark ? "#000000" : "#F5F5F7";
    const textHex = isDark ? "#F5F5F7" : "#111111";

    const root = document.documentElement.style;
    root.setProperty("--page-bg", bgHex);
    root.setProperty("--page-ink", textHex);
    root.setProperty("--page-muted", isDark ? "rgba(245, 245, 247, 0.72)" : "rgba(17, 17, 17, 0.64)");
    root.setProperty("--page-faint", isDark ? "rgba(245, 245, 247, 0.44)" : "rgba(17, 17, 17, 0.38)");

    root.setProperty("--pill-bg", isDark ? "rgba(24, 24, 26, 0.72)" : "rgba(255, 255, 255, 0.72)");
    root.setProperty("--pill-border", isDark ? "rgba(255, 255, 255, 0.14)" : "rgba(17, 17, 17, 0.08)");
    root.setProperty("--pill-hover", isDark ? "rgba(255, 255, 255, 0.1)" : "rgba(17, 17, 17, 0.06)");
    root.setProperty("--pill-active-bg", isDark ? "#F5F5F7" : "#111111");
    root.setProperty("--pill-active-ink", isDark ? "#111111" : "#F5F5F7");

    root.setProperty("--cta-bg", isDark ? "#F5F5F7" : "#111111");
    root.setProperty("--cta-ink", isDark ? "#111111" : "#F5F5F7");

    root.setProperty("--app-bg", bgHex);
    root.setProperty("--app-ink", isDark ? "#FFFFFF" : "#000000");
    root.setProperty(
      "--phone-drop-shadow",
      isDark
        ? "drop-shadow(0 0 1px rgba(255, 255, 255, 0.18)) drop-shadow(0 28px 48px rgba(0, 0, 0, 0.55))"
        : "drop-shadow(0 22px 44px rgba(0, 0, 0, 0.16)) drop-shadow(0 6px 14px rgba(0, 0, 0, 0.08))"
    );

    dom.orbitApp.classList.toggle("is-dark", isDark);
    renderNoiseOverlay(isDark);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute("content", isDark ? "#000000" : appHex);

    return { isDark, appInk: isDark ? "#FFFFFF" : "#000000" };
  }

  function getBeatContentRect(beat) {
    const first = beat.firstElementChild;
    const last = beat.lastElementChild;
    if (!first || !last) return beat.getBoundingClientRect();
    const top = first.getBoundingClientRect().top;
    const bottom = last.getBoundingClientRect().bottom;
    return { top, bottom, height: Math.max(0, bottom - top) };
  }

  function setBeatPresentation(beat, opacityVal) {
    const op = clamp(opacityVal, 0, 1);
    if (op <= 0.001) {
      beat.style.opacity = "0";
      beat.style.visibility = "hidden";
      beat.style.pointerEvents = "none";
    } else {
      beat.style.opacity = op.toFixed(3);
      beat.style.visibility = "visible";
      beat.style.pointerEvents = "auto";
    }
  }

  // Keep outgoing manifesto beats fully faded out before reaching the header
  // and ensure they stop rendering before the next section begins to appear.
  function updateManifestoBeatFocus() {
    if (state.prefersReducedMotion || window.innerWidth <= 980) {
      dom.beats.forEach((b) => setBeatPresentation(b, 1));
      return;
    }

    const vh = window.innerHeight;
    const atTopRest = window.scrollY < 32;
    const headerEl = document.getElementById("site-header");
    const headerBottom = headerEl ? headerEl.getBoundingClientRect().bottom : 68;
    const clearY = Math.max(headerBottom + 56, 124);
    const fadeOutSpan = clamp(vh * 0.14, 72, 120);
    const fadeInStartY = vh * 0.72;
    const fadeInEndY = vh * 0.52;
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - vh);
    const atBottomRest = maxScroll > 0 && window.scrollY >= maxScroll - 24;

    const opacities = dom.beats.map((beat, index) => {
      if (atTopRest && index === 0) return 1;
      const c = getBeatContentRect(beat);
      const isLast = index === dom.beats.length - 1;

      let topFade = 1;
      if (isLast && atBottomRest && c.top >= clearY) {
        topFade = 1;
      } else if (c.top < clearY + fadeOutSpan) {
        topFade = clamp((c.top - clearY) / fadeOutSpan, 0, 1);
      }

      let bottomFade = 1;
      if (c.top > fadeInEndY) {
        bottomFade = clamp((fadeInStartY - c.top) / Math.max(1, fadeInStartY - fadeInEndY), 0, 1);
      }

      return clamp(Math.min(topFade, bottomFade), 0, 1);
    });

    for (let i = 1; i < opacities.length; i++) {
      if (opacities[i - 1] > 0.001) {
        opacities[i] = 0;
      }
    }

    dom.beats.forEach((beat, index) => {
      setBeatPresentation(beat, opacities[index]);
    });
  }

  function scrollToProgress(progress01) {
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    window.scrollTo({ top: clamp(progress01, 0, 1) * maxScroll, behavior: "auto" });
  }

  function readScrollProgress() {
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    return clamp(window.scrollY / maxScroll, 0, 1);
  }

  function triggerCityLabelSwap(newName) {
    if (state.cityLabelTimer) {
      clearTimeout(state.cityLabelTimer);
      state.cityLabelTimer = null;
    }
    if (state.prefersReducedMotion) {
      [dom.dailyCityLabel, dom.weeklyCityLabel].forEach((el) => {
        if (!el) return;
        el.textContent = newName;
        el.classList.remove("is-swapping");
      });
      return;
    }
    [dom.dailyCityLabel, dom.weeklyCityLabel].forEach((el) => {
      if (!el) return;
      el.classList.add("is-swapping");
    });
    state.cityLabelTimer = setTimeout(() => {
      state.cityLabelTimer = null;
      [dom.dailyCityLabel, dom.weeklyCityLabel].forEach((el) => {
        if (!el) return;
        el.textContent = newName;
        el.classList.remove("is-swapping");
      });
    }, 210);
  }

  function computeDirectionalHourDelta(fromContHour, fromOffsetUtc, toWeather, hourOffset = 0) {
    const curHour24 = ((fromContHour % 24) + 24) % 24;
    const targetHour24 = ((toWeather.nowHour + hourOffset) % 24 + 24) % 24;
    const rawDiff = targetHour24 - curHour24;
    const tzDiff = toWeather.utcOffsetHours - fromOffsetUtc;

    // Pick integer 24h cycle k in {-1, 0, 1} closest to actual timezone direction
    let bestDelta = rawDiff;
    let bestDist = Infinity;
    for (const k of [-1, 0, 1]) {
      const candidate = rawDiff + k * 24;
      const dist = Math.abs(candidate - tzDiff);
      if (dist < bestDist) {
        bestDist = dist;
        bestDelta = candidate;
      }
    }
    return bestDelta;
  }

  async function selectPresetCity(cityKey) {
    const city = PRESETS[cityKey];
    if (!city || cityKey === state.activeCityKey) return;

    const prevWeather = state.weather;
    const activeCt = state.cityTrans;
    let prevContHour;
    let prevSunrise;
    let prevSunset;
    let prevCur;
    if (activeCt) {
      const ctRawT = clamp((performance.now() - activeCt.startTime) / activeCt.duration, 0, 1);
      const ctEase = easeInOutCubic(ctRawT);
      prevContHour = activeCt.fromContHour + activeCt.deltaHours * ctEase;
      prevSunrise = lerp(activeCt.fromSunrise, activeCt.toSunrise, ctEase);
      prevSunset = lerp(activeCt.fromSunset, activeCt.toSunset, ctEase);
      prevCur = {
        tempF: lerp(activeCt.fromCur.tempF, activeCt.toCur.tempF, ctEase),
        feelsF: lerp(activeCt.fromCur.feelsF, activeCt.toCur.feelsF, ctEase),
        windMph: lerp(activeCt.fromCur.windMph, activeCt.toCur.windMph, ctEase),
        precipChance: Math.round(lerp(activeCt.fromCur.precipChance, activeCt.toCur.precipChance, ctEase)),
        uvIndex: Math.round(lerp(activeCt.fromCur.uvIndex, activeCt.toCur.uvIndex, ctEase)),
        humidity: Math.round(lerp(activeCt.fromCur.humidity, activeCt.toCur.humidity, ctEase))
      };
    } else {
      const prevHourOffset = state.displayHoursOffset;
      prevContHour = prevWeather.nowHour + prevHourOffset;
      const prevDayIdx = clamp(Math.floor(prevContHour / 24), 0, prevWeather.daily.length - 1);
      const prevDayInfo = prevWeather.daily[prevDayIdx] || prevWeather.daily[0];
      prevSunrise = prevDayInfo.sunriseHour;
      prevSunset = prevDayInfo.sunsetHour;
      prevCur = getInterpolatedHourData(prevWeather, prevContHour);
    }
    const preservedHoursOffset = state.targetHoursOffset;
    const preservedDayIndex = state.targetDayIndex;

    state.activeCityKey = cityKey;
    dom.cityBtns.forEach((b) => b.classList.toggle("is-active", b.dataset.city === cityKey));
    const activeBtn = dom.cityBtns.find((b) => b.dataset.city === cityKey);
    if (activeBtn && dom.cityPill && dom.cityPill.scrollWidth > dom.cityPill.clientWidth) {
      const targetLeft = activeBtn.offsetLeft - dom.cityPill.clientWidth / 2 + activeBtn.offsetWidth / 2;
      dom.cityPill.scrollTo({
        left: Math.max(0, targetLeft),
        behavior: state.prefersReducedMotion ? "auto" : "smooth"
      });
    }

    let nextWeather;
    try {
      nextWeather = await fetchCityWeather(city);
    } catch (_) {
      return;
    }

    if (state.activeCityKey !== cityKey) return;

    if (state.prefersReducedMotion) {
      state.cityTrans = null;
      state.prevWeather = null;
      state.isCelsius = city.isCelsius;
      state.is24Hour = city.is24Hour;
      state.windMode = city.windMode;
      state.locationName = city.name;
      triggerCityLabelSwap(city.name);

      state.weather = nextWeather;
      state.targetHoursOffset = preservedHoursOffset;
      state.displayHoursOffset = preservedHoursOffset;
      const clampedDay = clamp(preservedDayIndex, 0, Math.max(0, nextWeather.daily.length - 1));
      state.targetDayIndex = clampedDay;
      state.displayDayIndex = clampedDay;
      state.domeSelectedIndex = clamp(Math.round(clampedDay), 0, Math.max(0, nextWeather.daily.length - 1));
      if (state.activePage === 1 && nextWeather.daily[0]) {
        const rgbTarget = getAmbientRgbForHour(
          nextWeather.nowHourFloat,
          nextWeather.daily[0].sunriseHour,
          nextWeather.daily[0].sunsetHour,
          false
        );
        state.lockedWeeklyDark = relativeLuminance(rgbTarget) <= 0.45;
        dom.domeWeatherGlyph.dataset.lastIcon = "";
      }
      renderTickerItems(nextWeather);
      requestRender();
      return;
    }

    const targetContHour = nextWeather.nowHour + preservedHoursOffset;
    const deltaHours = computeDirectionalHourDelta(
      prevContHour,
      prevWeather.utcOffsetHours,
      nextWeather,
      preservedHoursOffset
    );
    const duration = clamp(820 + Math.abs(deltaHours) * 62, 850, 1550);

    const nextCur = getInterpolatedHourData(nextWeather, targetContHour);
    const nextDayIdx = clamp(Math.floor(targetContHour / 24), 0, nextWeather.daily.length - 1);
    const nextDayInfo = nextWeather.daily[nextDayIdx] || nextWeather.daily[0];
    const clampedDayIndex = clamp(preservedDayIndex, 0, Math.max(0, nextWeather.daily.length - 1));

    state.prevWeather = prevWeather;
    state.cityTrans = {
      startTime: performance.now(),
      duration,
      preservedHoursOffset,
      fromContHour: prevContHour,
      deltaHours,
      fromSunrise: prevSunrise,
      fromSunset: prevSunset,
      toSunrise: nextDayInfo.sunriseHour,
      toSunset: nextDayInfo.sunsetHour,
      fromCur: prevCur,
      toCur: nextCur,
      fromCity: {
        name: state.locationName,
        isCelsius: state.isCelsius,
        is24Hour: state.is24Hour,
        windMode: state.windMode
      },
      toCity: city,
      toWeather: nextWeather,
      unitsSwitched: false,
      labelSwapped: false
    };

    state.locationName = city.name;
    triggerCityLabelSwap(city.name);

    state.weather = nextWeather;
    state.targetHoursOffset = preservedHoursOffset;
    state.displayHoursOffset = preservedHoursOffset;
    state.targetDayIndex = clampedDayIndex;
    state.displayDayIndex = clampedDayIndex;
    state.domeSelectedIndex = clamp(Math.round(clampedDayIndex), 0, Math.max(0, nextWeather.daily.length - 1));
    renderTickerItems(nextWeather);
  }

  function setupInteractions() {
    window.addEventListener(
      "scroll",
      () => {
        if (state.prefersReducedMotion) return;
        if (state.isDraggingDial || state.isDraggingDome || state.isDraggingTicker || state.isProgrammaticScroll) return;
        const p = readScrollProgress();
        if (state.activePage === 0) {
          state.targetHoursOffset = p * 23;
        } else {
          state.targetDayIndex = p * Math.max(1, (state.weather?.daily.length || 5) - 1);
        }
        updateManifestoBeatFocus();
      },
      { passive: true }
    );

    const getCanvasAngle = (canvas, clientX, clientY) => {
      const r = canvas.getBoundingClientRect();
      return Math.atan2(clientY - (r.top + r.height / 2), clientX - (r.left + r.width / 2));
    };

    dom.solarCanvas.addEventListener("pointerdown", (e) => {
      if (state.activePage !== 0) return;
      state.cityTrans = null;
      state.isDraggingDial = true;
      dom.solarCanvas.setPointerCapture(e.pointerId);
      state.dragLastAngle = getCanvasAngle(dom.solarCanvas, e.clientX, e.clientY);
    });

    dom.solarCanvas.addEventListener("pointermove", (e) => {
      if (!state.isDraggingDial) return;
      const curAngle = getCanvasAngle(dom.solarCanvas, e.clientX, e.clientY);
      let dAngle = curAngle - state.dragLastAngle;
      if (dAngle > Math.PI) dAngle -= Math.PI * 2;
      if (dAngle < -Math.PI) dAngle += Math.PI * 2;
      state.dragLastAngle = curAngle;

      const dHours = (dAngle / (Math.PI * 2)) * 24;
      state.targetHoursOffset = clamp(state.targetHoursOffset + dHours, 0, 23);
      state.displayHoursOffset = state.targetHoursOffset;
      if (state.prefersReducedMotion) {
        requestRender();
      } else {
        scrollToProgress(state.targetHoursOffset / 23);
        updateManifestoBeatFocus();
      }
    });

    const endSolarDrag = () => {
      state.isDraggingDial = false;
    };
    dom.solarCanvas.addEventListener("pointerup", endSolarDrag);
    dom.solarCanvas.addEventListener("pointercancel", endSolarDrag);

    const getDomeMetrics = () => {
      const r = dom.domeCanvas.getBoundingClientRect();
      const cw = dom.domeCanvas.clientWidth || 390;
      const ch = dom.domeCanvas.clientHeight || 336;
      const radius = Math.min((cw / 2) * 0.85, Math.max(60, ch * 0.85));
      const scaleX = r.width / cw;
      const scaleY = r.height / ch;
      const sx = r.left + (cw / 2) * scaleX;
      const sy = r.top + ((ch + radius) / 2) * scaleY;
      return { r, cw, ch, radius, scaleX, scaleY, sx, sy };
    };

    dom.domeCanvas.addEventListener("pointerdown", (e) => {
      if (state.activePage !== 1) return;
      state.isDraggingDome = true;
      state.domeDidDrag = false;
      dom.domeCanvas.setPointerCapture(e.pointerId);
      const m = getDomeMetrics();
      state.dragLastAngle = Math.atan2(e.clientY - m.sy, e.clientX - m.sx);
    });

    dom.domeCanvas.addEventListener("pointermove", (e) => {
      if (!state.isDraggingDome) return;
      const m = getDomeMetrics();
      const curAngle = Math.atan2(e.clientY - m.sy, e.clientX - m.sx);
      let dAngle = curAngle - state.dragLastAngle;
      if (dAngle > Math.PI) dAngle -= Math.PI * 2;
      if (dAngle < -Math.PI) dAngle += Math.PI * 2;
      if (Math.abs(dAngle) > 0.008) {
        state.domeDidDrag = true;
      }
      state.dragLastAngle = curAngle;

      const step = Math.PI / 4;
      const maxD = Math.max(1, (state.weather?.daily.length || 5) - 1);
      state.targetDayIndex = clamp(state.targetDayIndex + dAngle / step, 0, maxD);
      state.displayDayIndex = state.targetDayIndex;
      if (state.prefersReducedMotion) {
        requestRender();
      } else {
        scrollToProgress(state.targetDayIndex / maxD);
        updateManifestoBeatFocus();
      }
    });

    const endDomeDrag = (e) => {
      if (!state.isDraggingDome) return;
      state.isDraggingDome = false;
      const maxD = Math.max(1, (state.weather?.daily.length || 5) - 1);
      if (!state.domeDidDrag && e && typeof e.clientX === "number") {
        // Tap on the dome arc snaps directly to tapped day node (matches DomeDialWidget._onTapUp)
        const m = getDomeMetrics();
        const dx = (e.clientX - m.sx) / (m.scaleX || 1);
        const dy = (e.clientY - m.sy) / (m.scaleY || 1);
        const dist = Math.hypot(dx, dy);
        if (Math.abs(dist - m.radius) <= 60) {
          let touchAngle = Math.atan2(dy, dx);
          if (touchAngle > 0 && touchAngle < Math.PI / 2) touchAngle = 0;
          else if (touchAngle > Math.PI / 2) touchAngle = -Math.PI;
          const step = Math.PI / 4;
          const targetDay = clamp(Math.round((touchAngle + Math.PI) / step), 0, maxD);
          state.targetDayIndex = targetDay;
          if (state.prefersReducedMotion) {
            state.displayDayIndex = targetDay;
            state.domeSelectedIndex = targetDay;
            requestRender();
            return;
          }
          state.isProgrammaticScroll = true;
          scrollToProgress(targetDay / maxD);
          state.isProgrammaticScroll = false;
          updateManifestoBeatFocus();
          return;
        }
      }
      // Snap smoothly to nearest integer day (matches DomeDialWidget._snapToNearestDay)
      const snappedDay = clamp(Math.round(state.targetDayIndex), 0, maxD);
      state.targetDayIndex = snappedDay;
      if (state.prefersReducedMotion) {
        state.displayDayIndex = snappedDay;
        state.domeSelectedIndex = snappedDay;
        requestRender();
        return;
      }
      state.isProgrammaticScroll = true;
      scrollToProgress(snappedDay / maxD);
      state.isProgrammaticScroll = false;
      updateManifestoBeatFocus();
    };
    dom.domeCanvas.addEventListener("pointerup", endDomeDrag);
    dom.domeCanvas.addEventListener("pointercancel", endDomeDrag);

    // Horizontal swipe/drag on TickerTapeWidget (matches PageView snapping)
    if (dom.tickerWrap) {
      let tickerPointerId = null;
      dom.tickerWrap.addEventListener("pointerdown", (e) => {
        if (state.activePage !== 1) return;
        state.isDraggingTicker = true;
        state.tickerDidDrag = false;
        state.tickerDragStartX = e.clientX;
        state.tickerDragStartDay = state.displayDayIndex;
        tickerPointerId = e.pointerId;
      });

      dom.tickerWrap.addEventListener("pointermove", (e) => {
        if (!state.isDraggingTicker) return;
        const rect = dom.tickerWrap.getBoundingClientRect();
        const scale = rect.width > 0 ? rect.width / 390 : 1;
        const deltaLogicalPx = (e.clientX - state.tickerDragStartX) / scale;
        if (!state.tickerDidDrag && Math.abs(deltaLogicalPx) > 4) {
          state.tickerDidDrag = true;
          if (tickerPointerId !== null) {
            try {
              dom.tickerWrap.setPointerCapture(tickerPointerId);
            } catch (_) {}
          }
        }
        if (!state.tickerDidDrag) return;
        const maxD = Math.max(1, (state.weather?.daily.length || 5) - 1);
        const nextDay = clamp(state.tickerDragStartDay - deltaLogicalPx / 124.8, 0, maxD);
        state.targetDayIndex = nextDay;
        state.displayDayIndex = nextDay;
        if (state.prefersReducedMotion) {
          requestRender();
        } else {
          scrollToProgress(nextDay / maxD);
          updateManifestoBeatFocus();
        }
      });

      const endTickerDrag = () => {
        if (!state.isDraggingTicker) return;
        const didDrag = state.tickerDidDrag;
        state.isDraggingTicker = false;
        tickerPointerId = null;
        if (didDrag) {
          const maxD = Math.max(1, (state.weather?.daily.length || 5) - 1);
          const snapped = clamp(Math.round(state.targetDayIndex), 0, maxD);
          state.targetDayIndex = snapped;
          if (state.prefersReducedMotion) {
            state.displayDayIndex = snapped;
            state.domeSelectedIndex = snapped;
            requestRender();
          } else {
            state.isProgrammaticScroll = true;
            scrollToProgress(snapped / maxD);
            state.isProgrammaticScroll = false;
            updateManifestoBeatFocus();
          }
          setTimeout(() => {
            state.tickerDidDrag = false;
          }, 50);
        }
      };
      dom.tickerWrap.addEventListener("pointerup", endTickerDrag);
      dom.tickerWrap.addEventListener("pointercancel", endTickerDrag);
    }

    dom.pageDotsBtn.addEventListener("click", () => {
      dom.pageDotsBtn.blur();
      switchAppPage(state.activePage === 0 ? 1 : 0);
    });
    dom.dialCenterTap.addEventListener("click", () => {
      dom.dialCenterTap.blur();
      switchAppPage(1);
    });
    dom.domeCenterTap.addEventListener("click", () => {
      dom.domeCenterTap.blur();
      switchAppPage(0);
    });

    dom.cityBtns.forEach((btn) => {
      btn.addEventListener("click", () => selectPresetCity(btn.dataset.city));
    });

    const ro = new ResizeObserver(syncPhoneScale);
    ro.observe(dom.iphoneScreen);
    window.addEventListener("resize", () => {
      syncPhoneScale();
      updateManifestoBeatFocus();
      if (state.prefersReducedMotion) requestRender();
    });
  }

  let lastFrame = performance.now();

  function requestRender() {
    if (state.prefersReducedMotion) {
      if (state.staticRenderPending) return;
      state.staticRenderPending = true;
      state.rafId = requestAnimationFrame((now) => {
        state.staticRenderPending = false;
        frame(now);
      });
      return;
    }
    if (state.rafId === null) {
      state.rafId = requestAnimationFrame(frame);
    }
  }

  function frame(now) {
    state.rafId = null;
    const dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;

    const weather = state.weather;
    if (!weather) {
      if (!state.prefersReducedMotion) {
        state.rafId = requestAnimationFrame(frame);
      }
      return;
    }

    let activeContinuousHour;
    let displayClockHourFloat;
    let curData;
    let ghostOpacity = 1;
    let prevBlend = 0;
    let visSunriseHour;
    let visSunsetHour;
    let visDayWeather;
    let isGradientAmbient;

    if (state.cityTrans && !state.prefersReducedMotion) {
      const ct = state.cityTrans;
      const rawT = clamp((now - ct.startTime) / ct.duration, 0, 1);
      const tEase = easeInOutCubic(rawT);

      // Flip regional units smoothly mid-blur alongside label swap
      if (!ct.unitsSwitched && rawT >= 0.32) {
        ct.unitsSwitched = true;
        state.isCelsius = ct.toCity.isCelsius;
        state.is24Hour = ct.toCity.is24Hour;
        state.windMode = ct.toCity.windMode;

        if (state.activePage === 1) {
          const rgbTarget = getAmbientRgbForHour(
            ct.toWeather.nowHourFloat,
            ct.toSunrise,
            ct.toSunset,
            false
          );
          state.lockedWeeklyDark = relativeLuminance(rgbTarget) <= 0.45;
          dom.domeWeatherGlyph.dataset.lastIcon = "";
        }
      }

      activeContinuousHour = ct.fromContHour + ct.deltaHours * tEase;
      displayClockHourFloat = activeContinuousHour;
      visSunriseHour = lerp(ct.fromSunrise, ct.toSunrise, tEase);
      visSunsetHour = lerp(ct.fromSunset, ct.toSunset, tEase);
      ghostOpacity = 1 - tEase;
      prevBlend = 1 - tEase;
      isGradientAmbient = true;

      curData = {
        tempF: lerp(ct.fromCur.tempF, ct.toCur.tempF, tEase),
        feelsF: lerp(ct.fromCur.feelsF, ct.toCur.feelsF, tEase),
        windMph: lerp(ct.fromCur.windMph, ct.toCur.windMph, tEase),
        precipChance: Math.round(lerp(ct.fromCur.precipChance, ct.toCur.precipChance, tEase)),
        uvIndex: Math.round(lerp(ct.fromCur.uvIndex, ct.toCur.uvIndex, tEase)),
        humidity: Math.round(lerp(ct.fromCur.humidity, ct.toCur.humidity, tEase))
      };

      const ctDayIdx = clamp(Math.floor((ct.toWeather.nowHour + ct.preservedHoursOffset) / 24), 0, ct.toWeather.daily.length - 1);
      visDayWeather = ct.toWeather.hourly.slice(ctDayIdx * 24, ctDayIdx * 24 + 24);
      state.displayHoursOffset = ct.preservedHoursOffset;

      if (rawT >= 1) {
        state.cityTrans = null;
        state.prevWeather = null;
        state.lastDialDayIdx = -1;
        state.dayRainPrevSlice = null;
        state.dayRainPrevNextHour = null;
        state.dayRainStartTime = null;
        state.rainRevealProgress = 1;
        state.displayHoursOffset = ct.preservedHoursOffset;
        state.targetHoursOffset = ct.preservedHoursOffset;
      }
    } else {
      if (state.prefersReducedMotion) {
        state.cityTrans = null;
        state.prevWeather = null;
        state.displayHoursOffset = state.targetHoursOffset;
        state.displayDayIndex = state.targetDayIndex;
      } else {
        if (!state.isDraggingDial) {
          state.displayHoursOffset += (state.targetHoursOffset - state.displayHoursOffset) * Math.min(1, dt * 12);
        }
        if (!state.isDraggingDome && !state.isDraggingTicker) {
          state.displayDayIndex += (state.targetDayIndex - state.displayDayIndex) * Math.min(1, dt * 12);
        }
      }

      activeContinuousHour = weather.nowHour + state.displayHoursOffset;
      displayClockHourFloat = activeContinuousHour;

      const dIdx = clamp(Math.floor(activeContinuousHour / 24), 0, weather.daily.length - 1);
      if (state.lastDialDayIdx !== -1 && state.lastDialDayIdx !== dIdx) {
        if (state.prefersReducedMotion) {
          state.dayRainPrevSlice = null;
          state.dayRainPrevNextHour = null;
          state.dayRainStartTime = null;
          state.rainRevealProgress = 1;
        } else {
          const oldStart = state.lastDialDayIdx * 24;
          state.dayRainPrevSlice = weather.hourly.slice(oldStart, oldStart + 24);
          state.dayRainPrevNextHour = weather.hourly[oldStart + 24] || null;
          state.dayRainStartTime = now;
          state.rainRevealProgress = 0;
        }
      }
      state.lastDialDayIdx = dIdx;

      if (state.dayRainStartTime !== null) {
        const rainProg = clamp((now - state.dayRainStartTime) / 650, 0, 1);
        state.rainRevealProgress = rainProg;
        if (rainProg >= 1) {
          state.dayRainStartTime = null;
          state.dayRainPrevSlice = null;
          state.dayRainPrevNextHour = null;
        }
      }

      const dayInfo = weather.daily[dIdx] || weather.daily[0];
      visSunriseHour = dayInfo.sunriseHour;
      visSunsetHour = dayInfo.sunsetHour;
      visDayWeather = weather.hourly.slice(dIdx * 24, dIdx * 24 + 24);
      isGradientAmbient = !state.prefersReducedMotion && Math.abs(state.displayHoursOffset) > 0.05;
      curData = getInterpolatedHourData(weather, activeContinuousHour);
    }

    // Update ShortestAngleTween inner ring marker targets smoothly
    const { highHour, lowHour } = computeDayHighLowHours(
      visDayWeather,
      visSunriseHour,
      visSunsetHour,
      state.isCelsius
    );
    const targetSrAng = -Math.PI / 2 + (visSunriseHour * (Math.PI * 2)) / 24;
    const targetSsAng = -Math.PI / 2 + (visSunsetHour * (Math.PI * 2)) / 24;
    const targetHiAng = -Math.PI / 2 + (highHour * (Math.PI * 2)) / 24;
    const targetLoAng = -Math.PI / 2 + (lowHour * (Math.PI * 2)) / 24;

    const angStep = state.prefersReducedMotion ? 1 : 1 - Math.exp(-dt * 5.2);
    state.smoothAngles.sunrise = lerpAngle(state.smoothAngles.sunrise, targetSrAng, angStep);
    state.smoothAngles.sunset = lerpAngle(state.smoothAngles.sunset, targetSsAng, angStep);
    state.smoothAngles.high = lerpAngle(state.smoothAngles.high, targetHiAng, angStep);
    state.smoothAngles.low = lerpAngle(state.smoothAngles.low, targetLoAng, angStep);

    // Circadian background color (locked steady when Page 2 Moon Dome is open)
    let pageRgb;
    if (state.activePage === 1) {
      pageRgb = state.lockedWeeklyDark ? [0, 0, 0] : [245, 245, 247];
    } else {
      pageRgb = getAmbientRgbForHour(
        activeContinuousHour,
        visSunriseHour,
        visSunsetHour,
        isGradientAmbient
      );
    }
    const { isDark, appInk } = updatePageColors(pageRgb);

    // CustomStatusBar always displays target city's current local clock cleanly
    dom.statusTime.textContent = formatStatusClock(weather.nowHour, weather.nowMinute, state.is24Hour);

    // Page 1 header clock & offset pill (exact match to OrbitL10n.formatHourLabel & offsetHoursLabel)
    if (state.cityTrans) {
      const hMod = ((Math.round(displayClockHourFloat) % 24) + 24) % 24;
      const transOffset = Math.round(state.cityTrans.preservedHoursOffset);
      dom.dailyClockStr.textContent = formatHourLabel(hMod, state.is24Hour);
      if (transOffset === 0) {
        dom.dailyOffsetStr.textContent = "NOW";
        dom.dailyOffsetStr.classList.add("is-now");
      } else {
        dom.dailyOffsetStr.textContent = `+${transOffset}H`;
        dom.dailyOffsetStr.classList.remove("is-now");
      }
    } else {
      const roundedOffset = Math.round(state.displayHoursOffset);
      const dispHour = weather.nowHour + roundedOffset;
      dom.dailyClockStr.textContent = formatHourLabel(dispHour, state.is24Hour);
      if (roundedOffset === 0) {
        dom.dailyOffsetStr.textContent = "NOW";
        dom.dailyOffsetStr.classList.add("is-now");
      } else {
        dom.dailyOffsetStr.textContent = `+${roundedOffset}H`;
        dom.dailyOffsetStr.classList.remove("is-now");
      }
    }

    // Temperature + Feels Like + 4 AsciiSliderRow bars
    const tVal = formatDisplayTemp(curData.tempF, state.isCelsius);
    const fVal = formatDisplayTemp(curData.feelsF, state.isCelsius);
    const tStr = `${tVal < 0 ? "-" : ""}${String(Math.abs(tVal)).padStart(2, "0")}`;
    const fStr = `${fVal < 0 ? "-" : ""}${String(Math.abs(fVal)).padStart(2, "0")}`;

    dom.tempNum.textContent = tStr;
    const isThreeDigits = tStr.length >= 3;
    dom.tempNum.classList.toggle("is-three-digits", isThreeDigits);
    dom.feelsRow.classList.toggle("is-three-digits", isThreeDigits);
    dom.feelsRow.textContent = `feels ${fStr}°`;

    const windInfo = formatWind(curData.windMph, state.windMode);
    dom.unitWind.textContent = windInfo.unit;
    dom.valWind.textContent = String(windInfo.value).padStart(2, "0").padStart(3, " ");
    dom.valRain.textContent = String(curData.precipChance).padStart(2, "0").padStart(3, " ");
    dom.valUv.textContent = String(curData.uvIndex).padStart(2, "0").padStart(3, " ");
    dom.valHum.textContent = String(curData.humidity).padStart(2, "0").padStart(3, " ");

    const kSpeed = state.prefersReducedMotion ? 1 : Math.min(1, dt * 10);
    const targets = {
      wind: clamp(Math.round((windInfo.value / windInfo.max) * 9), 0, 9),
      rain: clamp(Math.round((curData.precipChance / 100) * 9), 0, 9),
      uv: clamp(Math.round((curData.uvIndex / 11) * 9), 0, 9),
      hum: clamp(Math.round((curData.humidity / 100) * 9), 0, 9)
    };
    for (const k of ["wind", "rain", "uv", "hum"]) {
      state.knobPos[k] += (targets[k] - state.knobPos[k]) * kSpeed;
    }
    dom.knobWind.style.left = `${state.knobPos.wind * 9}px`;
    dom.knobRain.style.left = `${state.knobPos.rain * 9}px`;
    dom.knobUv.style.left = `${state.knobPos.uv * 9}px`;
    dom.knobHum.style.left = `${state.knobPos.hum * 9}px`;

    // Draw Page 1 Dial
    if (state.activePage === 0) {
      drawSolarDial(dom.solarCanvas, {
        weather,
        prevWeather: state.prevWeather,
        prevBlend,
        activeContinuousHour,
        nowContinuousHour: weather.nowHour,
        ghostOpacity,
        sunriseHour: visSunriseHour,
        sunsetHour: visSunsetHour,
        textColor: appInk,
        isDark,
        is24Hour: state.is24Hour,
        isCelsius: state.isCelsius,
        rainRevealProgress: state.rainRevealProgress,
        dayRainPrevSlice: state.dayRainPrevSlice,
        dayRainPrevNextHour: state.dayRainPrevNextHour,
        smoothAngles: state.smoothAngles
      });
    }

    // Draw Page 2 Wave + Moon Dome + Ticker
    if (state.activePage === 1) {
      const maxDataIdx = Math.max(0, weather.daily.length - 1);
      const roundDay = clamp(Math.round(state.displayDayIndex), 0, maxDataIdx);

      // Hysteresis logic matching DomeDialWidget._updateAngle (flip within 20% of node)
      const floorIdx = clamp(Math.floor(state.displayDayIndex), 0, maxDataIdx);
      const ceilIdx = clamp(Math.ceil(state.displayDayIndex), 0, maxDataIdx);
      const tDayFrac = state.displayDayIndex - floorIdx;
      if (tDayFrac > 0.8) {
        state.domeSelectedIndex = ceilIdx;
      } else if (tDayFrac < 0.2) {
        state.domeSelectedIndex = floorIdx;
      }
      const selIdx = clamp(state.domeSelectedIndex, 0, maxDataIdx);

      const headerDay = weather.daily[roundDay] || weather.daily[0];
      dom.weeklyDayStr.textContent = roundDay === 0 ? "TODAY" : headerDay.weekdayLong;
      if (roundDay === 0) {
        dom.weeklyOffsetStr.textContent = "NOW";
        dom.weeklyOffsetStr.classList.add("is-now");
      } else {
        dom.weeklyOffsetStr.textContent = `+${roundDay}D`;
        dom.weeklyOffsetStr.classList.remove("is-now");
      }

      const domeDay = weather.daily[selIdx] || weather.daily[0];
      const iconKey = mapConditionToIconKey(domeDay.condition, true);
      if (dom.domeWeatherGlyph.dataset.lastIcon !== iconKey && state.svgCache[iconKey]) {
        dom.domeWeatherGlyph.dataset.lastIcon = iconKey;
        dom.domeWeatherGlyph.innerHTML = state.svgCache[iconKey];
      }

      drawWaveGraph(dom.waveCanvas, {
        weather,
        dayIndex: state.displayDayIndex,
        textColor: appInk,
        isDark,
        isCelsius: state.isCelsius,
        is24Hour: state.is24Hour
      });

      drawDomeDial(dom.domeCanvas, {
        weather,
        dayIndex: state.displayDayIndex,
        selectedDayIndex: selIdx,
        textColor: appInk,
        isDark,
        isCelsius: state.isCelsius
      });

      updateTickerTransform(state.displayDayIndex);
    }

    if (!state.prefersReducedMotion) {
      state.rafId = requestAnimationFrame(frame);
    }
  }

  async function init() {
    if ("scrollRestoration" in history) {
      history.scrollRestoration = "manual";
    }
    window.scrollTo({ top: 0, behavior: "auto" });
    state.targetHoursOffset = 0;
    state.displayHoursOffset = 0;

    const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    state.prefersReducedMotion = reducedMotionQuery.matches;
    const onReducedMotionChange = (e) => {
      state.prefersReducedMotion = e.matches;
      if (state.prefersReducedMotion) {
        state.cityTrans = null;
        state.prevWeather = null;
        if (state.cityLabelTimer) {
          clearTimeout(state.cityLabelTimer);
          state.cityLabelTimer = null;
        }
        [dom.dailyCityLabel, dom.weeklyCityLabel].forEach((el) => {
          if (!el) return;
          el.textContent = state.locationName;
          el.classList.remove("is-swapping");
        });
        if (dom.brandTagline) dom.brandTagline.textContent = "an analog weather instrument";
        state.targetHoursOffset = 0;
        state.displayHoursOffset = 0;
        state.targetDayIndex = 0;
        state.displayDayIndex = 0;
        state.domeSelectedIndex = 0;
        if (state.rafId !== null) {
          cancelAnimationFrame(state.rafId);
          state.rafId = null;
          state.staticRenderPending = false;
        }
        updateManifestoBeatFocus();
        requestRender();
      } else {
        const p = readScrollProgress();
        if (state.activePage === 0) {
          state.targetHoursOffset = p * 23;
        } else {
          state.targetDayIndex = p * Math.max(1, (state.weather?.daily.length || 5) - 1);
        }
        updateManifestoBeatFocus();
        requestRender();
      }
    };
    if (typeof reducedMotionQuery.addEventListener === "function") {
      reducedMotionQuery.addEventListener("change", onReducedMotionChange);
    }

    state.weather = buildSeedWeather();
    renderTickerItems(state.weather);
    syncPhoneScale();
    updateManifestoBeatFocus();
    setupInteractions();
    runBrandTaglineTypewriter();

    preloadSvgAssets().then(() => {
      if (state.prefersReducedMotion) requestRender();
    });
    requestRender();

    try {
      const liveNy = await fetchCityWeather(PRESETS.ny);
      if (state.activeCityKey === "ny" && !state.cityTrans) {
        state.weather = liveNy;
        renderTickerItems(liveNy);
        if (state.prefersReducedMotion) requestRender();
        // Prefetch other 5 preset cities quietly so clicks start winding immediately
        Object.keys(PRESETS)
          .filter((k) => k !== "ny")
          .forEach((k) => fetchCityWeather(PRESETS[k]).catch(() => {}));
      }
    } catch (_) {
      // Keep fallback seed gracefully
    }
  }

  init();
})();
