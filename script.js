
const $ = id => document.getElementById(id);

const form = $("searchForm");
const cityInput = $("cityInput");
const weatherSection = $("weather");
const message = $("message");
const button = form.querySelector("button");
const dialog = $("dayDialog");

let activeCity = "Glendale, California";
let activeTimezone = "America/Los_Angeles";
let lastLocalDate = "";
let loading = false;
let weatherData = null;
let selectedDate = null;
let radarMap = null;
let radarLayer = null;
let locationMarker = null;
let backgroundRequest = 0;

const backgrounds = {
    sunny: "https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05",
    cloudy: "https://images.unsplash.com/photo-1534088568595-a066f410bcda",
    rain: "https://images.unsplash.com/photo-1519692933481-e162a57d6721",
    snow: "https://images.unsplash.com/photo-1418985991508-e47386d96a71",
    night: "https://images.unsplash.com/photo-1475274047050-1d0c0975c63e",
    storm: "https://images.unsplash.com/photo-1605727216801-e27ce1d0cc28"
};

const stateNames = {
    al: "alabama", ak: "alaska", az: "arizona",
    ar: "arkansas", ca: "california", co: "colorado",
    ct: "connecticut", de: "delaware", fl: "florida",
    ga: "georgia", hi: "hawaii", id: "idaho",
    il: "illinois", in: "indiana", ia: "iowa",
    ks: "kansas", ky: "kentucky", la: "louisiana",
    me: "maine", md: "maryland", ma: "massachusetts",
    mi: "michigan", mn: "minnesota", ms: "mississippi",
    mo: "missouri", mt: "montana", ne: "nebraska",
    nv: "nevada", nh: "new hampshire", nj: "new jersey",
    nm: "new mexico", ny: "new york", nc: "north carolina",
    nd: "north dakota", oh: "ohio", ok: "oklahoma",
    or: "oregon", pa: "pennsylvania", ri: "rhode island",
    sc: "south carolina", sd: "south dakota",
    tn: "tennessee", tx: "texas", ut: "utah",
    vt: "vermont", va: "virginia", wa: "washington",
    wv: "west virginia", wi: "wisconsin", wy: "wyoming",
    dc: "district of columbia"
};

// General utilities

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}

function formatValue(value, unit = "", decimals = 0) {
    return Number.isFinite(value)
        ? value.toFixed(decimals) + unit
        : "Unavailable";
}

function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
}

function average(values) {
    const valid = values.filter(Number.isFinite);

    return valid.length
        ? valid.reduce((a, b) => a + b, 0) / valid.length
        : null;
}

function maximum(values) {
    const valid = values.filter(Number.isFinite);
    return valid.length ? Math.max(...valid) : null;
}

function minimum(values) {
    const valid = values.filter(Number.isFinite);
    return valid.length ? Math.min(...valid) : null;
}

function getLocalDate(timezone, date = new Date()) {
    const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: timezone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).formatToParts(date);

    const values = Object.fromEntries(
        parts.map(part => [part.type, part.value])
    );

    return `${values.year}-${values.month}-${values.day}`;
}

function getLocalHour(timezone) {
    const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: timezone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        hourCycle: "h23"
    }).formatToParts(new Date());

    const values = Object.fromEntries(
        parts.map(part => [part.type, part.value])
    );

    return `${values.year}-${values.month}-${values.day}T${values.hour}:00`;
}

