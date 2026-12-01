
const form = document.getElementById("searchForm");
const cityInput = document.getElementById("cityInput");
const weatherSection = document.getElementById("weather");
const message = document.getElementById("message");
const button = form.querySelector("button");

let activeCity = "Glendale, California";
let activeTimezone = "America/Los_Angeles";
let lastLocalDate = "";
let loading = false;

// Dynamic weather backgrounds
const backgrounds = {
    sunny: "https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05",
    cloudy: "https://images.unsplash.com/photo-1534088568595-a066f410bcda",
    rain: "https://images.unsplash.com/photo-1519692933481-e162a57d6721",
    snow: "https://images.unsplash.com/photo-1418985991508-e47386d96a71",
    night: "https://images.unsplash.com/photo-1475274047050-1d0c0975c63e",
    storm: "https://images.unsplash.com/photo-1605727216801-e27ce1d0cc28"
};

let backgroundRequest = 0;

function updateBackground(description, isDay) {
    const text = description.toLowerCase();
    let theme = "sunny";

    if (text.includes("thunder")) {
        theme = "storm";
    } else if (text.includes("snow") || text.includes("sleet")) {
        theme = "snow";
    } else if (text.includes("rain") || text.includes("shower")) {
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

    const image = backgrounds[theme] +
        "?auto=format&fit=crop&w=1920&q=85";

    const request = ++backgroundRequest;
    const preload = new Image();

    preload.onload = function() {
        if (request !== backgroundRequest) return;

        document.body.style.backgroundImage =
            `linear-gradient(
                rgba(5,15,30,0.35),
                rgba(5,15,30,0.70)
            ), url("${image}")`;
    };

    preload.src = image;
}

// Create live local clock
const clock = document.createElement("p");
clock.id = "localClock";
clock.className = "subtitle";
clock.style.fontSize = "15px";

document.getElementById("cityName").after(clock);

// Weather icons
function getWeatherIcon(description, isDay = true) {
    const text = description.toLowerCase();

    if (text.includes("thunder")) return "⛈️";
    if (text.includes("snow")) return "❄️";
    if (text.includes("rain") || text.includes("shower"))
        return "🌧️";
    if (text.includes("fog")) return "🌫️";

    if (text.includes("partly") || text.includes("mostly sunny"))
        return isDay ? "🌤️" : "☁️";

    if (text.includes("cloud") || text.includes("overcast"))
        return "☁️";

    if (text.includes("sunny") || text.includes("clear"))
        return isDay ? "☀️" : "🌙";

    return "🌡️";
}

// Get local date
function getLocalDate(timezone) {
    const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: timezone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).formatToParts(new Date());

    const values = Object.fromEntries(
        parts.map(part => [part.type, part.value])
    );

    return `${values.year}-${values.month}-${values.day}`;
}

// Update live clock
function updateClock() {
    clock.textContent = new Date().toLocaleString("en-US", {
        timeZone: activeTimezone,
        weekday: "long",
        month: "long",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        second: "2-digit",
        timeZoneName: "short"
    });

    const currentDate = getLocalDate(activeTimezone);

    if (
        lastLocalDate &&
        currentDate !== lastLocalDate &&
        !loading
    ) {
        lastLocalDate = currentDate;
        getWeather(activeCity, true);
    }
}

// Fetch JSON from APIs
async function fetchJSON(url) {
    const response = await fetch(url, {
        signal: AbortSignal.timeout(15000)
    });

    if (!response.ok) {
        throw new Error("API request failed: " + response.status);
    }

    return response.json();
}

