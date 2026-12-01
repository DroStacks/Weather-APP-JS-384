
const form = document.getElementById("searchForm");
const cityInput = document.getElementById("cityInput");
const weatherSection = document.getElementById("weather");
const message = document.getElementById("message");
const button = form.querySelector("button");

// Convert weather descriptions into icons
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

// Fetch JSON data with a timeout
async function fetchJSON(url) {
    const response = await fetch(url, {
        signal: AbortSignal.timeout(15000)
    });

    if (!response.ok) {
        throw new Error("API request failed: " + response.status);
    }

    return response.json();
}

// Retrieve weather information
async function getWeather(city) {
    message.textContent = "Loading weather...";
    weatherSection.hidden = true;
    button.disabled = true;

    try {
        // Find US city coordinates
        const geoURL =
            "https://geocoding-api.open-meteo.com/v1/search" +
            "?name=" + encodeURIComponent(city) +
            "&count=10&language=en&format=json&countryCode=US";

        const geoData = await fetchJSON(geoURL);

        const location = geoData.results?.find(
            result => result.country_code === "US"
        );

        if (!location) {
            throw new Error("US city not found. Try another city.");
        }

        const latitude = location.latitude.toFixed(4);
        const longitude = location.longitude.toFixed(4);

        // Retrieve NWS weather endpoints
        const pointsURL =
            "https://api.weather.gov/points/" +
            latitude + "," + longitude;

        const points = await fetchJSON(pointsURL);

        // Retrieve daily and hourly forecasts
        const [dailyData, hourlyData] = await Promise.all([
            fetchJSON(points.properties.forecast),
            fetchJSON(points.properties.forecastHourly)
        ]);

        const current = hourlyData.properties.periods[0];
        const periods = dailyData.properties.periods;

        // Display location
        document.getElementById("cityName").textContent =
            location.name + ", " + location.admin1;

        // Display current hourly weather estimate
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

        // Display five-day forecast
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

        // Update weather data attribution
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

// Handle city searches
form.addEventListener("submit", function(event) {
    event.preventDefault();

    const city = cityInput.value.trim();

    if (city) {
        getWeather(city);
    }
});

// Load Glendale by default
getWeather("Glendale");