function formatLocalTime(value) {
    if (!value || !value.includes("T")) {
        return "Unavailable";
    }

    const [hour, minute] = value.split("T")[1]
        .split(":").map(Number);

    return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${hour >= 12 ? "PM" : "AM"}`;
}

function formatDate(date, long = false) {
    return new Date(date + "T12:00:00Z")
        .toLocaleDateString("en-US", {
            weekday: long ? "long" : "short",
            month: "short",
            day: "numeric",
            timeZone: "UTC"
        });
}

function compassDirection(degrees) {
    if (!Number.isFinite(degrees)) return "Unavailable";

    const directions = [
        "N", "NNE", "NE", "ENE",
        "E", "ESE", "SE", "SSE",
        "S", "SSW", "SW", "WSW",
        "W", "WNW", "NW", "NNW"
    ];

    return directions[Math.round(degrees / 22.5) % 16];
}

function getUVStatus(value) {
    if (!Number.isFinite(value)) return "";
    if (value < 3) return "Low";
    if (value < 6) return "Moderate";
    if (value < 8) return "High";
    if (value < 11) return "Very High";
    return "Extreme";
}

function getAQIStatus(value) {
    if (!Number.isFinite(value)) return "";
    if (value <= 50) return "Good";
    if (value <= 100) return "Moderate";
    if (value <= 150) return "Unhealthy for Sensitive Groups";
    if (value <= 200) return "Unhealthy";
    if (value <= 300) return "Very Unhealthy";
    return "Hazardous";
}

function getAQIColor(value) {
    if (value <= 50) return "#22c55e";
    if (value <= 100) return "#eab308";
    if (value <= 150) return "#f97316";
    if (value <= 200) return "#ef4444";
    if (value <= 300) return "#a855f7";
    return "#881337";
}

// Weather icons and descriptions

function getWeatherIcon(description, isDay = true) {
    const text = String(description).toLowerCase();

    if (text.includes("thunder")) return "⛈️";
    if (text.includes("snow") || text.includes("sleet")) return "❄️";
    if (text.includes("rain") || text.includes("shower") ||
        text.includes("drizzle")) return "🌧️";
    if (text.includes("fog")) return "🌫️";

    if (text.includes("partly") || text.includes("mostly sunny")) {
        return isDay ? "🌤️" : "☁️";
    }

    if (text.includes("cloud") || text.includes("overcast")) {
        return "☁️";
    }

    if (text.includes("sunny") || text.includes("clear")) {
        return isDay ? "☀️" : "🌙";
    }

    return "🌡️";
}

function weatherCodeDescription(code) {
    if (code == null) return "Unavailable";

    if (code === 0) return "Clear";
    if (code === 1) return "Mostly Clear";
    if (code === 2) return "Partly Cloudy";
    if (code === 3) return "Overcast";
    if ([45, 48].includes(code)) return "Fog";
    if ([51, 53, 55].includes(code)) return "Drizzle";
    if ([56, 57].includes(code)) return "Freezing Drizzle";
    if ([61, 63, 65].includes(code)) return "Rain";
    if ([66, 67].includes(code)) return "Freezing Rain";
    if ([71, 73, 75, 77].includes(code)) return "Snow";
    if ([80, 81, 82].includes(code)) return "Rain Showers";
    if ([85, 86].includes(code)) return "Snow Showers";
    if ([95, 96, 99].includes(code)) return "Thunderstorms";

    return "Unavailable";
}

function updateBackground(description, isDay) {
    const text = description.toLowerCase();

    let theme = "sunny";

    if (text.includes("thunder")) {
        theme = "storm";
    } else if (text.includes("snow") || text.includes("sleet")) {
        theme = "snow";
    } else if (
        text.includes("rain") ||
        text.includes("shower") ||
        text.includes("drizzle")
    ) {
        theme = "rain";
    } else if (!isDay) {
        theme = "night";
    } else if (
        text.includes("cloud") ||
        text.includes("overcast") ||
        text.includes("fog")
    ) {
        theme = "cloudy";
    }

    const url = backgrounds[theme] +
        "?auto=format&fit=crop&w=1920&q=85";

    const request = ++backgroundRequest;
    const image = new Image();

    image.onload = () => {
        if (request !== backgroundRequest) return;

        document.body.style.backgroundImage =
            `linear-gradient(
                rgba(5,15,30,0.35),
                rgba(5,15,30,0.70)
            ), url("${url}")`;
    };

    image.src = url;
}

// API requests

async function fetchJSON(url) {
    const controller = new AbortController();

    const timeout = setTimeout(
        () => controller.abort(),
        15000
    );

    try {
        const response = await fetch(url, {
            signal: controller.signal
        });

        if (!response.ok) {
            throw new Error("API request failed: " + response.status);
        }

        return await response.json();

    } finally {
        clearTimeout(timeout);
    }
}

async function optionalFetch(url) {
    try {
        return await fetchJSON(url);
    } catch (error) {
        console.warn("Optional data unavailable:", url, error);
        return null;
    }
}

async function findLocation(search) {
    const parts = search.split(",").map(part => part.trim());
    const city = parts[0];
    const state = parts[1]?.toLowerCase();
    const targetState = stateNames[state] || state;

    const url =
        "https://geocoding-api.open-meteo.com/v1/search" +
        "?name=" + encodeURIComponent(city) +
        "&count=100&language=en&format=json&countryCode=US";

    const data = await fetchJSON(url);

    const results = (data.results || []).filter(
        result => result.country_code === "US"
    );

    let location;

    if (targetState) {
        location = results.find(result =>
            result.admin1?.toLowerCase() === targetState
        );
    } else {
        location = results.find(result =>
            result.name.toLowerCase() === city.toLowerCase() &&
            result.admin1 === "California"
        ) || results[0];
    }

    if (!location) {
        throw new Error("City not found. Try City, State.");
    }

    return location;
}

// Extended Open-Meteo weather forecast

function getExtendedWeather(lat, lon, timezone) {
    const hourly = [
        "temperature_2m",
        "relative_humidity_2m",
        "apparent_temperature",
        "dew_point_2m",
        "precipitation_probability",
        "precipitation",
        "weather_code",
        "pressure_msl",
        "cloud_cover",
        "visibility",
        "wind_speed_10m",
        "wind_direction_10m",
        "wind_gusts_10m",
        "is_day"
    ].join(",");

    const daily = [
        "weather_code",
        "temperature_2m_max",
        "temperature_2m_min",
        "sunrise",
        "sunset",
        "uv_index_max",
        "precipitation_sum",
        "precipitation_probability_max",
        "wind_speed_10m_max",
        "wind_gusts_10m_max",
        "wind_direction_10m_dominant"
    ].join(",");

    const current = [
        "apparent_temperature",
        "pressure_msl",
        "cloud_cover",
        "wind_gusts_10m",
        "relative_humidity_2m",
        "temperature_2m",
        "wind_speed_10m",
        "wind_direction_10m",
        "weather_code",
        "is_day"
    ].join(",");

    const url =
        "https://api.open-meteo.com/v1/forecast" +
        "?latitude=" + lat +
        "&longitude=" + lon +
        "&current=" + current +
        "&hourly=" + hourly +
        "&daily=" + daily +
        "&temperature_unit=fahrenheit" +
        "&wind_speed_unit=mph" +
        "&precipitation_unit=inch" +
        "&timezone=" + encodeURIComponent(timezone) +
        "&forecast_days=7";

    return optionalFetch(url);
}

// Air quality forecasts

function getAirQuality(lat, lon, timezone) {
    const variables = "us_aqi,pm2_5,pm10,uv_index";

    const url =
        "https://air-quality-api.open-meteo.com/v1/air-quality" +
        "?latitude=" + lat +
        "&longitude=" + lon +
        "&current=" + variables +
        "&hourly=" + variables +
        "&timezone=" + encodeURIComponent(timezone) +
        "&forecast_days=5";

    return optionalFetch(url);
}

// Live clock

function updateClock() {
    $("localClock").textContent =
        new Date().toLocaleString("en-US", {
            timeZone: activeTimezone,
            weekday: "long",
            month: "long",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit",
            second: "2-digit",
            timeZoneName: "short"
        });

    const date = getLocalDate(activeTimezone);

    if (
        lastLocalDate &&
        date !== lastLocalDate &&
        !loading
    ) {
        lastLocalDate = date;
        getWeather(activeCity, true);
    }
}

// Metric card generator

function metricCard(label, value, status = "", progress = null,
    color = "#67e8f9", uv = false) {

    let bar = "";

    if (Number.isFinite(progress)) {
        const percentage = clamp(progress, 0, 100);

        if (uv) {
            bar = `
                <div class="progress-track uv-track">
                    <div class="uv-marker"
                        style="left:calc(${percentage}% - 2px)">
                    </div>
                </div>`;
        } else {
            bar = `
                <div class="progress-track">
                    <div class="progress-fill"
                        style="width:${percentage}%;
                        background:${color}">
                    </div>
                </div>`;
        }
    }

    return `
        <div class="detail-card">
            <p>${escapeHTML(label)}</p>
            <h3>${escapeHTML(value)}</h3>
            ${status
                ? `<p class="metric-status">${escapeHTML(status)}</p>`
                : ""}
            ${bar}
        </div>
    `;
}

// Official severe weather alerts

function renderAlerts(element, alerts, date = null) {
    element.innerHTML = "";

    if (alerts === null) {
        element.textContent = "Official weather alerts unavailable.";
        return;
    }

    const relevant = alerts.filter(alert => {
        if (!date) return true;

        const start = alert.onset || alert.effective;
        const end = alert.ends || alert.expires;

        const startDate = start
            ? getLocalDate(activeTimezone, new Date(start))
            : "";

        const endDate = end
            ? getLocalDate(activeTimezone, new Date(end))
            : "9999-12-31";

        return date >= startDate && date <= endDate;
    });

    relevant.forEach(alert => {
        const card = document.createElement("article");

        card.className = "alert-card";

        if (["Severe", "Extreme"].includes(alert.severity)) {
            card.classList.add("alert-warning");
        }

        const expires = alert.ends || alert.expires;

        card.innerHTML = `
            <h3>⚠️ ${escapeHTML(alert.event)}</h3>
            <p>${escapeHTML(alert.headline || "")}</p>
            <p>
                ${expires
                    ? "Until " + escapeHTML(
                        new Date(expires).toLocaleString("en-US", {
                            timeZone: activeTimezone,
                            timeZoneName: "short"
                        })
                    )
                    : ""}
            </p>
            <details>
                <summary>View official alert details</summary>
                <p class="alert-description">
                    ${escapeHTML(alert.description || "")}
                </p>
                <p class="alert-description">
                    ${escapeHTML(alert.instruction || "")}
                </p>
            </details>
        `;

        element.appendChild(card);
    });
}

// Organize NWS forecast periods

function organizeForecast(periods) {
    const days = {};

    periods.forEach(period => {
        const date = period.startTime.substring(0, 10);

        if (!days[date]) {
            days[date] = {
                date,
                high: null,
                low: null,
                description: "",
                daySummary: "",
                nightSummary: "",
                precipitation: null
            };
        }

        const day = days[date];

        if (period.isDaytime) {
            day.high = period.temperature;
            day.description = period.shortForecast;
            day.daySummary = period.detailedForecast;
        } else {
            day.low = period.temperature;
            day.nightSummary = period.detailedForecast;

            if (!day.description) {
                day.description = period.shortForecast;
            }
        }

        const probability =
            period.probabilityOfPrecipitation?.value;

        if (Number.isFinite(probability)) {
            day.precipitation = maximum([
                day.precipitation,
                probability
            ]);
        }
    });

    return Object.values(days)
        .filter(day =>
            day.date >= lastLocalDate &&
            day.high !== null &&
            day.low !== null
        )
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(0, 5);
}

function renderForecast(days) {
    $("forecast").innerHTML = "";

    days.forEach(day => {
        const card = document.createElement("button");

        card.type = "button";
        card.className = "forecast-card";

        card.setAttribute(
            "aria-label",
            "View detailed forecast for " + formatDate(day.date, true)
        );

        card.innerHTML = `
            <p>${escapeHTML(formatDate(day.date))}</p>

            <div class="forecast-icon">
                ${getWeatherIcon(day.description)}
            </div>

            <p class="forecast-high">${day.high}°</p>
            <p class="low">${day.low}°</p>

            <p class="forecast-date">
                💧 ${formatValue(day.precipitation, "%")}
            </p>

            <p class="forecast-more">View details ›</p>
        `;

        card.addEventListener("click", () => openDay(day.date));

        $("forecast").appendChild(card);
    });
}

// Current weather cards

function renderCurrentMetrics(current, extended, air) {
    const extra = extended?.current || {};
    const hourly = extended?.hourly || {};
    const daily = extended?.daily || {};
    const airCurrent = air?.current || {};

    const index = hourly.time?.indexOf(
        getLocalHour(activeTimezone)
    ) ?? -1;

    const dayIndex = daily.time?.indexOf(
        getLocalDate(activeTimezone)
    ) ?? -1;

    const humidity = current.relativeHumidity?.value;
    const visibility = hourly.visibility?.[index];

    $("currentMetrics").innerHTML = [

        metricCard("🌡️ Feels Like",
            formatValue(extra.apparent_temperature, "°F")),

        metricCard("💧 Humidity",
            formatValue(humidity, "%"), "", humidity),

        metricCard("💨 Wind Speed", current.windSpeed),

        metricCard("🧭 Wind Direction", current.windDirection),

        metricCard("☀️ UV Index",
            formatValue(airCurrent.uv_index, "", 1),
            getUVStatus(airCurrent.uv_index),
            airCurrent.uv_index * 100 / 11,
            "", true),

        metricCard("🏭 Air Quality",
            formatValue(airCurrent.us_aqi),
            getAQIStatus(airCurrent.us_aqi),
            airCurrent.us_aqi / 5,
            getAQIColor(airCurrent.us_aqi)),

        metricCard("🌫️ PM10 Particles",
            formatValue(airCurrent.pm10, " µg/m³", 1)),

        metricCard("🌧️ Chance of Rain / Snow",
            formatValue(current.probabilityOfPrecipitation?.value, "%")),

        metricCard("👁️ Visibility",
            formatValue(
                Number.isFinite(visibility)
                    ? visibility / 1609.344
                    : null,
                " mi", 1
            )),

        metricCard("📊 Air Pressure",
            formatValue(extra.pressure_msl, " hPa")),

        metricCard("💦 Dew Point",
            formatValue(hourly.dew_point_2m?.[index], "°F")),

        metricCard("☁️ Cloud Coverage",
            formatValue(extra.cloud_cover, "%")),

        metricCard("🌬️ Wind Gusts",
            formatValue(extra.wind_gusts_10m, " mph")),

        metricCard("🌫️ PM2.5 Particles",
            formatValue(airCurrent.pm2_5, " µg/m³", 1)),

        metricCard("🌅 Sunrise",
            formatLocalTime(daily.sunrise?.[dayIndex])),

        metricCard("🌇 Sunset",
            formatLocalTime(daily.sunset?.[dayIndex]))

    ].join("");
}

// Main weather request

async function getWeather(city, automatic = false) {
    if (loading) return;

    loading = true;
    button.disabled = true;

    message.textContent = automatic
        ? "Updating weather..."
        : "Loading weather...";

    try {
        const location = await findLocation(city);

        const lat = location.latitude.toFixed(4);
        const lon = location.longitude.toFixed(4);

        const points = await fetchJSON(
            `https://api.weather.gov/points/${lat},${lon}`
        );

        const timezone = points.properties.timeZone;

        const [
            dailyData,
            hourlyData,
            extended,
            air,
            alertsData
        ] = await Promise.all([

            fetchJSON(points.properties.forecast),

            fetchJSON(points.properties.forecastHourly),

            getExtendedWeather(lat, lon, timezone),

            getAirQuality(lat, lon, timezone),

            optionalFetch(
                `https://api.weather.gov/alerts/active?point=${lat},${lon}`
            )
        ]);

        const now = Date.now();

        const current = hourlyData.properties.periods.find(period =>
            new Date(period.startTime).getTime() <= now &&
            new Date(period.endTime).getTime() > now
        ) || hourlyData.properties.periods[0];

        if (!current) {
            throw new Error("No hourly forecast available.");
        }

        activeCity = city;
        activeTimezone = timezone;
        lastLocalDate = getLocalDate(timezone);

        const days = organizeForecast(
            dailyData.properties.periods
        );

        const alerts = alertsData
            ? (alertsData.features || []).map(item => item.properties)
            : null;

        weatherData = {
            location,
            lat: Number(lat),
            lon: Number(lon),
            current,
            days,
            extended,
            air,
            alerts,
            nwsHourly: hourlyData.properties.periods
        };

        $("cityName").textContent =
            location.name + ", " + location.admin1;

        $("temperature").textContent =
            current.temperature + "°" + current.temperatureUnit;

        $("description").textContent = current.shortForecast;

        $("weatherIcon").textContent =
            getWeatherIcon(current.shortForecast, current.isDaytime);

        updateBackground(
            current.shortForecast,
            current.isDaytime
        );

        updateClock();

        renderAlerts($("mainAlerts"), alerts);

        renderForecast(days);

        renderCurrentMetrics(current, extended, air);

        $("updated").textContent =
            "NWS hourly forecast valid: " +
            new Date(current.startTime).toLocaleString("en-US", {
                timeZone: activeTimezone,
                timeZoneName: "short"
            }) +
            " | Refreshed: " +
            new Date().toLocaleTimeString("en-US", {
                timeZone: activeTimezone
            }) +
            " | Auto-refresh: 5 min";

        weatherSection.hidden = false;
        message.textContent = "";

        if (dialog.open && selectedDate) {
            if (days.some(day => day.date === selectedDate)) {
                renderDay(selectedDate);
            } else {
                dialog.close();
            }
        }

    } catch (error) {
        console.error(error);

        message.textContent = error.name === "AbortError"
            ? "Request timed out. Please try again."
            : error.message;

    } finally {
        loading = false;
        button.disabled = false;
    }
}

