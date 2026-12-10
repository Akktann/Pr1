// ---------- Настройки ----------
const DEFAULT_CITY = "Бишкек";
const GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const HOURS_COUNT = 12;       // сколько часов показываем
const RAIN_LIMIT = 60;        // с какой вероятности осадков нужен зонт, %

// Иконка капли для вероятности осадков
const DROP_ICON =
  '<svg viewBox="0 0 10 15" aria-hidden="true"><path d="M5 0C5 0 0 6 0 9.5a5 5 0 0 0 10 0C10 6 5 0 5 0z" fill="#4aa8e0"/></svg>';

// ---------- Элементы страницы ----------
const form = document.getElementById("search-form");
const input = document.getElementById("city-input");
const statusEl = document.getElementById("status");
const weatherEl = document.getElementById("weather");

const cityEl = document.getElementById("city-name");
const descriptionEl = document.getElementById("description");
const tempEl = document.getElementById("temp");
const humidityEl = document.getElementById("humidity");
const feelsEl = document.getElementById("feels");
const windEl = document.getElementById("wind");
const adviceEl = document.getElementById("advice-text");
const umbrellaEl = document.getElementById("umbrella");
const hourlyListEl = document.getElementById("hourly-list");

// ---------- Описания погоды по коду Open-Meteo (WMO) ----------
const WEATHER_TEXT = {
  0: "Ясно",
  1: "Преимущественно ясно",
  2: "Переменная облачность",
  3: "Облачно",
  45: "Туман",
  48: "Изморозь",
  51: "Слабая морось",
  53: "Морось",
  55: "Сильная морось",
  56: "Ледяная морось",
  57: "Сильная ледяная морось",
  61: "Небольшой дождь",
  63: "Дождь",
  65: "Сильный дождь",
  66: "Ледяной дождь",
  67: "Сильный ледяной дождь",
  71: "Небольшой снег",
  73: "Снег",
  75: "Сильный снег",
  77: "Снежная крупа",
  80: "Небольшой ливень",
  81: "Ливень",
  82: "Сильный ливень",
  85: "Снегопад",
  86: "Сильный снегопад",
  95: "Гроза",
  96: "Гроза с градом",
  99: "Сильная гроза с градом"
};

// ---------- Шаг 1: получаем координаты города ----------
async function getCoordinates(cityName) {
  const url = `${GEOCODING_URL}?name=${encodeURIComponent(cityName)}&count=1&language=ru`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error("API_ERROR");
  }

  const data = await response.json();
  // Если город не найден, в ответе нет поля results
  if (!data.results || data.results.length === 0) {
    throw new Error("CITY_NOT_FOUND");
  }

  const place = data.results[0];
  return { name: place.name, latitude: place.latitude, longitude: place.longitude };
}

// ---------- Шаг 2: получаем погоду по координатам ----------
async function getWeather(latitude, longitude) {
  const params = new URLSearchParams({
    latitude: latitude,
    longitude: longitude,
    current: "temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m",
    hourly: "temperature_2m,precipitation_probability",
    wind_speed_unit: "ms",   // скорость ветра в м/с
    timezone: "auto",        // время в часовом поясе города
    forecast_days: 2         // хватит, чтобы набрать 12 часов
  });

  const response = await fetch(`${FORECAST_URL}?${params}`);
  if (!response.ok) {
    throw new Error("API_ERROR");
  }
  return response.json();
}

// ---------- Берём 12 часов, начиная с текущего ----------
function getNextHours(data) {
  // current.time выглядит так: "2026-12-08T14:15" — это местное время города.
  // Берём из него начало часа: "2026-12-08T14:00"
  const currentHour = data.current.time.slice(0, 13) + ":00";

  // Строки такого вида можно сравнивать как обычный текст
  const start = data.hourly.time.findIndex((time) => time >= currentHour);

  const hours = [];
  for (let i = start; i < start + HOURS_COUNT; i++) {
    hours.push({
      time: data.hourly.time[i].slice(11, 16),   // "14:00"
      temp: Math.round(data.hourly.temperature_2m[i]),
      rain: data.hourly.precipitation_probability[i]
    });
  }
  return hours;
}

