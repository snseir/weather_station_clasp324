
/* =========================================
   WIND THREAT INDICATOR
========================================= */

const THREAT_CHANNEL = 3580074;
const THREAT_REFRESH = 20000;

// Field 5 contains peak wind gusts in mph.
const GUST_FIELD = "field5";


async function refreshThreat() {

    const card = document.getElementById("threat-indicator");

    try {

        const url =
            `https://api.thingspeak.com/channels/${THREAT_CHANNEL}/feeds/last.json`;

        const response = await fetch(url, { cache: "no-store" });

        if (!response.ok) {
            throw new Error("ThingSpeak unavailable");
        }

        const data = await response.json();

        const gust = parseFloat(data[GUST_FIELD]);

        if (!Number.isFinite(gust) || gust < 0) {
            updateThreat(null, null);
            return;
        }

        updateThreat(gust, data.created_at);

    } catch (error) {

        console.error("Wind threat indicator error:", error);

        if (card) {
            document.getElementById("threat-badge").textContent =
                "DATA UNAVAILABLE";

            document.getElementById("threat-message").textContent =
                "Unable to retrieve the latest wind data.";
        }
    }
}


function updateThreat(gustMph, readingTime) {

    const card = document.getElementById("threat-indicator");
    const badge = document.getElementById("threat-badge");
    const speed = document.getElementById("threat-speed");
    const message = document.getElementById("threat-message");
    const timestamp = document.getElementById("threat-timestamp");

    if (!card || !badge || !speed || !message || !timestamp) return;

    if (gustMph === null) {

        speed.textContent = "-- mph";
        badge.textContent = "WAITING FOR DATA";
        message.textContent = "No valid peak gust reading available.";
        timestamp.textContent = "--";

        card.className = "threat-card normal";

        return;
    }

    let level = "normal";
    let title = "NO ADVISORY";
    let description = "Wind gusts are below the elevated threshold.";

    if (gustMph >= 80) {

        level = "destructive";
        title = "DESTRUCTIVE";
        description = "Destructive wind advisory threshold reached.";

    } else if (gustMph >= 70) {

        level = "considerable";
        title = "CONSIDERABLE";
        description = "Considerable wind advisory threshold reached.";

    } else if (gustMph >= 58) {

        level = "elevated";
        title = "ELEVATED";
        description = "Elevated wind advisory threshold reached.";
    }

    card.className = "threat-card " + level;

    badge.textContent = title;
    speed.textContent = gustMph.toFixed(1) + " mph";
    message.textContent = description;

    timestamp.textContent = readingTime
        ? new Date(readingTime).toLocaleString()
        : "Timestamp unavailable";
}


// Initial reading and independent refresh.
refreshThreat();

setInterval(refreshThreat, THREAT_REFRESH);