// Extract hourly data for selected date

function getDayHours(date) {
    const hourly = weatherData.extended?.hourly;

    if (!hourly?.time) {
        return weatherData.nwsHourly
            .filter(period =>
                getLocalDate(
                    activeTimezone,
                    new Date(period.startTime)
                ) === date
            )
            .map(period => ({
                time: new Date(period.startTime)
                    .toLocaleTimeString("en-US", {
                        timeZone: activeTimezone,
                        hour: "numeric"
                    }),
                temperature: period.temperature,
                description: period.shortForecast,
                probability: period.probabilityOfPrecipitation?.value,
                isDay: period.isDaytime
            }));
    }

    return hourly.time
        .map((time, index) => ({
            time,
            index
        }))
        .filter(item => item.time.startsWith(date))
        .map(({time, index}) => ({
            time: formatLocalTime(time),
            temperature: hourly.temperature_2m?.[index],
            description: weatherCodeDescription(
                hourly.weather_code?.[index]
            ),
            probability: hourly.precipitation_probability?.[index],
            precipitation: hourly.precipitation?.[index],
            humidity: hourly.relative_humidity_2m?.[index],
            feelsLike: hourly.apparent_temperature?.[index],
            dewPoint: hourly.dew_point_2m?.[index],
            pressure: hourly.pressure_msl?.[index],
            cloud: hourly.cloud_cover?.[index],
            visibility: hourly.visibility?.[index],
            wind: hourly.wind_speed_10m?.[index],
            direction: hourly.wind_direction_10m?.[index],
            gusts: hourly.wind_gusts_10m?.[index],
            isDay: hourly.is_day?.[index] === 1
        }));
}