// ---------- Совет, что надеть ----------
function makeAdvice(feelsLike, windSpeed, hours) {
  // Одежда по температуре «ощущается как»
  let clothes;
  if (feelsLike <= -15) {
    clothes = "Очень холодно: тёплый пуховик, шапка, шарф и перчатки";
  } else if (feelsLike <= -5) {
    clothes = "Холодно: надень зимнюю куртку, шапку и перчатки";
  } else if (feelsLike <= 5) {
    clothes = "Прохладно: надень тёплую куртку и шапку";
  } else if (feelsLike <= 12) {
    clothes = "Свежо: надень куртку или толстовку";
  } else if (feelsLike <= 18) {
    clothes = "Надень лёгкую куртку или кофту";
  } else if (feelsLike <= 25) {
    clothes = "Тепло: хватит футболки и лёгких брюк";
  } else {
    clothes = "Жарко: лёгкая одежда, головной убор и бутылка воды";
  }

  // Ветер от 10 м/с считаем сильным
  let wind = "";
  if (windSpeed >= 10) {
    wind = " Ветер сильный, лучше взять ветровку.";
  }

  // Дождь: ищем первый час с вероятностью осадков от 60%
  let rain = "";
  const wetHour = hours.find((hour) => hour.rain >= RAIN_LIMIT);
  if (wetHour) {
    const thing = feelsLike <= 0 ? "капюшон" : "зонт";
    if (wetHour === hours[0]) {
      rain = ` Возьми ${thing} — осадки возможны уже сейчас.`;
    } else {
      rain = ` Возьми ${thing} — около ${wetHour.time} возможны осадки.`;
    }
  }

  return clothes + "." + wind + rain;
}

// ---------- Показ данных на странице ----------
function showWeather(cityName, data) {
  const current = data.current;
  const hours = getNextHours(data);

  // Погода сейчас
  cityEl.textContent = cityName;
  descriptionEl.textContent = WEATHER_TEXT[current.weather_code] || "Нет описания";
  tempEl.textContent = Math.round(current.temperature_2m);
  humidityEl.textContent = current.relative_humidity_2m + "%";
  feelsEl.textContent = Math.round(current.apparent_temperature) + "°C";
  windEl.textContent = Math.round(current.wind_speed_10m * 10) / 10 + " м/с";

  // Совет
  adviceEl.textContent = makeAdvice(
    current.apparent_temperature,
    current.wind_speed_10m,
    hours
  );

  // Подсказка про зонт (первый час с вероятностью 60% и выше)
  const wetHour = hours.find((hour) => hour.rain >= RAIN_LIMIT);
  if (wetHour) {
    umbrellaEl.textContent = "С " + wetHour.time + " пригодится зонт";
    umbrellaEl.hidden = false;
  } else {
    umbrellaEl.hidden = true;
  }

  // Почасовой прогноз
  hourlyListEl.innerHTML = "";
  hours.forEach((hour) => {
    const item = document.createElement("li");
    item.className = "hour";
    if (hour.rain >= RAIN_LIMIT) {
      item.classList.add("wet");
    }
    item.innerHTML =
      `<span class="hour-time">${hour.time}</span>` +
      `<span class="hour-temp">${hour.temp}°</span>` +
      `<span class="hour-rain">${DROP_ICON}<span>${hour.rain}%</span></span>`;
    hourlyListEl.appendChild(item);
  });

  weatherEl.hidden = false;
}

// ---------- Сообщения пользователю ----------
function showStatus(text, isError) {
  statusEl.textContent = text;
  statusEl.classList.toggle("error", Boolean(isError));
}

// ---------- Главная функция: загрузить погоду для города ----------
async function loadCity(cityName) {
  showStatus("Загружаем погоду…", false);
  weatherEl.hidden = true;

  try {
    const place = await getCoordinates(cityName);
    const data = await getWeather(place.latitude, place.longitude);
    showWeather(place.name, data);
    input.value = place.name;   // как в макете: в поле видно текущий город
    showStatus("", false);
  } catch (error) {
    if (error.message === "CITY_NOT_FOUND") {
      showStatus("Город «" + cityName + "» не найден. Проверьте название и попробуйте ещё раз.", true);
    } else {
      showStatus("Не удалось получить погоду. Проверьте интернет и попробуйте позже.", true);
    }
  }
}

// ---------- Запуск ----------
form.addEventListener("submit", (event) => {
  event.preventDefault();               // не перезагружаем страницу
  const cityName = input.value.trim();
  if (cityName !== "") {
    loadCity(cityName);
  }
});

// При открытии показываем Бишкек
loadCity(DEFAULT_CITY);
