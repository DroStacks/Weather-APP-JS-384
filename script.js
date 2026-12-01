
const form = document.getElementById("searchForm");
const cityInput = document.getElementById("cityInput");
const weatherSection = document.getElementById("weather");
const message = document.getElementById("message");
const button = form.querySelector("button");

function getWeatherIcon(description, isDay = true) {
    const text = description.toLowerCase();

    if (text.includes("thunder")) return "⛈️";
    if (text.includes("snow")) return "❄️";
    if (text.includes("rain") || text.includes("shower")) return "🌧️";
    if (text.includes("fog")) return "🌫️";
    if (text.includes("partly") || text.includes("mostly sunny"))
        return isDay ? "🌤️" : "☁️";
    if (text.includes("cloud") || text.includes("overcast"))
        return "☁️";
    if (text.includes("sunny") || text.includes("clear"))
        return isDay ? "☀️" : "🌙";

    return "🌡️";
}

async function fetchJSON(url) {
    const response = await fetch(url, {
        signal: AbortSignal.timeout(15000)
    });

    if (!response.ok) {
        throw new Error("API request failed: " + response.status);
    }

    return response.json();
}

// Find the correct city and state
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
        ca: "california",
        az: "arizona",
        ny: "new york",
        tx: "texas",
        fl: "florida",
        nv: "nevada",
        wa: "washington",
        il: "illinois",
        or: "oregon",
        co: "colorado",
        ma: "massachusetts",
        pa: "pennsylvania",
        nj: "new jersey",
        hi: "hawaii",
        ak: "alaska"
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

async function getWeather(city) {
    message.textContent = "Loading weather...";
    weatherSection.hidden = true;
    button.disabled = true;

    try {
        const location = await findLocation(city);

        const latitude = location.latitude.toFixed(4);
        const longitude = location.longitude.toFixed(4);

        const pointsURL =
            "https://api.weather.gov/points/" +
            latitude + "," + longitude;

        const points = await fetchJSON(pointsURL);

        const [dailyData, hourlyData] = await Promise.all([
            fetchJSON(points.properties.forecast),
            fetchJSON(points.properties.forecastHourly)
        ]);

        const current = hourlyData.properties.periods[0];
        const periods = dailyData.properties.periods;

        document.getElementById("cityName").textContent =
            location.name + ", " + location.admin1;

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

        document.getElementById("updated").textContent =
            "Hourly forecast valid at: " +
            new Date(current.startTime).toLocaleString("en-US", {
                timeZone: points.properties.timeZone
            });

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

        Object.entries(days)
            .slice(0, 5)
            .forEach(([date, day]) => {
                const dayName = new Date(date + "T12:00:00")
                    .toLocaleDateString("en-US", {
                        weekday: "short"
                    });

                const card = document.createElement("div");
                card.className = "forecast-card";

                const high = day.high !== null
                    ? day.high + "°"
                    : "N/A";

                const low = day.low !== null
                    ? day.low + "°"
                    : "N/A";

                card.innerHTML = `
                    <p>${dayName}</p>
                    <div class="forecast-icon">
                        ${getWeatherIcon(day.description, day.isDay)}
                    </div>
                    <p><strong>${high}</strong></p>
                    <p class="low">${low}</p>
                `;

                forecast.appendChild(card);
            });

        document.querySelector("footer").innerHTML =
            'Weather data provided by ' +
            '<a href="https://www.weather.gov/">National Weather Service</a>';

        weatherSection.hidden = false;
        message.textContent = "";

    } catch (error) {
        console.error(error);

        message.textContent =
            error.name === "TimeoutError"
                ? "Request timed out. Please try again."
                : error.message;

    } finally {
        button.disabled = false;
    }
}

form.addEventListener("submit", function(event) {
    event.preventDefault();

    const city = cityInput.value.trim();

    if (city) {
        getWeather(city);
    }
});

// Default location
cityInput.value = "Glendale, California";
getWeather("Glendale, California");