// Hourly temperature chart

function renderHourly(hours) {
    const container = $("hourlyForecast");

    if (!hours.length) {
        container.textContent = "Hourly forecast unavailable.";
        return;
    }

    const cellWidth = 85;
    const width = hours.length * cellWidth;

    const temperatures = hours.map(hour => hour.temperature);

    const min = minimum(temperatures) ?? 0;
    const max = maximum(temperatures) ?? 1;
    const range = Math.max(max - min, 1);

    const points = hours.map((hour, index) => {
        if (!Number.isFinite(hour.temperature)) return null;

        return {
            x: index * cellWidth + cellWidth / 2,
            y: 70 - (hour.temperature - min) / range * 50
        };
    });

    let path = "";
    let previous = null;

    points.forEach(point => {
        if (!point) {
            previous = null;
            return;
        }

        path += `${previous ? "L" : "M"}${point.x},${point.y} `;
        previous = point;
    });

    container.innerHTML = `
        <div class="hourly-grid"
            style="width:${width}px;
            grid-template-columns:repeat(${hours.length}, ${cellWidth}px)">

            ${hours.map(hour => `
                <div class="hour-cell">
                    <div class="hour-time">
                        ${escapeHTML(hour.time)}
                    </div>
                    <div class="hour-icon">
                        ${getWeatherIcon(hour.description, hour.isDay)}
                    </div>
                    <div class="hour-temp">
                        ${formatValue(hour.temperature, "°")}
                    </div>
                    <div class="hour-rain">
                        💧 ${formatValue(hour.probability, "%")}
                    </div>
                </div>
            `).join("")}

        </div>

        <svg class="temperature-chart"
            width="${width}" height="95"
            viewBox="0 0 ${width} 95"
            aria-label="Hourly temperature graph">

            <path d="${path}" stroke="#facc15"
                stroke-width="3" fill="none"/>

            ${points.filter(Boolean).map(point => `
                <circle cx="${point.x}" cy="${point.y}"
                    r="4" fill="white"/>
            `).join("")}

        </svg>
    `;
}

