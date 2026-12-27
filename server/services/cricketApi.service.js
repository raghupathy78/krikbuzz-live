
const BASE_URL = "https://sportscore.com";

const getIPLFixtures = async (date) => {
  const url = new URL("/api/v1/fixtures/", BASE_URL);

  url.searchParams.set("sport", "cricket");
  url.searchParams.set("date", date);
  url.searchParams.set("competition", "indian-premier-league");

  const response = await fetch(url, {
    headers: {
      "User-Agent": "KrikbuzzLive/1.0",
    },
  });

  if (!response.ok) {
    throw new Error(`SportScore API error: ${response.status}`);
  }

  return response.json();
};

const getLiveCricketMatches = async () => {
  const response = await fetch(
    `${BASE_URL}/api/v1/cricket/live/`,
    {
      headers: {
        "User-Agent": "KrikbuzzLive/1.0",
      },
    }
  );

  if (!response.ok) {
    throw new Error(`SportScore API error: ${response.status}`);
  }

  return response.json();
};

module.exports = {
  getIPLFixtures,
  getLiveCricketMatches,
};