// Convert city name to coordinates
async function findLocation(search) {
    const parts = search.split(",").map(part => part.trim());
    const city = parts[0];
    const state = parts[1]?.toLowerCase();

    const geoURL =
        "https://geocoding-api.open-meteo.com/v1/search" +
        "?name=" + encodeURIComponent(city) +
        "&count=100&language=en&format=json&countryCode=US";

    const geoData = await fetchJSON(geoURL);

    const results = (geoData.results || []).filter(
        result => result.country_code === "US"
    );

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

    const targetState = stateNames[state] || state;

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

// Safely update weather cards
function setValue(id, value) {
    const element = document.getElementById(id);

    if (element) {
        element.textContent = value ?? "Unavailable";
    }
}

// Format numerical values
function formatValue(value, unit = "", decimals = 0) {
    if (value == null || !Number.isFinite(value)) {
        return "Unavailable";
    }

    return value.toFixed(decimals) + unit;
}

// UV index categories
function getUVStatus(value) {
    if (value == null) return "";
    if (value < 3) return "Low";
    if (value < 6) return "Moderate";
    if (value < 8) return "High";
    if (value < 11) return "Very High";
    return "Extreme";
}

// US Air Quality Index categories
function getAQIStatus(value) {
    if (value == null) return "";
    if (value <= 50) return "Good";
    if (value <= 100) return "Moderate";
    if (value <= 150) return "Unhealthy for Sensitive Groups";
    if (value <= 200) return "Unhealthy";
    if (value <= 300) return "Very Unhealthy";
    return "Hazardous";
}

// Format sunrise and sunset
function formatLocalTime(value) {
    if (!value) return "Unavailable";

    const time = value.split("T")[1];

    if (!time) return "Unavailable";

    const [hours, minutes] = time.split(":").map(Number);

    const period = hours >= 12 ? "PM" : "AM";
    const hour = hours % 12 || 12;

    return `${hour}:${String(minutes).padStart(2, "0")} ${period}`;
}

// Match current local hour
function getHourlyIndex(times, timezone) {
    if (!times?.length) return -1;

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

    const target =
        `${values.year}-${values.month}-${values.day}T${values.hour}:00`;

    return times.indexOf(target);
}

// Advanced weather and environmental data
async function getAdvancedWeather(latitude, longitude, timezone) {
    const coordinates =
        "?latitude=" + latitude +
        "&longitude=" + longitude;

    const weatherURL =
        "https://api.open-meteo.com/v1/forecast" +
        coordinates +
        "&current=apparent_temperature,pressure_msl,cloud_cover,wind_gusts_10m" +
        "&hourly=visibility,dew_point_2m" +
        "&daily=sunrise,sunset" +
        "&temperature_unit=fahrenheit" +
        "&wind_speed_unit=mph" +
        "&timezone=" + encodeURIComponent(timezone) +
        "&forecast_days=2";

    // Air quality API including PM10
    const airURL =
        "https://air-quality-api.open-meteo.com/v1/air-quality" +
        coordinates +
        "&current=us_aqi,pm2_5,pm10,uv_index" +
        "&timezone=" + encodeURIComponent(timezone);

    const [weatherResult, airResult] = await Promise.allSettled([
        fetchJSON(weatherURL),
        fetchJSON(airURL)
    ]);

    if (weatherResult.status === "fulfilled") {
        const data = weatherResult.value;
        const current = data.current || {};
        const hourly = data.hourly || {};
        const daily = data.daily || {};

        const index = getHourlyIndex(hourly.time, timezone);

        const visibility = hourly.visibility?.[index];
        const dewPoint = hourly.dew_point_2m?.[index];

        setValue("feelsLike",
            formatValue(current.apparent_temperature, "°F"));

        setValue("pressure",
            formatValue(current.pressure_msl, " hPa"));

        setValue("cloudCover",
            formatValue(current.cloud_cover, "%"));

        setValue("windGusts",
            formatValue(current.wind_gusts_10m, " mph"));

        setValue("visibility",
            visibility != null
                ? formatValue(visibility / 1609.344, " mi", 1)
                : "Unavailable");

        setValue("dewPoint",
            formatValue(dewPoint, "°F"));

        const dayIndex = daily.time?.indexOf(
            getLocalDate(timezone)
        ) ?? -1;

        setValue("sunrise",
            formatLocalTime(daily.sunrise?.[dayIndex]));

        setValue("sunset",
            formatLocalTime(daily.sunset?.[dayIndex]));

    } else {
        console.warn("Supplemental weather unavailable",
            weatherResult.reason);

        [
            "feelsLike", "pressure", "cloudCover",
            "windGusts", "visibility", "dewPoint",
            "sunrise", "sunset"
        ].forEach(id => setValue(id, "Unavailable"));
    }

    if (airResult.status === "fulfilled") {
        const air = airResult.value.current || {};

        setValue("aqi",
            formatValue(air.us_aqi));

        setValue("aqiStatus",
            getAQIStatus(air.us_aqi));

        setValue("uvIndex",
            formatValue(air.uv_index, "", 1));

        setValue("uvStatus",
            getUVStatus(air.uv_index));

        // Fine particulate matter
        setValue("pm25",
            formatValue(air.pm2_5, " µg/m³", 1));

        // PM10 particulate matter
        setValue("pm10",
            formatValue(air.pm10, " µg/m³", 1));

    } else {
        console.warn("Air quality unavailable",
            airResult.reason);

        setValue("aqi", "Unavailable");
        setValue("aqiStatus", "");
        setValue("uvIndex", "Unavailable");
        setValue("uvStatus", "");
        setValue("pm25", "Unavailable");
        setValue("pm10", "Unavailable");
    }
}

// Main weather function
async function getWeather(city, automatic = false) {
    if (loading) return;

    loading = true;
    button.disabled = true;

    message.textContent = automatic
        ? "Updating weather..."
        : "Loading weather...";

    if (!automatic) {
        weatherSection.hidden = true;
    }

    try {
        const location = await findLocation(city);

        const latitude = location.latitude.toFixed(4);
        const longitude = location.longitude.toFixed(4);

        const points = await fetchJSON(
            "https://api.weather.gov/points/" +
            latitude + "," + longitude
        );

        const [dailyData, hourlyData] = await Promise.all([
            fetchJSON(points.properties.forecast),
            fetchJSON(points.properties.forecastHourly)
        ]);

        const current = hourlyData.properties.periods[0];
        const periods = dailyData.properties.periods;

        activeTimezone = points.properties.timeZone;
        activeCity = city;
        lastLocalDate = getLocalDate(activeTimezone);

        const weatherValidTime = new Date(current.startTime);

        setValue("cityName",
            location.name + ", " + location.admin1);

        updateClock();

        updateBackground(
            current.shortForecast,
            current.isDaytime
        );

        setValue("temperature",
            current.temperature + "°" + current.temperatureUnit);

        setValue("weatherIcon",
            getWeatherIcon(
                current.shortForecast,
                current.isDaytime
            ));

        setValue("description", current.shortForecast);

        setValue("humidity",
            formatValue(current.relativeHumidity?.value, "%"));

        setValue("wind", current.windSpeed);

        setValue("windDirection", current.windDirection);

        setValue("precipitation",
            formatValue(
                current.probabilityOfPrecipitation?.value,
                "%"
            ));

        // Group daily forecast periods
        const days = {};

        periods.forEach(period => {
            const date = period.startTime.substring(0, 10);

            if (!days[date]) {
                days[date] = {
                    high: null,
                    low: null,
                    description: period.shortForecast,
                    isDay: period.isDaytime
                };
            }

            if (period.isDaytime) {
                days[date].high = period.temperature;
                days[date].description = period.shortForecast;
                days[date].isDay = true;
            } else {
                days[date].low = period.temperature;
            }
        });

        const forecast = document.getElementById("forecast");
        forecast.innerHTML = "";

        // Display five complete forecast days
        Object.entries(days)
            .filter(([date, day]) =>
                date >= lastLocalDate &&
                day.high !== null &&
                day.low !== null
            )
            .slice(0, 5)
            .forEach(([date, day]) => {
                const dayName = new Date(date + "T12:00:00Z")
                    .toLocaleDateString("en-US", {
                        weekday: "short",
                        timeZone: "UTC"
                    });

                const card = document.createElement("div");
                card.className = "forecast-card";

                card.innerHTML = `
                    <p>${dayName}</p>
                    <div class="forecast-icon">
                        ${getWeatherIcon(day.description, day.isDay)}
                    </div>
                    <p><strong>${day.high}°</strong></p>
                    <p class="low">${day.low}°</p>
                `;

                forecast.appendChild(card);
            });

        // Retrieve advanced weather data
        await getAdvancedWeather(
            latitude,
            longitude,
            activeTimezone
        );

        setValue("updated",
            "Forecast valid: " +
            weatherValidTime.toLocaleString("en-US", {
                timeZone: activeTimezone,
                timeZoneName: "short"
            }) +
            " | Refreshed: " +
            new Date().toLocaleTimeString("en-US", {
                timeZone: activeTimezone
            }) +
            " | Auto-refresh: 5 min"
        );

        // Data source attribution
        document.querySelector("footer").innerHTML =
            'Weather data: ' +
            '<a href="https://www.weather.gov/">' +
            'National Weather Service</a>' +
            ' | Supplemental data and geocoding: ' +
            '<a href="https://open-meteo.com/">Open-Meteo</a>' +
            ' | Air quality: CAMS / Open-Meteo' +
            ' | Photography: ' +
            '<a href="https://unsplash.com/">Unsplash</a>';

        weatherSection.hidden = false;
        message.textContent = "";

    } catch (error) {
        console.error(error);

        message.textContent =
            error.name === "TimeoutError"
                ? "Request timed out. Please try again."
                : error.message;

    } finally {
        loading = false;
        button.disabled = false;
    }
}

// Handle city search
form.addEventListener("submit", function(event) {
    event.preventDefault();

    const city = cityInput.value.trim();

    if (city) {
        getWeather(city);
    }
});

// Update clock every second
setInterval(updateClock, 1000);

// Refresh weather every five minutes
setInterval(() => {
    getWeather(activeCity, true);
}, 300000);

// Refresh when returning to browser tab
document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
        getWeather(activeCity, true);
    }
});

// Load default city
cityInput.value = activeCity;
getWeather(activeCity);