// Precipitation bar chart

function renderRainChart(hours) {
    const container = $("rainChart");

    if (!hours.some(hour => Number.isFinite(hour.precipitation))) {
        container.textContent = "Precipitation amounts unavailable.";
        return;
    }

    const max = Math.max(
        maximum(hours.map(hour => hour.precipitation)) ?? 0,
        0.01
    );

    const width = hours.length * 85;

    container.innerHTML = `
        <div class="rain-grid"
            style="width:${width}px;
            grid-template-columns:repeat(${hours.length},85px)">

            ${hours.map(hour => {
                const value = hour.precipitation;

                const height = Number.isFinite(value)
                    ? clamp(value / max * 100, 0, 100)
                    : 0;

                return `
                    <div class="rain-column">

                        <div class="hour-time">
                            ${escapeHTML(hour.time)}
                        </div>

                        <div class="rain-track">
                            <div class="rain-bar"
                                style="height:${height}%">
                            </div>
                        </div>

                        <div class="rain-amount">
                            ${formatValue(value, " in", 2)}
                        </div>

                    </div>
                `;
            }).join("")}

        </div>
    `;
}

// Daily air quality statistics

function getDailyAir(date) {
    const hourly = weatherData.air?.hourly || {};

    const indices = (hourly.time || [])
        .map((time, index) => ({time, index}))
        .filter(item => item.time.startsWith(date))
        .map(item => item.index);

    return {
        aqi: maximum(indices.map(i => hourly.us_aqi?.[i])),
        pm25: average(indices.map(i => hourly.pm2_5?.[i])),
        pm10: average(indices.map(i => hourly.pm10?.[i])),
        uv: maximum(indices.map(i => hourly.uv_index?.[i]))
    };
}

