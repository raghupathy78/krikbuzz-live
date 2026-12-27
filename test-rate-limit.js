
const token = process.env.KRK_TOKEN;

if (!token) {
  console.error("Token not found. Set KRK_TOKEN first.");
  process.exit(1);
}

async function testRateLimit() {
  const requests = Array.from({ length: 6 }, async (_, i) => {
    try {
      const response = await fetch(
        "http://localhost:5000/api/matches/demo/chat",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            text: `Krikbuzz rate limit test ${i + 1}`,
          }),
        }
      );

      return {
        request: i + 1,
        status: response.status,
        result: await response.json(),
      };
    } catch (error) {
      return {
        request: i + 1,
        error: error.message,
      };
    }
  });

  const results = await Promise.all(requests);
  console.table(
    results.map(({ request, status, error }) => ({
      request,
      status: status || "ERROR",
      error: error || "",
    }))
  );
}

testRateLimit();
