
// Get HTML elements
const form = document.getElementById("searchForm");
const cityInput = document.getElementById("cityInput");
const weatherSection = document.getElementById("weather");
const message = document.getElementById("message");
const button = form.querySelector("button");

// Convert weather codes into descriptions and icons
function getWeatherCondition(code) {
    if (code === 0)
        return ["Clear sky", "☀️"];

    if (code === 1 || code === 2)
        return ["Partly cloudy", "🌤️"];

    if (code === 3)
        return ["Overcast", "☁️"];

    if (code === 45 || code === 48)
        return ["Foggy", "🌫️"];

    if ([51, 53, 55, 56, 57].includes(code))
        return ["Drizzle", "🌦️"];

    if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code))
        return ["Rain", "🌧️"];

    if ([71, 73, 75, 77, 85, 86].includes(code))
        return ["Snow", "❄️"];

    if ([95, 96, 99].includes(code))
        return ["Thunderstorm", "⛈️"];

    return ["Unknown conditions", "🌡️"];
}

// Retrieve weather information
async function getWeather(city) {
    message.textContent = "Loading weather...";
    weatherSection.hidden = true;
    button.disabled = true;

    try {
        // Convert city name into geographic coordinates
        const geoURL =
            "https://geocoding-api.open-meteo.com/v1/search" +
            "?name=" + encodeURIComponent(city) +
            "&count=1&language=en&format=json";

        const geoResponse = await fetch(geoURL);

        if (!geoResponse.ok) {
            throw new Error("Location service unavailable.");
        }

        const geoData = await geoResponse.json();

        if (!geoData.results || geoData.results.length === 0) {
            throw new Error("City not found. Try another city.");
        }

        const location = geoData.results[0];

        // Request current weather and five-day forecast
        const weatherURL =
            "https://api.open-meteo.com/v1/forecast" +
            "?latitude=" + location.latitude +
            "&longitude=" + location.longitude +
            "&current=temperature_2m,relative_humidity_2m," +
            "weather_code,wind_speed_10m,is_day" +
            "&daily=weather_code,temperature_2m_max," +
            "temperature_2m_min" +
            "&temperature_unit=fahrenheit" +
            "&wind_speed_unit=mph" +
            "&timezone=auto&forecast_days=5";

        const response = await fetch(weatherURL);

        if (!response.ok) {
            throw new Error("Weather service unavailable.");
        }

        const data = await response.json();
        const current = data.current;

        const [description, icon] =
            getWeatherCondition(current.weather_code);

        // Display current weather
        document.getElementById("cityName").textContent =
            [location.name, location.admin1, location.country]
                .filter(Boolean).join(", ");

        document.getElementById("temperature").textContent =
            Math.round(current.temperature_2m) + "°F";

        document.getElementById("weatherIcon").textContent =
            current.weather_code === 0 && current.is_day === 0
                ? "🌙" : icon;

        document.getElementById("description").textContent =
            description;

        document.getElementById("humidity").textContent =
            current.relative_humidity_2m + "%";

        document.getElementById("wind").textContent =
            Math.round(current.wind_speed_10m) + " mph";

        document.getElementById("updated").textContent =
            "Weather valid at: " +
            current.time.replace("T", " ") + " (local time)";

        // Generate five-day forecast cards
        const forecast = document.getElementById("forecast");
        forecast.innerHTML = "";

        data.daily.time.forEach((date, index) => {
            const day = new Date(date + "T12:00:00")
                .toLocaleDateString("en-US", {
                    weekday: "short"
                });

            const [, dayIcon] =
                getWeatherCondition(data.daily.weather_code[index]);

            const high = Math.round(
                data.daily.temperature_2m_max[index]
            );

            const low = Math.round(
                data.daily.temperature_2m_min[index]
            );

            const card = document.createElement("div");
            card.className = "forecast-card";

            card.innerHTML = `
                <p>${day}</p>
                <div class="forecast-icon">${dayIcon}</div>
                <p><strong>${high}°</strong></p>
                <p class="low">${low}°</p>
            `;

            forecast.appendChild(card);
        });

        weatherSection.hidden = false;
        message.textContent = "";

    } catch (error) {
        message.textContent = error.message;
    } finally {
        button.disabled = false;
    }
}

// Handle search form submission
form.addEventListener("submit", function(event) {
    event.preventDefault();

    const city = cityInput.value.trim();

    if (city) {
        getWeather(city);
    }
});

// Display Los Angeles weather when the page loads
getWeather("Los Angeles");