// Daily metric cards

function renderDailyMetrics(date, hours, day) {
    const daily = weatherData.extended?.daily || {};
    const index = daily.time?.indexOf(date) ?? -1;

    const air = getDailyAir(date);

    const avgHumidity = average(hours.map(hour => hour.humidity));
    const avgPressure = average(hours.map(hour => hour.pressure));

    const uv = daily.uv_index_max?.[index] ?? air.uv;

    const direction = daily.wind_direction_10m_dominant?.[index];

    const maxWind = daily.wind_speed_10m_max?.[index]
        ?? maximum(hours.map(hour => hour.wind));

    const visibility = minimum(hours.map(hour => hour.visibility));

    $("dayMetrics").innerHTML = [

        metricCard("🌡️ Feels Like",
            formatValue(average(hours.map(h => h.feelsLike)), "°F"),
            "Daily average"),

        metricCard("💧 Humidity",
            formatValue(avgHumidity, "%"),
            "Daily average", avgHumidity),

        metricCard("☀️ UV Index",
            formatValue(uv, "", 1),
            getUVStatus(uv) + (Number.isFinite(uv) ? " · Daily maximum" : ""),
            uv * 100 / 11, "", true),

        metricCard("🏭 Air Quality",
            formatValue(air.aqi),
            Number.isFinite(air.aqi)
                ? getAQIStatus(air.aqi) + " · Daily maximum"
                : "",
            air.aqi / 5, getAQIColor(air.aqi)),

        metricCard("🌫️ PM2.5",
            formatValue(air.pm25, " µg/m³", 1),
            "Daily average"),

        metricCard("🌫️ PM10",
            formatValue(air.pm10, " µg/m³", 1),
            "Daily average"),

        metricCard("🌧️ Precipitation Chance",
            formatValue(
                daily.precipitation_probability_max?.[index]
                    ?? day.precipitation,
                "%"
            ), "Daily maximum"),

        metricCard("🌧️ Precipitation Total",
            formatValue(daily.precipitation_sum?.[index], " in", 2)),

        metricCard("👁️ Visibility",
            formatValue(
                Number.isFinite(visibility)
                    ? visibility / 1609.344
                    : null,
                " mi", 1
            ), "Daily minimum"),

        metricCard("💦 Dew Point",
            formatValue(average(hours.map(h => h.dewPoint)), "°F"),
            "Daily average"),

        metricCard("☁️ Cloud Coverage",
            formatValue(average(hours.map(h => h.cloud)), "%"),
            "Daily average"),

        metricCard("🌬️ Wind Gusts",
            formatValue(
                daily.wind_gusts_10m_max?.[index]
                    ?? maximum(hours.map(h => h.gusts)),
                " mph"
            ), "Daily maximum")

    ].join("");

    renderWindCompass(maxWind, direction);
    renderPressureGauge(avgPressure);

    renderSun(
        daily.sunrise?.[index],
        daily.sunset?.[index]
    );
}

// Wind compass

