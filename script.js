
const form = document.getElementById("searchForm");
const cityInput = document.getElementById("cityInput");
const weatherSection = document.getElementById("weather");
const message = document.getElementById("message");
const button = form.querySelector("button");

let activeCity = "Glendale, California";
let activeTimezone = "America/Los_Angeles";
let lastLocalDate = "";
let loading = false;
let weatherValidTime = null;

// Dynamic weather backgrounds
const backgrounds = {
    sunny: "https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05",
    cloudy: "https://images.unsplash.com/photo-1534088568595-a066f410bcda",
    rain: "https://images.unsplash.com/photo-1519692933481-e162a57d6721",
    snow: "https://images.unsplash.com/photo-1418985991508-e47386d96a71",
    night: "https://images.unsplash.com/photo-1475274047050-1d0c0975c63e",
    storm: "https://images.unsplash.com/photo-1605727216801-e27ce1d0cc28"
};

// Change background based on weather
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

    const preload = new Image();

    preload.onload = function() {
        document.body.style.backgroundImage =
            `linear-gradient(
                rgba(5, 15, 30, 0.35),
                rgba(5, 15, 30, 0.70)
            ), url("${image}")`;
    };

    preload.src = image;
}

// Create live clock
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

// Get date in selected city's timezone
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
    const now = new Date();

    clock.textContent = now.toLocaleString("en-US", {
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

// Fetch API data
async function fetchJSON(url) {
    const response = await fetch(url, {
        signal: AbortSignal.timeout(15000)
    });

    if (!response.ok) {
        throw new Error("API request failed: " + response.status);
    }

    return response.json();
}

// Find city and state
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

// Retrieve weather information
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
        weatherValidTime = new Date(current.startTime);

        document.getElementById("cityName").textContent =
            location.name + ", " + location.admin1;

        updateClock();

        // Change background dynamically
        updateBackground(
            current.shortForecast,
            current.isDaytime
        );

        document.getElementById("temperature").textContent =
            current.temperature + "°" + current.temperatureUnit;

        document.getElementById("weatherIcon").textContent =
            getWeatherIcon(current.shortForecast, current.isDaytime);

        document.getElementById("description").textContent =
            current.shortForecast;

        document.getElementById("humidity").textContent =
            current.relativeHumidity?.value != null
                ? current.relativeHumidity.value + "%"
                : "Unavailable";

        document.getElementById("wind").textContent =
            current.windSpeed;

        // Group forecast periods by date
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

        document.getElementById("updated").textContent =
            "Forecast valid: " +
            weatherValidTime.toLocaleString("en-US", {
                timeZone: activeTimezone,
                timeZoneName: "short"
            }) +
            " | Refreshed: " +
            new Date().toLocaleTimeString("en-US", {
                timeZone: activeTimezone
            }) +
            " | Auto-refresh: 5 min";

        document.querySelector("footer").innerHTML =
            'Weather data provided by ' +
            '<a href="https://www.weather.gov/">' +
            'National Weather Service</a>' +
            ' | Location data by ' +
            '<a href="https://open-meteo.com/">Open-Meteo</a>' +
            ' | Photography by ' +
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

// Handle search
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

// Refresh when returning to the browser tab
document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
        getWeather(activeCity, true);
    }
});

// Default location
cityInput.value = activeCity;
getWeather(activeCity);