function renderWindCompass(speed, direction) {
    const available = Number.isFinite(direction);

    $("windCompass").innerHTML = `
        <svg class="gauge-svg" viewBox="0 0 200 200"
            aria-label="Dominant wind direction">

            <circle cx="100" cy="100" r="76"
                stroke="#8197b3" stroke-width="10"
                fill="none"/>

            <text x="100" y="14" text-anchor="middle"
                font-size="13" fill="#f87171">N</text>

            <text x="100" y="196" text-anchor="middle"
                font-size="13" fill="white">S</text>

            <text x="8" y="104" text-anchor="middle"
                font-size="13" fill="white">W</text>

            <text x="192" y="104" text-anchor="middle"
                font-size="13" fill="white">E</text>

            ${available ? `
                <g transform="rotate(${direction} 100 100)">
                    <path d="M100 23 L89 47 L111 47 Z"
                        fill="#7dd3fc"/>
                </g>
            ` : ""}

            <text x="100" y="96" text-anchor="middle"
                font-size="29" fill="white">
                ${Number.isFinite(speed) ? Math.round(speed) : "N/A"}
            </text>

            <text x="100" y="119" text-anchor="middle"
                font-size="15" fill="white">mph</text>

            <text x="100" y="143" text-anchor="middle"
                font-size="14" fill="#7dd3fc">
                ${available ? compassDirection(direction) : "N/A"}
            </text>

        </svg>

        <p class="subtitle">Maximum wind speed · Dominant direction</p>
    `;
}

// Pressure gauge

function renderPressureGauge(pressure) {
    const inHg = Number.isFinite(pressure)
        ? pressure * 0.029529983
        : null;

    const fraction = Number.isFinite(pressure)
        ? clamp((pressure - 950) / 100, 0, 1)
        : 0;

    $("pressureGauge").innerHTML = `
        <svg class="gauge-svg" viewBox="0 0 200 200"
            aria-label="Average sea-level atmospheric pressure">

            <path d="M45 158 A78 78 0 1 1 155 158"
                stroke="#425b78"
                stroke-width="12"
                fill="none"
                stroke-linecap="round"/>

            <path d="M45 158 A78 78 0 1 1 155 158"
                pathLength="100"
                stroke="#a5d8f3"
                stroke-width="12"
                fill="none"
                stroke-dasharray="${fraction * 100} 100"
                stroke-linecap="round"/>

            <text x="100" y="100" text-anchor="middle"
                font-size="30" fill="white">
                ${Number.isFinite(inHg) ? inHg.toFixed(2) : "N/A"}
            </text>

            <text x="100" y="125" text-anchor="middle"
                font-size="17" fill="white">inHg</text>

        </svg>

        <p class="subtitle">
            ${formatValue(pressure, " hPa")} · Daily average
        </p>
    `;
}

// Sunrise and sunset

function renderSun(sunrise, sunset) {
    $("sunChart").innerHTML = `
        <svg class="sun-svg" viewBox="0 0 400 150"
            aria-label="Illustrative daylight arc">

            <path d="M15 125 Q200 -95 385 125"
                fill="none"
                stroke="#facc15"
                stroke-width="4"/>

            <path d="M15 125 H385"
                stroke="#8296ad"
                stroke-width="1"
                stroke-dasharray="5 5"/>

            <circle cx="200" cy="15" r="10"
                fill="#facc15"/>

            <circle cx="15" cy="125" r="5"
                fill="#fbbf24"/>

            <circle cx="385" cy="125" r="5"
                fill="#fbbf24"/>

        </svg>

        <div class="sun-times">
            <div>
                <span class="subtitle">🌅 Sunrise</span>
                <strong>${formatLocalTime(sunrise)}</strong>
            </div>
            <div>
                <span class="subtitle">🌇 Sunset</span>
                <strong>${formatLocalTime(sunset)}</strong>
            </div>
        </div>
    `;
}

// Convert local calendar date to UTC instant

function localMidnight(date, timezone) {
    const target = Date.parse(date + "T00:00:00Z");
    let guess = target;

    for (let i = 0; i < 3; i++) {
        const parts = new Intl.DateTimeFormat("en-US", {
            timeZone: timezone,
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hourCycle: "h23"
        }).formatToParts(new Date(guess));

        const v = Object.fromEntries(
            parts.map(part => [part.type, part.value])
        );

        const represented = Date.UTC(
            Number(v.year),
            Number(v.month) - 1,
            Number(v.day),
            Number(v.hour),
            Number(v.minute),
            Number(v.second)
        );

        guess += target - represented;
    }

    return new Date(guess);
}

// Moon phase and moonrise/moonset

function renderMoon(date) {
    if (!window.SunCalc) {
        $("moonInfo").textContent = "Astronomy data unavailable.";
        return;
    }

    const {lat, lon} = weatherData;

    const start = localMidnight(date, activeTimezone);

    const nextDate = new Date(date + "T12:00:00Z");
    nextDate.setUTCDate(nextDate.getUTCDate() + 1);

    const end = localMidnight(
        nextDate.toISOString().slice(0, 10),
        activeTimezone
    );

    const midpoint = new Date(
        (start.getTime() + end.getTime()) / 2
    );

    const moon = SunCalc.getMoonIllumination(midpoint);

    const phases = [
        ["🌑", "New Moon"],
        ["🌒", "Waxing Crescent"],
        ["🌓", "First Quarter"],
        ["🌔", "Waxing Gibbous"],
        ["🌕", "Full Moon"],
        ["🌖", "Waning Gibbous"],
        ["🌗", "Last Quarter"],
        ["🌘", "Waning Crescent"]
    ];

    const phase = phases[Math.round(moon.phase * 8) % 8];

    // Check UTC dates overlapping the selected local day.

    const events = {
        rise: [],
        set: []
    };

    const utcStart = new Date(start);
    utcStart.setUTCHours(0, 0, 0, 0);

    for (
        let day = new Date(utcStart);
        day < end;
        day.setUTCDate(day.getUTCDate() + 1)
    ) {
        const times = SunCalc.getMoonTimes(
            day, lat, lon, true
        );

        ["rise", "set"].forEach(type => {
            const event = times[type];

            if (event && event >= start && event < end) {
                events[type].push(event);
            }
        });
    }

    const formatMoonTime = event => event
        ? event.toLocaleTimeString("en-US", {
            timeZone: activeTimezone,
            hour: "numeric",
            minute: "2-digit"
        })
        : "No event this day";

    $("moonInfo").innerHTML = `
        <div class="moon-layout">

            <div>
                <div class="moon-symbol">${phase[0]}</div>
                <p>${phase[1]}</p>
                <p class="subtitle">
                    ${Math.round(moon.fraction * 100)}% illuminated
                </p>
            </div>

            <div class="moon-times">

                <span class="subtitle">Moonrise</span>
                <strong>${formatMoonTime(events.rise[0])}</strong>

                <span class="subtitle">Moonset</span>
                <strong>${formatMoonTime(events.set[0])}</strong>

            </div>

        </div>
    `;
}

// Interactive live radar

function renderRadar() {
    if (!window.L) {
        $("radarStatus").textContent = "Map service unavailable.";
        return;
    }

    const {lat, lon} = weatherData;

    if (!radarMap) {
        radarMap = L.map("radarMap", {
            scrollWheelZoom: false
        }).setView([lat, lon], 8);

        L.tileLayer(
            "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
            {
                maxZoom: 19,
                attribution: "&copy; OpenStreetMap contributors"
            }
        ).addTo(radarMap);

        radarLayer = L.tileLayer(
            "https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/nexrad-n0q/{z}/{x}/{y}.png",
            {
                opacity: 0.65,
                maxNativeZoom: 10,
                attribution: "Radar: Iowa Environmental Mesonet"
            }
        ).addTo(radarMap);

        radarLayer.on("tileerror", () => {
            $("radarStatus").textContent =
                "Some radar imagery is temporarily unavailable.";
        });

        locationMarker = L.circleMarker([lat, lon], {
            radius: 7,
            color: "#ffffff",
            fillColor: "#2563eb",
            fillOpacity: 1
        }).addTo(radarMap);

    } else {
        radarMap.setView([lat, lon], 8);
        locationMarker.setLatLng([lat, lon]);
        radarLayer.redraw();
    }

    locationMarker.unbindTooltip();

    const tooltip = document.createElement("span");
    tooltip.textContent = weatherData.location.name;

    locationMarker.bindTooltip(tooltip);

    $("radarStatus").textContent =
        "Latest available radar · Drag or zoom to explore";

    requestAnimationFrame(() => {
        radarMap.invalidateSize();
    });
}

// Render the expanded daily forecast

function renderDay(date) {
    const day = weatherData.days.find(item => item.date === date);

    if (!day) return;

    selectedDate = date;

    const hours = getDayHours(date);

    $("dayTitle").textContent = formatDate(date, true);

    $("dayLocation").textContent =
        weatherData.location.name + ", " +
        weatherData.location.admin1;

    $("dayIcon").textContent =
        getWeatherIcon(day.description);

    $("dayTemperature").textContent =
        day.high + "°F";

    $("dayDescription").textContent = day.description;

    $("dayHighLow").textContent =
        "High " + day.high + "° · Low " + day.low + "°";

    $("daySummary").textContent =
        (day.daySummary || "") +
        (day.nightSummary
            ? " Tonight: " + day.nightSummary
            : "");

    renderAlerts(
        $("dayAlerts"),
        weatherData.alerts,
        date
    );

    renderHourly(hours);
    renderRainChart(hours);
    renderDailyMetrics(date, hours, day);
    renderMoon(date);
}

function openDay(date) {
    if (!weatherData) return;

    renderDay(date);

    if (!dialog.open) {
        dialog.showModal();
    }

    dialog.scrollTop = 0;

    document.body.style.overflow = "hidden";

    renderRadar();
}

// Event listeners

$("closeDialog").addEventListener("click", () => {
    dialog.close();
});

dialog.addEventListener("close", () => {
    document.body.style.overflow = "";
    selectedDate = null;
});

dialog.addEventListener("click", event => {
    if (event.target === dialog) {
        const rect = dialog.getBoundingClientRect();

        if (
            event.clientX < rect.left ||
            event.clientX > rect.right ||
            event.clientY < rect.top ||
            event.clientY > rect.bottom
        ) {
            dialog.close();
        }
    }
});

form.addEventListener("submit", event => {
    event.preventDefault();

    const city = cityInput.value.trim();

    if (city) {
        getWeather(city);
    }
});

// Automatic updates

setInterval(updateClock, 1000);

setInterval(() => {
    getWeather(activeCity, true);
}, 300000);

document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
        getWeather(activeCity, true);
    }
});

// Default location

cityInput.value = activeCity;
getWeather(activeCity);
